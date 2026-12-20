#!/usr/bin/env python3
"""
Extracts REAL Unity .asset meshes, player.prefab hierarchies (Eren, Mikasa, Levi, Erwin + ODM Gear),
and real village buildings into compact browser-native binary bundles under public/real_assets/.
Never modifies any original asset or .meta file.
"""
import glob
import json
import math
import os
import re
import shutil
import struct
import sys

OUT_DIR = "public/real_assets"
TEX_OUT = os.path.join(OUT_DIR, "textures")

FMT_SIZE = {0: 4, 1: 2, 2: 1, 3: 1, 4: 2, 5: 2, 6: 4, 7: 4, 8: 2, 9: 2, 10: 4, 11: 4}


def align16(n):
    return (n + 15) & ~15


def read_f16(buf, offset):
    return struct.unpack_from("<e", buf, offset)[0]


def read_f32(buf, offset):
    return struct.unpack_from("<f", buf, offset)[0]


def parse_unity_mesh(path):
    txt = open(path, "r", encoding="utf-8", errors="ignore").read()
    if "m_MeshCompression: 0" not in txt:
        raise ValueError(f"Compressed mesh unsupported: {path}")

    vc_m = re.search(r"m_VertexCount:\s*(\d+)", txt)
    if not vc_m:
        raise ValueError(f"Missing m_VertexCount: {path}")
    vc = int(vc_m.group(1))

    idx_fmt = int(re.search(r"m_IndexFormat:\s*(\d+)", txt).group(1))
    ib_m = re.search(r"m_IndexBuffer:\s*([0-9a-fA-F]*)", txt)
    ib_bytes = bytes.fromhex(ib_m.group(1)) if ib_m and ib_m.group(1) else b""

    td_m = re.search(r"_typelessdata:\s*([0-9a-fA-F]*)", txt)
    data = bytes.fromhex(td_m.group(1)) if td_m and td_m.group(1) else b""

    # Parse submeshes
    submeshes = []
    sm_block = re.search(r"m_SubMeshes:\s*\n(.*?)(?=\n  m_Shapes:)", txt, re.S)
    if sm_block:
        for m in re.finditer(r"firstByte:\s*(\d+)\s+indexCount:\s*(\d+)", sm_block.group(1)):
            fb = int(m.group(1))
            ic = int(m.group(2))
            byte_sz = 2 if idx_fmt == 0 else 4
            submeshes.append((fb // byte_sz, ic))

    # Parse channels
    chans = []
    for m in re.finditer(r"- stream:\s*(\d+)\s+offset:\s*(\d+)\s+format:\s*(\d+)\s+dimension:\s*(\d+)", txt):
        s, o, f, d_raw = map(int, m.groups())
        chans.append((s, o, f, d_raw & 0x0F))

    # Compute stream strides
    stream_max = {}
    for s, o, f, d in chans:
        if d > 0:
            end = o + d * FMT_SIZE.get(f, 4)
            if end > stream_max.get(s, 0):
                stream_max[s] = end

    stream_offsets = {}
    cursor = 0
    for s in sorted(stream_max.keys()):
        stream_offsets[s] = cursor
        cursor += align16(stream_max[s] * vc)

    def read_channel(ch_idx, comp_needed):
        if ch_idx >= len(chans):
            return None
        s, o, f, d = chans[ch_idx]
        if d == 0 or s not in stream_offsets:
            return None
        stride = stream_max[s]
        base = stream_offsets[s] + o
        out = [0.0] * (vc * comp_needed)
        for i in range(vc):
            voff = base + i * stride
            for c in range(min(d, comp_needed)):
                if f == 0:
                    out[i * comp_needed + c] = read_f32(data, voff + c * 4)
                elif f == 1:
                    out[i * comp_needed + c] = read_f16(data, voff + c * 2)
        return out

    pos = read_channel(0, 3)
    norm = read_channel(1, 3)
    uv = read_channel(4, 2)

    if idx_fmt == 0:
        idx_count = len(ib_bytes) // 2
        indices = list(struct.unpack(f"<{idx_count}H", ib_bytes)) if idx_count else []
    else:
        idx_count = len(ib_bytes) // 4
        indices = list(struct.unpack(f"<{idx_count}I", ib_bytes)) if idx_count else []

    if not submeshes and indices:
        submeshes = [(0, len(indices))]

    return {
        "name": os.path.splitext(os.path.basename(path))[0],
        "vc": vc,
        "pos": pos or [],
        "norm": norm or [],
        "uv": uv or [],
        "indices": indices,
        "submeshes": submeshes,
    }


def mat4_identity():
    return [
        [1.0, 0.0, 0.0, 0.0],
        [0.0, 1.0, 0.0, 0.0],
        [0.0, 0.0, 1.0, 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ]


def mat4_mul(a, b):
    out = [[0.0] * 4 for _ in range(4)]
    for i in range(4):
        for j in range(4):
            out[i][j] = (
                a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j] + a[i][3] * b[3][j]
            )
    return out


def mat4_from_trs(t, q, s):
    tx, ty, tz = t
    x, y, z, w = q
    sx, sy, sz = s
    xx, yy, zz = x * x, y * y, z * z
    xy, xz, yz = x * y, x * z, y * z
    wx, wy, wz = w * x, w * y, w * z
    return [
        [(1 - 2 * (yy + zz)) * sx, (2 * (xy - wz)) * sy, (2 * (xz + wy)) * sz, tx],
        [(2 * (xy + wz)) * sx, (1 - 2 * (xx + zz)) * sy, (2 * (yz - wx)) * sz, ty],
        [(2 * (xz - wy)) * sx, (2 * (yz + wx)) * sy, (1 - 2 * (xx + yy)) * sz, tz],
        [0.0, 0.0, 0.0, 1.0],
    ]


def xform_point(m, x, y, z):
    return (
        m[0][0] * x + m[0][1] * y + m[0][2] * z + m[0][3],
        m[1][0] * x + m[1][1] * y + m[1][2] * z + m[1][3],
        m[2][0] * x + m[2][1] * y + m[2][2] * z + m[2][3],
    )


def xform_dir(m, x, y, z):
    nx = m[0][0] * x + m[0][1] * y + m[0][2] * z
    ny = m[1][0] * x + m[1][1] * y + m[1][2] * z
    nz = m[2][0] * x + m[2][1] * y + m[2][2] * z
    ln = math.sqrt(nx * nx + ny * ny + nz * nz)
    if ln > 1e-8:
        return (nx / ln, ny / ln, nz / ln)
    return (0.0, 1.0, 0.0)


def parse_prefab(path):
    txt = open(path, "r", encoding="utf-8", errors="ignore").read()
    blocks = re.split(r"(?=--- !u!\d+ &\d+)", txt)
    gos = {}
    transforms = {}
    renderers = {}  # go_id -> (kind, mesh_guid, is_enabled)
    mesh_filters = {}

    for b in blocks:
        hm = re.match(r"--- !u!(\d+) &(\d+)", b)
        if not hm:
            continue
        cid, fid = hm.group(1), hm.group(2)
        if cid == "1":  # GameObject
            nm = re.search(r"m_Name:\s*(.*)", b)
            ac = re.search(r"m_IsActive:\s*(\d)", b)
            gos[fid] = {"name": nm.group(1).strip() if nm else "", "active": (ac.group(1) == "1") if ac else True}
        elif cid == "4":  # Transform
            go = re.search(r"m_GameObject:\s*\{fileID:\s*(\d+)\}", b)
            fa = re.search(r"m_Father:\s*\{fileID:\s*(\d+)\}", b)
            pos = re.search(r"m_LocalPosition:\s*\{x:\s*([-\d.E+]+),\s*y:\s*([-\d.E+]+),\s*z:\s*([-\d.E+]+)\}", b)
            rot = re.search(r"m_LocalRotation:\s*\{x:\s*([-\d.E+]+),\s*y:\s*([-\d.E+]+),\s*z:\s*([-\d.E+]+),\s*w:\s*([-\d.E+]+)\}", b)
            scl = re.search(r"m_LocalScale:\s*\{x:\s*([-\d.E+]+),\s*y:\s*([-\d.E+]+),\s*z:\s*([-\d.E+]+)\}", b)
            if go:
                transforms[fid] = {
                    "go": go.group(1),
                    "father": fa.group(1) if fa else "0",
                    "pos": tuple(float(v) for v in pos.groups()) if pos else (0.0, 0.0, 0.0),
                    "rot": tuple(float(v) for v in rot.groups()) if rot else (0.0, 0.0, 0.0, 1.0),
                    "scl": tuple(float(v) for v in scl.groups()) if scl else (1.0, 1.0, 1.0),
                }
        elif cid == "33":  # MeshFilter
            go = re.search(r"m_GameObject:\s*\{fileID:\s*(\d+)\}", b)
            mm = re.search(r"m_Mesh:\s*\{fileID:\s*\d+,\s*guid:\s*([0-9a-f]{32})", b)
            if go and mm:
                mesh_filters[go.group(1)] = mm.group(1)
        elif cid == "137":  # SkinnedMeshRenderer
            go = re.search(r"m_GameObject:\s*\{fileID:\s*(\d+)\}", b)
            mm = re.search(r"m_Mesh:\s*\{fileID:\s*\d+,\s*guid:\s*([0-9a-f]{32})", b)
            en = re.search(r"m_Enabled:\s*(\d)", b)
            if go and mm:
                renderers[go.group(1)] = ("SMR", mm.group(1), en.group(1) == "1" if en else True)
        elif cid == "23":  # MeshRenderer
            go = re.search(r"m_GameObject:\s*\{fileID:\s*(\d+)\}", b)
            en = re.search(r"m_Enabled:\s*(\d)", b)
            if go:
                renderers[go.group(1)] = ("MR", None, en.group(1) == "1" if en else True)

    # Resolve MR mesh guid from MeshFilter
    for go_id, (kind, guid, en) in list(renderers.items()):
        if kind == "MR" and guid is None:
            renderers[go_id] = ("MR", mesh_filters.get(go_id), en)

    return gos, transforms, renderers


def classify_char_material(part_name, char_id):
    ln = part_name.lower()
    if "blade" in ln and "odm blade" not in ln:
        return "blade"
    if "5_+odm blade" in ln:
        return "odm_blade_spare"
    if "buckle" in ln or "plate" in ln:
        return "clothes"
    if "odm" in ln or "gas tank" in ln or "holders" in ln:
        return "odm"
    if "survey" in ln or "logo" in ln or "emblem" in ln:
        if any(k in ln for k in ["hair", "face", "pupil", "eye", "hand"]):
            return f"char_head_{char_id}"
        if any(k in ln for k in ["emblem", "logo"]):
            return "survey"
        if any(k in ln for k in ["jacket", "legs", "boot", "skirt", "straps"]):
            return "clothes"
        if "shirt" in ln:
            return f"char_shirt_{char_id}"
        return "survey"
    if any(k in ln for k in ["hair", "bangs", "pupil", "eye", "face", "hand", "teeth"]):
        return f"char_head_{char_id}"
    if any(k in ln for k in ["shirt", "scarf", "ascot", "necklace"]):
        return f"char_shirt_{char_id}"
    return "clothes"


def is_odm_part(part_name):
    ln = part_name.lower()
    return any(k in ln for k in ["odm", "blade", "gas tank", "holders"])


def build_guid_map():
    gmap = {}
    for mp in glob.glob("Mesh/Mesh/*.asset.meta"):
        asset = mp[:-5]
        if not os.path.exists(asset):
            continue
        m = re.search(r"guid:\s*([0-9a-f]{32})", open(mp, encoding="utf-8", errors="ignore").read())
        if m:
            gmap[m.group(1)] = asset
    return gmap


def write_mesh_to_bin(bin_f, pos, norm, uv, indices):
    # Ensure Unity LH (+X,+Y,+Z) -> Three.js RH (+X,+Y,-Z) with flipped triangle winding
    p_bytes = struct.pack(f"<{len(pos)}f", *pos)
    n_bytes = struct.pack(f"<{len(norm)}f", *norm) if norm else b""
    uv_bytes = struct.pack(f"<{len(uv)}f", *uv) if uv else b""
    use_u32 = len(pos) // 3 > 65535
    i_bytes = struct.pack(f"<{len(indices)}{'I' if use_u32 else 'H'}", *indices)

    def append(b):
        # 4-byte align
        pad = (4 - (bin_f.tell() % 4)) % 4
        if pad:
            bin_f.write(b"\x00" * pad)
        off = bin_f.tell()
        bin_f.write(b)
        return off, len(b)

    po, pl = append(p_bytes)
    no, nl = append(n_bytes) if n_bytes else (0, 0)
    uo, ul = append(uv_bytes) if uv_bytes else (0, 0)
    io, il = append(i_bytes)
    return {
        "posOff": po, "posLen": pl,
        "normOff": no, "normLen": nl,
        "uvOff": uo, "uvLen": ul,
        "idxOff": io, "idxLen": il,
        "idxType": "u32" if use_u32 else "u16",
    }


def flip_lh_to_rh_and_winding(pos, norm, indices):
    # Flip Z axis for right-handed Three.js space
    for i in range(2, len(pos), 3):
        pos[i] = -pos[i]
    for i in range(2, len(norm), 3):
        norm[i] = -norm[i]
    # Flip winding of every triangle
    for i in range(0, len(indices) - 2, 3):
        indices[i + 1], indices[i + 2] = indices[i + 2], indices[i + 1]


def export_buildings(bin_path, json_path):
    specs = [
        ("bakery",        10.0, ["plaster", "bricks", "planks", "roof_2", "wood", "beam", "buildings"], True),
        ("barrack",       12.5, ["buildings", "bricks", "planks", "roof_2", "beam"], True),
        ("dom",            9.5, ["plaster", "bricks", "wood", "roof_2", "planks"], True),
        ("ironworks",     11.0, ["buildings_2", "bricks", "wood", "roof_2"], True),
        ("marketpace",    10.0, ["planks", "thatch", "wood"], True),
        ("quarry",        11.0, ["bricks", "wood", "planks"], True),
        ("sawmill",       10.5, ["planks", "wood", "beam", "roof_2", "bricks"], True),
        ("smith",          9.5, ["buildings_2", "bricks", "wood", "planks", "roof_2", "beam"], True),
        ("warehouse",     12.0, ["buildings_3", "planks_2", "wood", "bricks", "roof_2", "beam"], True),
        ("windmill",      19.0, ["plaster2", "wood", "planks", "thatch", "beam"], True),
        ("Great_Wall_01", 58.75, ["bricks"], False),
        ("fan",            8.0, ["wood", "planks"], True),
        ("detale.006",     5.0, ["planks", "wood", "bricks", "roof_2", "beam"], True),
    ]

    manifest = {"buildings": {}}
    with open(bin_path, "wb") as bf:
        for name, target_size, mat_keys, is_blender_zup in specs:
            asset_path = f"Mesh/Mesh/{name}.asset"
            if not os.path.exists(asset_path):
                print(f"SKIP missing building: {asset_path}")
                continue
            m = parse_unity_mesh(asset_path)
            pos = list(m["pos"])
            norm = list(m["norm"])
            uv = list(m["uv"])
            indices = list(m["indices"])

            # Rotate Blender Z-up (-90 deg around X): (x, y, z) -> (x, z, -y)
            if is_blender_zup:
                for i in range(0, len(pos), 3):
                    x, y, z = pos[i], pos[i + 1], pos[i + 2]
                    pos[i], pos[i + 1], pos[i + 2] = x, z, -y
                for i in range(0, len(norm), 3):
                    x, y, z = norm[i], norm[i + 1], norm[i + 2]
                    norm[i], norm[i + 1], norm[i + 2] = x, z, -y

            # Convert Unity LH -> Three.js RH
            flip_lh_to_rh_and_winding(pos, norm, indices)

            # Compute bounds
            xs, ys, zs = pos[0::3], pos[1::3], pos[2::3]
            min_x, max_x = min(xs), max(xs)
            min_y, max_y = min(ys), max(ys)
            min_z, max_z = min(zs), max(zs)
            size_x, size_y, size_z = max_x - min_x, max_y - min_y, max_z - min_z
            cx, cz = (min_x + max_x) * 0.5, (min_z + max_z) * 0.5

            # Scale to real meters (buildings in cm; Great_Wall_01 already in meters!)
            ref_dim = max(size_x, size_y, size_z) if name != "Great_Wall_01" else size_y
            scale = 1.0 if name == "Great_Wall_01" else (target_size / max(1e-5, ref_dim))

            for i in range(0, len(pos), 3):
                pos[i] = (pos[i] - cx) * scale
                pos[i + 1] = (pos[i + 1] - min_y) * scale  # ground flush at Y=0!
                pos[i + 2] = (pos[i + 2] - cz) * scale

            final_size = [round(size_x * scale, 2), round(size_y * scale, 2), round(size_z * scale, 2)]
            meta = write_mesh_to_bin(bf, pos, norm, uv, indices)
            submeshes = []
            for si, (start, count) in enumerate(m["submeshes"]):
                submeshes.append({
                    "start": start,
                    "count": count,
                    "materialKey": mat_keys[si % len(mat_keys)],
                })

            manifest["buildings"][name] = {
                "name": name,
                "vertexCount": m["vc"],
                "size": final_size,
                "submeshes": submeshes,
                "bin": meta,
            }
            print(f"  [BLDG] {name:14s} sub={len(submeshes)} vc={m['vc']:5d} size={final_size}")

    with open(json_path, "w", encoding="utf-8") as jf:
        json.dump(manifest, jf, indent=2)


def export_characters(bin_path, json_path, guid_map):
    gos, transforms, renderers = parse_prefab("PrefabInstance/PrefabInstance/player.prefab")
    go_to_tf = {t["go"]: tid for tid, t in transforms.items()}
    tf_children = {}
    for tid, t in transforms.items():
        tf_children.setdefault(t["father"], []).append(tid)

    # Compute world matrices relative to a given root tf_id
    def collect_world(tid, parent_mat, parent_active, out):
        t = transforms[tid]
        go = gos.get(t["go"], {"name": "", "active": True})
        local_mat = mat4_from_trs(t["pos"], t["rot"], t["scl"])
        world_mat = mat4_mul(parent_mat, local_mat)
        eff_active = parent_active and go["active"]
        out.append((tid, t["go"], go["name"], world_mat, eff_active))
        for ch in tf_children.get(tid, []):
            collect_world(ch, world_mat, eff_active, out)

    char_ids = ["eren", "mikasa", "levi", "erwin"]
    manifest = {"characters": {}}
    mesh_cache = {}

    with open(bin_path, "wb") as bf:
        for cid in char_ids:
            # Find the outer container with name==cid whose children have renderers
            root_tid = None
            for tid, t in transforms.items():
                go = gos.get(t["go"])
                if not go or go["name"].lower() != cid:
                    continue
                nodes = []
                collect_world(tid, mat4_identity(), True, nodes)
                r_count = sum(1 for _, gid, _, _, _ in nodes if gid in renderers)
                if r_count >= 10:
                    # Prefer the outermost container (whose parent is NOT named cid)
                    par = transforms.get(t["father"])
                    par_name = gos.get(par["go"], {}).get("name", "").lower() if par else ""
                    if par_name != cid:
                        root_tid = tid
                        break

            if not root_tid:
                print(f"WARN: character {cid} not found")
                continue

            nodes = []
            collect_world(root_tid, mat4_identity(), True, nodes)

            # Symmetric root bind-pose matrix (Blender Z-up -> Unity Y-up, cm -> m)
            bind_mat = mat4_from_trs((0.0, 0.0, 0.0), (-0.7071068, 0.0, 0.0, 0.7071068), (100.0, 100.0, 100.0))

            # Skip inactive duplicate outfit branches; keep primary jacket/default outfit + ODM + blades
            raw_parts = []
            all_min = [1e9, 1e9, 1e9]
            all_max = [-1e9, -1e9, -1e9]

            # Track hand & waist bounds in bind pose so shared swords/ODM holders fit Levi & Erwin snugly
            hand_l_pts = []
            hand_r_pts = []
            legs_max_y = None
            seen_names = set()

            # Build path name for each node so we can exclude duplicate outfit toggles
            parent_of = {tid: transforms[tid]["father"] for tid, _, _, _, _ in nodes}
            name_of = {tid: gname for tid, _, gname, _, _ in nodes}

            def node_path(tid):
                parts = []
                cur = tid
                while cur in name_of and cur != root_tid:
                    parts.append(name_of[cur].lower())
                    cur = parent_of.get(cur, "0")
                return "/".join(reversed(parts))

            for tid, gid, gname, wmat, eff_active in nodes:
                if gid not in renderers:
                    continue

                pth = node_path(tid)
                gn_low = gname.lower()
                # Exclude redundant alternate outfit/cleaning/version2/full-shirt/duplicate layers so zero Z-fighting
                if any(skip in pth for skip in ["-cleaning", "-full shirt", "version2", " (1)"]):
                    continue
                if any(skip in gn_low for skip in ["-full shirt", "full shirt", "cleaning", " (1)"]):
                    continue
                if not eff_active and not is_odm_part(gname) and "jacket" not in pth and not any(k in gn_low for k in ["face", "hair", "body", "legs", "boot", "hand", "pupil", "eyebrow", "waist"]):
                    continue
                if gn_low in seen_names and not gn_low.startswith("24_odm nut"):
                    continue
                seen_names.add(gn_low)

                kind, mguid, enabled = renderers[gid]
                if not mguid or mguid not in guid_map:
                    continue

                mpath = guid_map[mguid]
                if mpath not in mesh_cache:
                    mesh_cache[mpath] = parse_unity_mesh(mpath)
                m = mesh_cache[mpath]
                if not m["pos"] or not m["indices"]:
                    continue

                # Transform ALL vertices with symmetric root bind-pose matrix so MR ODM/blades match SMR body
                pos = [0.0] * len(m["pos"])
                norm = [0.0] * len(m["norm"])
                for i in range(0, len(m["pos"]), 3):
                    px, py, pz = xform_point(bind_mat, m["pos"][i], m["pos"][i + 1], m["pos"][i + 2])
                    pos[i], pos[i + 1], pos[i + 2] = px, py, pz
                for i in range(0, len(m["norm"]), 3):
                    nx, ny, nz = xform_dir(bind_mat, m["norm"][i], m["norm"][i + 1], m["norm"][i + 2])
                    norm[i], norm[i + 1], norm[i + 2] = nx, ny, nz

                indices = list(m["indices"])
                flip_lh_to_rh_and_winding(pos, norm, indices)

                # Track body landmarks before normalization
                if "hand l" in gn_low or "hand r" in gn_low or ("hands" in gn_low and "hands 2" not in gn_low):
                    for i in range(0, len(pos), 3):
                        vx, vy, vz = pos[i], pos[i + 1], pos[i + 2]
                        if vx < -0.55:
                            hand_l_pts.append((vx, vy, vz))
                        elif vx > 0.55:
                            hand_r_pts.append((vx, vy, vz))
                if "legs" in gn_low:
                    my = max(pos[1::3])
                    if legs_max_y is None or my > legs_max_y:
                        legs_max_y = my

                # Update character bounds (body only so blade length doesn't distort height)
                if not is_odm_part(gname):
                    for i in range(0, len(pos), 3):
                        if pos[i] < all_min[0]: all_min[0] = pos[i]
                        if pos[i + 1] < all_min[1]: all_min[1] = pos[i + 1]
                        if pos[i + 2] < all_min[2]: all_min[2] = pos[i + 2]
                        if pos[i] > all_max[0]: all_max[0] = pos[i]
                        if pos[i + 1] > all_max[1]: all_max[1] = pos[i + 1]
                        if pos[i + 2] > all_max[2]: all_max[2] = pos[i + 2]

                # Categorize shared rigid parts for subtle per-character hand/waist fit
                fit_tag = "none"
                if kind == "MR":
                    if "blade left" in gn_low:
                        fit_tag = "blade_l"
                    elif "blade right" in gn_low:
                        fit_tag = "blade_r"
                    elif any(k in gn_low for k in ["holders", "gas tank", "5_+odm blade", "odm nut"]):
                        fit_tag = "hip_odm"

                raw_parts.append({
                    "name": gname,
                    "isODM": is_odm_part(gname),
                    "materialKey": classify_char_material(gname, cid),
                    "fitTag": fit_tag,
                    "pos": pos,
                    "norm": norm,
                    "uv": m["uv"],
                    "indices": indices,
                    "vc": m["vc"],
                })

            if all_min[1] > 1e8:
                print(f"WARN: no body bounds for {cid}")
                continue

            # Compute per-character offset for handheld blades (reference Eren hand center)
            def mean_pt(pts, fallback):
                if not pts:
                    return fallback
                n = len(pts)
                return (
                    sum(p[0] for p in pts) / n,
                    sum(p[1] for p in pts) / n,
                    sum(p[2] for p in pts) / n,
                )

            ref_hl = (-0.65, 1.36, 0.0)
            ref_hr = (0.65, 1.36, 0.0)
            hl = mean_pt(hand_l_pts, ref_hl)
            hr = mean_pt(hand_r_pts, ref_hr)
            # Offset shared swords into actual hand grip
            blade_l_off = (hl[0] - ref_hl[0], hl[1] - ref_hl[1], hl[2] - ref_hl[2])
            blade_r_off = (hr[0] - ref_hr[0], hr[1] - ref_hr[1], hr[2] - ref_hr[2])
            # Offset shared hip ODM slightly to track waist height (Eren ref waist = 1.05)
            waist_dy = (legs_max_y - 1.05) if legs_max_y is not None else 0.0
            waist_dy = max(-0.08, min(0.12, waist_dy))

            for rp in raw_parts:
                tag = rp["fitTag"]
                ox, oy, oz = 0.0, 0.0, 0.0
                if tag == "blade_l":
                    ox, oy, oz = blade_l_off
                elif tag == "blade_r":
                    ox, oy, oz = blade_r_off
                elif tag == "hip_odm":
                    oy = waist_dy
                if ox != 0.0 or oy != 0.0 or oz != 0.0:
                    p = rp["pos"]
                    for i in range(0, len(p), 3):
                        p[i] += ox
                        p[i + 1] += oy
                        p[i + 2] += oz

            raw_h = all_max[1] - all_min[1]
            cx = (all_min[0] + all_max[0]) * 0.5
            cz = (all_min[2] + all_max[2]) * 0.5
            target_h = 1.78 if cid == "erwin" else (1.70 if cid == "eren" else (1.68 if cid == "mikasa" else 1.62))
            scale = target_h / max(1e-4, raw_h)

            exported_parts = []
            for rp in raw_parts:
                p = rp["pos"]
                for i in range(0, len(p), 3):
                    p[i] = (p[i] - cx) * scale
                    p[i + 1] = (p[i + 1] - all_min[1]) * scale
                    p[i + 2] = (p[i + 2] - cz) * scale
                meta = write_mesh_to_bin(bf, p, rp["norm"], rp["uv"], rp["indices"])
                exported_parts.append({
                    "name": rp["name"],
                    "isODM": rp["isODM"],
                    "materialKey": rp["materialKey"],
                    "vc": rp["vc"],
                    "bin": meta,
                })

            # Exact symmetric muzzle anchor points at front of hip ODM holders (Three.js RH, forward = -Z)
            anchor_y = (0.86 + waist_dy - all_min[1]) * scale
            tips_out = {
                "l_tip": [round((-0.23 - cx) * scale, 4), round(anchor_y, 4), round((-0.22 - cz) * scale, 4)],
                "r_tip": [round((0.23 - cx) * scale, 4), round(anchor_y, 4), round((-0.22 - cz) * scale, 4)],
            }

            manifest["characters"][cid] = {
                "id": cid,
                "label": cid.capitalize(),
                "height": round(target_h, 2),
                "rawHeight": round(raw_h, 4),
                "partCount": len(exported_parts),
                "odmPartCount": sum(1 for x in exported_parts if x["isODM"]),
                "anchors": tips_out,
                "parts": exported_parts,
            }
            print(f"  [CHAR] {cid:8s} parts={len(exported_parts):2d} (ODM={manifest['characters'][cid]['odmPartCount']:2d}) rawH={raw_h:.4f} -> {target_h}m waistDY={waist_dy:+.3f} anchors={tips_out}")

    with open(json_path, "w", encoding="utf-8") as jf:
        json.dump(manifest, jf, indent=2)


def copy_real_textures():
    if os.path.isdir(TEX_OUT):
        shutil.rmtree(TEX_OUT)
    os.makedirs(TEX_OUT, exist_ok=True)
    needed = [
        # Real Human Character Atlases (verified visually!)
        "0698_1.png", "0698_11.png",        # Eren face/hair/hands/eyes + shirt
        "0703_1.png", "0703_11.png",        # Mikasa face/scar/hair/hands + shirt/red scarf
        "0843_1.png", "0843_11.png",        # Levi face/hair/hands + shirt/white ascot
        "0853_1_highlight.png", "0853_11.png",  # Erwin face/blonde hair/hands + shirt/necklace
        "clothes.png",                      # Survey Corps jacket, boots, pants, straps, belt
        "survey.png",                       # Wings of Freedom emblem patch
        # Real ODM Gear Atlases
        "blade.png", "908_0.png", "0908_5.png",
        # Environment PBR
        "beam_albedo.png", "beam_normals.png", "beam_metalness_smoothness.png",
        "bricks_albedo.png", "bricks_normals.png", "bricks_metalness_smoothness.png",
        "buildings_albedo.png", "buildings_normals.png", "buildings_metalness_smoothness.png",
        "buildings_2_albedo.png", "buildings_2_normals.png", "buildings_2_metalness_smoothness.png",
        "buildings_3_albedo.png", "buildings_3__normals.png", "buildings_3_metallness_smoothness.png",
        "planks_albedo.png", "planks_normals.png", "planks_metalness_smoothness.png",
        "planks_2_albedo.png", "planks_2_normals.png",
        "plaster_albedo.png", "plaster_normals.png", "plaster_metalness_smoothness.png",
        "plaster2_albedo.png", "plaster2_normals.png", "plaster2_metalness_smoothness.png",
        "roof_2_albedo.png", "roof_2_normals.png", "roof_2_metalness_smoothness.png",
        "thatch_albedo.png", "thatch_normals.png", "thatch_ao.png",
        "wood_albedo.png", "wood_normals.png", "wood_metalness_roughness.png",
    ]
    copied = 0
    total_bytes = 0
    for name in needed:
        src = os.path.join("Texture2D/Texture2D", name)
        if not os.path.exists(src):
            print(f"MISS TEX: {src}")
            continue
        dst = os.path.join(TEX_OUT, name)
        shutil.copy2(src, dst)
        total_bytes += os.path.getsize(dst)
        copied += 1
    print(f"Copied {copied} real PNG textures ({total_bytes / (1024*1024):.1f} MB)")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    guid_map = build_guid_map()
    print(f"Found {len(guid_map)} .asset meshes by GUID")
    export_buildings(
        os.path.join(OUT_DIR, "buildings.bin"),
        os.path.join(OUT_DIR, "buildings.json"),
    )
    export_characters(
        os.path.join(OUT_DIR, "characters.bin"),
        os.path.join(OUT_DIR, "characters.json"),
        guid_map,
    )
    copy_real_textures()


if __name__ == "__main__":
    main()
