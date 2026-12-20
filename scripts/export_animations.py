#!/usr/bin/env python3
"""
Exports REAL Mixamo skeletons + skinWeights/skinIndices into public/real_assets/characters.{bin,json}
(attaching rigid ODM holders/tanks/spare blades to Hips and swords to LeftHand/RightHand),
and exports REAL Unity .anim Mixamo animation clips into public/real_assets/animations.json.
Never modifies any original asset or .meta file.
"""
import json
import math
import os
import re
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import export_unity_assets as eua

OUT_DIR = "public/real_assets"


def safe_bone_name(raw_name):
    return raw_name.replace(":", "_").replace(" ", "_")


def mat4_inv(m):
    a = [row[:] + [1.0 if i == j else 0.0 for j in range(4)] for i, row in enumerate(m)]
    for i in range(4):
        piv = max(range(i, 4), key=lambda r: abs(a[r][i]))
        a[i], a[piv] = a[piv], a[i]
        d = a[i][i]
        if abs(d) < 1e-12:
            return eua.mat4_identity()
        a[i] = [v / d for v in a[i]]
        for r in range(4):
            if r != i:
                f = a[r][i]
                a[r] = [a[r][c] - f * a[i][c] for c in range(8)]
    return [row[4:] for row in a]


def mat4_to_quat(m):
    # Extract rotation quaternion (x, y, z, w) from orthonormal 3x3 upper-left
    r00, r01, r02 = m[0][0], m[0][1], m[0][2]
    r10, r11, r12 = m[1][0], m[1][1], m[1][2]
    r20, r21, r22 = m[2][0], m[2][1], m[2][2]
    # Normalize basis columns to strip any tiny numerical drift
    def norm3(x, y, z):
        l = math.sqrt(x * x + y * y + z * z)
        return (x / l, y / l, z / l) if l > 1e-8 else (0.0, 1.0, 0.0)
    r00, r10, r20 = norm3(r00, r10, r20)
    r01, r11, r21 = norm3(r01, r11, r21)
    r02, r12, r22 = norm3(r02, r12, r22)

    tr = r00 + r11 + r22
    if tr > 0:
        s = math.sqrt(tr + 1.0) * 2.0
        qw = 0.25 * s
        qx = (r21 - r12) / s
        qy = (r02 - r20) / s
        qz = (r10 - r01) / s
    elif r00 > r11 and r00 > r22:
        s = math.sqrt(1.0 + r00 - r11 - r22) * 2.0
        qw = (r21 - r12) / s
        qx = 0.25 * s
        qy = (r01 + r10) / s
        qz = (r02 + r20) / s
    elif r11 > r22:
        s = math.sqrt(1.0 + r11 - r00 - r22) * 2.0
        qw = (r02 - r20) / s
        qx = (r01 + r10) / s
        qy = 0.25 * s
        qz = (r12 + r21) / s
    else:
        s = math.sqrt(1.0 + r22 - r00 - r11) * 2.0
        qw = (r10 - r01) / s
        qx = (r02 + r20) / s
        qy = (r12 + r21) / s
        qz = 0.25 * s
    l = math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw)
    if l > 1e-8:
        qx, qy, qz, qw = qx / l, qy / l, qz / l, qw / l
    return (qx, qy, qz, qw)


def mat4_flip_z(m):
    # Similarity transform S * m * S where S = diag(1, 1, -1)
    s = (1.0, 1.0, -1.0, 1.0)
    return [[s[i] * m[i][j] * s[j] for j in range(4)] for i in range(4)]


def parse_mesh_with_skin(path):
    m = eua.parse_unity_mesh(path)
    txt = open(path, "r", encoding="utf-8", errors="ignore").read()
    vc = m["vc"]

    # BindPoses
    bps = []
    if "m_BindPose:" in txt and "m_BoneNameHashes:" in txt:
        bp_sec = txt.split("m_BindPose:")[1].split("m_BoneNameHashes:")[0]
        raw_bps = re.findall(
            r"e00:\s*([-\d.E+]+)\s+e01:\s*([-\d.E+]+)\s+e02:\s*([-\d.E+]+)\s+e03:\s*([-\d.E+]+)\s+"
            r"e10:\s*([-\d.E+]+)\s+e11:\s*([-\d.E+]+)\s+e12:\s*([-\d.E+]+)\s+e13:\s*([-\d.E+]+)\s+"
            r"e20:\s*([-\d.E+]+)\s+e21:\s*([-\d.E+]+)\s+e22:\s*([-\d.E+]+)\s+e23:\s*([-\d.E+]+)\s+"
            r"e30:\s*([-\d.E+]+)\s+e31:\s*([-\d.E+]+)\s+e32:\s*([-\d.E+]+)\s+e33:\s*([-\d.E+]+)",
            bp_sec,
        )
        for row in raw_bps:
            v = [float(x) for x in row]
            bps.append([v[0:4], v[4:8], v[8:12], v[12:16]])

    # Skin weights (ch 12) & bone indices (ch 13)
    chans = [
        (int(s), int(o), int(f), int(d) & 0x0F)
        for s, o, f, d in re.findall(
            r"- stream:\s*(\d+)\s+offset:\s*(\d+)\s+format:\s*(\d+)\s+dimension:\s*(\d+)", txt
        )
    ]
    weights = []
    bidx = []
    if len(chans) > 13 and chans[12][3] == 4 and chans[13][3] == 4:
        td_m = re.search(r"_typelessdata:\s*([0-9a-fA-F]*)", txt)
        data = bytes.fromhex(td_m.group(1)) if td_m and td_m.group(1) else b""
        smax = {}
        for s, o, f, d in chans:
            if d > 0:
                smax[s] = max(smax.get(s, 0), o + d * eua.FMT_SIZE.get(f, 4))
        soff = {}
        cur = 0
        for s in sorted(smax):
            soff[s] = cur
            cur += eua.align16(smax[s] * vc)
        sw_s, sw_o, sw_f, _ = chans[12]
        si_s, si_o, si_f, _ = chans[13]
        sw_stride = smax[sw_s]
        si_stride = smax[si_s]
        sw_base = soff[sw_s] + sw_o
        si_base = soff[si_s] + si_o
        weights = [0.0] * (vc * 4)
        bidx = [0] * (vc * 4)
        for i in range(vc):
            wo = sw_base + i * sw_stride
            io = si_base + i * si_stride
            w4 = struct.unpack_from("<4f", data, wo) if sw_f == 0 else (1.0, 0.0, 0.0, 0.0)
            i4 = struct.unpack_from("<4I", data, io) if si_f == 10 else (0, 0, 0, 0)
            wsum = w4[0] + w4[1] + w4[2] + w4[3]
            if wsum > 1e-6:
                inv_w = 1.0 / wsum
                weights[i * 4 : i * 4 + 4] = [w4[0] * inv_w, w4[1] * inv_w, w4[2] * inv_w, w4[3] * inv_w]
            else:
                weights[i * 4] = 1.0
            bidx[i * 4 : i * 4 + 4] = [i4[0], i4[1], i4[2], i4[3]]

    m["bindPoses"] = bps
    m["weights"] = weights
    m["boneIndices"] = bidx
    return m


def parse_prefab_with_bones(path):
    txt = open(path, "r", encoding="utf-8", errors="ignore").read()
    blocks = re.split(r"(?=--- !u!\d+ &\d+)", txt)
    gos, transforms, renderers, mesh_filters = {}, {}, {}, {}
    smr_bones = {}  # go_id -> list of bone transform IDs

    for b in blocks:
        hm = re.match(r"--- !u!(\d+) &(\d+)", b)
        if not hm:
            continue
        cid, fid = hm.group(1), hm.group(2)
        if cid == "1":
            nm = re.search(r"m_Name:\s*(.*)", b)
            ac = re.search(r"m_IsActive:\s*(\d)", b)
            gos[fid] = {"name": nm.group(1).strip() if nm else "", "active": (ac.group(1) == "1") if ac else True}
        elif cid == "4":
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
        elif cid == "33":
            go = re.search(r"m_GameObject:\s*\{fileID:\s*(\d+)\}", b)
            mm = re.search(r"m_Mesh:\s*\{fileID:\s*\d+,\s*guid:\s*([0-9a-f]{32})", b)
            if go and mm:
                mesh_filters[go.group(1)] = mm.group(1)
        elif cid == "137":
            go = re.search(r"m_GameObject:\s*\{fileID:\s*(\d+)\}", b)
            mm = re.search(r"m_Mesh:\s*\{fileID:\s*\d+,\s*guid:\s*([0-9a-f]{32})", b)
            en = re.search(r"m_Enabled:\s*(\d)", b)
            if go and mm:
                gid = go.group(1)
                renderers[gid] = ("SMR", mm.group(1), en.group(1) == "1" if en else True)
                if "m_Bones:" in b:
                    sec = b.split("m_Bones:")[1].split("m_BlendShapeWeights:")[0]
                    smr_bones[gid] = re.findall(r"- \{fileID:\s*(\d+)\}", sec)
        elif cid == "23":
            go = re.search(r"m_GameObject:\s*\{fileID:\s*(\d+)\}", b)
            en = re.search(r"m_Enabled:\s*(\d)", b)
            if go:
                renderers[go.group(1)] = ("MR", None, en.group(1) == "1" if en else True)

    for go_id, (kind, guid, en) in list(renderers.items()):
        if kind == "MR" and guid is None:
            renderers[go_id] = ("MR", mesh_filters.get(go_id), en)

    return gos, transforms, renderers, smr_bones


def append_bytes(bf, data):
    pad = (4 - (bf.tell() % 4)) % 4
    if pad:
        bf.write(b"\x00" * pad)
    off = bf.tell()
    bf.write(data)
    return off, len(data)


def export_skinned_characters(bin_path, json_path, guid_map):
    gos, transforms, renderers, smr_bones = parse_prefab_with_bones("PrefabInstance/PrefabInstance/player.prefab")
    tf_children = {}
    for tid, t in transforms.items():
        tf_children.setdefault(t["father"], []).append(tid)

    def collect(tid, parent_active, out):
        t = transforms[tid]
        go = gos.get(t["go"], {"name": "", "active": True})
        eff_active = parent_active and go["active"]
        out.append((tid, t["go"], go["name"], eff_active))
        for ch in tf_children.get(tid, []):
            collect(ch, eff_active, out)

    bind_mat = eua.mat4_from_trs((0.0, 0.0, 0.0), (-0.7071068, 0.0, 0.0, 0.7071068), (100.0, 100.0, 100.0))
    char_ids = ["eren", "mikasa", "levi", "erwin"]
    manifest = {"characters": {}}
    mesh_cache = {}

    with open(bin_path, "wb") as bf:
        for cid in char_ids:
            root_tid = None
            for tid, t in transforms.items():
                go = gos.get(t["go"])
                if not go or go["name"].lower() != cid:
                    continue
                nodes = []
                collect(tid, True, nodes)
                r_count = sum(1 for _, gid, _, _ in nodes if gid in renderers)
                if r_count >= 10:
                    par = transforms.get(t["father"])
                    par_name = gos.get(par["go"], {}).get("name", "").lower() if par else ""
                    if par_name != cid:
                        root_tid = tid
                        break

            if not root_tid:
                continue

            nodes = []
            collect(root_tid, True, nodes)
            parent_of = {tid: transforms[tid]["father"] for tid, _, _, _ in nodes}
            name_of = {tid: gname for tid, _, gname, _ in nodes}

            def node_path(tid):
                parts = []
                cur = tid
                while cur in name_of and cur != root_tid:
                    parts.append(name_of[cur].lower())
                    cur = parent_of.get(cur, "0")
                return "/".join(reversed(parts))

            raw_parts = []
            all_min = [1e9, 1e9, 1e9]
            all_max = [-1e9, -1e9, -1e9]
            hand_l_pts, hand_r_pts = [], []
            legs_max_y = None
            seen_names = set()

            # Map bone tid -> global T-pose matrix in Unity LH char space (from SMR m_BindPose!)
            bone_world_lh = {}
            bone_tids_set = set()

            # Also track all mixamorig bones in this character's hierarchy
            mixamo_tids = {}
            for tid, gid, gname, _ in nodes:
                if gname.startswith("mixamorig:"):
                    mixamo_tids[tid] = gname

            for tid, gid, gname, eff_active in nodes:
                if gid not in renderers:
                    continue
                pth = node_path(tid)
                gn_low = gname.lower()
                if any(skip in pth for skip in ["-cleaning", "-full shirt", "version2", " (1)"]):
                    continue
                if any(skip in gn_low for skip in ["-full shirt", "full shirt", "cleaning", " (1)"]):
                    continue
                if not eff_active and not eua.is_odm_part(gname) and "jacket" not in pth and not any(k in gn_low for k in ["face", "hair", "body", "legs", "boot", "hand", "pupil", "eyebrow", "waist"]):
                    continue
                if gn_low in seen_names and not gn_low.startswith("24_odm nut"):
                    continue
                seen_names.add(gn_low)

                kind, mguid, enabled = renderers[gid]
                if not mguid or mguid not in guid_map:
                    continue
                mpath = guid_map[mguid]
                if mpath not in mesh_cache:
                    mesh_cache[mpath] = parse_mesh_with_skin(mpath)
                m = mesh_cache[mpath]
                if not m["pos"] or not m["indices"]:
                    continue

                pos = [0.0] * len(m["pos"])
                norm = [0.0] * len(m["norm"])
                for i in range(0, len(m["pos"]), 3):
                    px, py, pz = eua.xform_point(bind_mat, m["pos"][i], m["pos"][i + 1], m["pos"][i + 2])
                    pos[i], pos[i + 1], pos[i + 2] = px, py, pz
                for i in range(0, len(m["norm"]), 3):
                    nx, ny, nz = eua.xform_dir(bind_mat, m["norm"][i], m["norm"][i + 1], m["norm"][i + 2])
                    norm[i], norm[i + 1], norm[i + 2] = nx, ny, nz

                indices = list(m["indices"])
                eua.flip_lh_to_rh_and_winding(pos, norm, indices)

                # Collect exact T-pose bone world matrices from m_BindPose
                local_bone_tids = smr_bones.get(gid, []) if kind == "SMR" else []
                if kind == "SMR" and local_bone_tids and len(m["bindPoses"]) == len(local_bone_tids):
                    for bi, btid in enumerate(local_bone_tids):
                        if btid in mixamo_tids:
                            bone_tids_set.add(btid)
                            if btid not in bone_world_lh:
                                bp_inv = mat4_inv(m["bindPoses"][bi])
                                bone_world_lh[btid] = eua.mat4_mul(bind_mat, bp_inv)

                # Track landmarks
                if "hand l" in gn_low or "hand r" in gn_low or ("hands" in gn_low and "hands 2" not in gn_low):
                    for i in range(0, len(pos), 3):
                        vx, vy, vz = pos[i], pos[i + 1], pos[i + 2]
                        if vx < -0.55: hand_l_pts.append((vx, vy, vz))
                        elif vx > 0.55: hand_r_pts.append((vx, vy, vz))
                if "legs" in gn_low:
                    my = max(pos[1::3])
                    if legs_max_y is None or my > legs_max_y: legs_max_y = my

                if not eua.is_odm_part(gname):
                    for i in range(0, len(pos), 3):
                        if pos[i] < all_min[0]: all_min[0] = pos[i]
                        if pos[i + 1] < all_min[1]: all_min[1] = pos[i + 1]
                        if pos[i + 2] < all_min[2]: all_min[2] = pos[i + 2]
                        if pos[i] > all_max[0]: all_max[0] = pos[i]
                        if pos[i + 1] > all_max[1]: all_max[1] = pos[i + 1]
                        if pos[i + 2] > all_max[2]: all_max[2] = pos[i + 2]

                fit_tag = "none"
                attach_bone = None
                if kind == "MR":
                    if "blade left" in gn_low:
                        fit_tag = "blade_l"
                        attach_bone = "mixamorig:LeftHand"
                    elif "blade right" in gn_low:
                        fit_tag = "blade_r"
                        attach_bone = "mixamorig:RightHand"
                    elif any(k in gn_low for k in ["holders", "gas tank", "5_+odm blade", "odm nut"]):
                        fit_tag = "hip_odm"
                        attach_bone = "mixamorig:Hips"
                elif kind == "SMR" and not (len(m["weights"]) == m["vc"] * 4 and len(m["boneIndices"]) == m["vc"] * 4 and len(local_bone_tids) > 0):
                    # Single-bone rigid SMR (hair, pupils, eyebrows, ODM handles/wires/nuts, necklace, etc.)
                    if any(k in gn_low for k in ["hair", "bang", "pupil", "eye", "eyebrow", "teeth", "cheek", "face"]):
                        attach_bone = "mixamorig:Head"
                    elif "necklace" in gn_low or "ascot" in gn_low or "scarf" in gn_low:
                        attach_bone = "mixamorig:Neck"
                    elif local_bone_tids and local_bone_tids[0] in mixamo_tids:
                        attach_bone = mixamo_tids[local_bone_tids[0]]
                    else:
                        attach_bone = "mixamorig:Hips"

                raw_parts.append({
                    "name": gname,
                    "kind": kind,
                    "isODM": eua.is_odm_part(gname),
                    "materialKey": eua.classify_char_material(gname, cid),
                    "fitTag": fit_tag,
                    "attachBone": attach_bone,
                    "pos": pos,
                    "norm": norm,
                    "uv": m["uv"],
                    "indices": indices,
                    "vc": m["vc"],
                    "localBoneTids": local_bone_tids,
                    "weights": m["weights"],
                    "boneIndices": m["boneIndices"],
                })

            # Ensure all parent Mixamo bones up to Hips are included in skeleton
            extra = set()
            for btid in list(mixamo_tids.keys()):
                if btid in bone_tids_set or "Finger" not in mixamo_tids[btid]:
                    extra.add(btid)
            for btid in list(extra):
                cur = btid
                while cur in mixamo_tids:
                    bone_tids_set.add(cur)
                    cur = transforms[cur]["father"]

            # Order bones topologically (parent before child)
            depth_map = {}
            def get_depth(tid):
                if tid in depth_map:
                    return depth_map[tid]
                par = transforms[tid]["father"]
                d = 0 if par not in bone_tids_set else get_depth(par) + 1
                depth_map[tid] = d
                return d

            ordered_tids = sorted(bone_tids_set, key=lambda t: (get_depth(t), mixamo_tids[t]))
            tid_to_idx = {tid: idx for idx, tid in enumerate(ordered_tids)}

            # Normalization transform
            def mean_pt(pts, fb):
                if not pts: return fb
                n = len(pts)
                return (sum(p[0] for p in pts)/n, sum(p[1] for p in pts)/n, sum(p[2] for p in pts)/n)

            hl = mean_pt(hand_l_pts, (-0.65, 1.36, 0.0))
            hr = mean_pt(hand_r_pts, (0.65, 1.36, 0.0))
            blade_l_off = (hl[0] + 0.65, hl[1] - 1.36, hl[2])
            blade_r_off = (hr[0] - 0.65, hr[1] - 1.36, hr[2])
            waist_dy = max(-0.08, min(0.12, (legs_max_y - 1.05) if legs_max_y is not None else 0.0))

            raw_h = all_max[1] - all_min[1]
            cx = (all_min[0] + all_max[0]) * 0.5
            cz = (all_min[2] + all_max[2]) * 0.5
            target_h = 1.78 if cid == "erwin" else (1.70 if cid == "eren" else (1.68 if cid == "mikasa" else 1.62))
            scale = target_h / max(1e-4, raw_h)

            # Build normalized RH world matrices for every bone
            # Fallback for bones not directly referenced in any SMR bindPose:
            # use parent world matrix * prefab local TRS (with exact Z-flip!).
            bone_world_rh = {}
            for tid in ordered_tids:
                if tid in bone_world_lh:
                    wr = mat4_flip_z(bone_world_lh[tid])
                    # Apply exact vertex normalization to bone translation & orthonormalize rotation
                    wr[0][3] = (wr[0][3] - cx) * scale
                    wr[1][3] = (wr[1][3] - all_min[1]) * scale
                    wr[2][3] = (wr[2][3] - cz) * scale
                    # Orthonormalize rotation cols (strip any scale from bindPose)
                    for col in range(3):
                        l = math.sqrt(wr[0][col]**2 + wr[1][col]**2 + wr[2][col]**2)
                        if l > 1e-8:
                            wr[0][col] /= l; wr[1][col] /= l; wr[2][col] /= l
                    bone_world_rh[tid] = wr
                else:
                    par = transforms[tid]["father"]
                    t = transforms[tid]
                    lpos = (t["pos"][0] * scale, t["pos"][1] * scale, -t["pos"][2] * scale)
                    lrot = (-t["rot"][0], -t["rot"][1], t["rot"][2], t["rot"][3])
                    lmat = eua.mat4_from_trs(lpos, lrot, (1.0, 1.0, 1.0))
                    if par in bone_world_rh:
                        bone_world_rh[tid] = eua.mat4_mul(bone_world_rh[par], lmat)
                    else:
                        bone_world_rh[tid] = lmat

            # Compute local rest transforms (pos + quat) for Three.js Bone hierarchy
            skeleton_out = []
            name_to_tid = {}
            for tid in ordered_tids:
                par = transforms[tid]["father"]
                par_idx = tid_to_idx[par] if par in tid_to_idx else -1
                if par_idx >= 0:
                    local_m = eua.mat4_mul(mat4_inv(bone_world_rh[par]), bone_world_rh[tid])
                else:
                    local_m = bone_world_rh[tid]
                q = mat4_to_quat(local_m)
                raw_bname = mixamo_tids[tid]
                name_to_tid[raw_bname] = tid
                skeleton_out.append({
                    "name": safe_bone_name(raw_bname),
                    "rawName": raw_bname,
                    "parent": par_idx,
                    "pos": [round(local_m[0][3], 5), round(local_m[1][3], 5), round(local_m[2][3], 5)],
                    "quat": [round(q[0], 5), round(q[1], 5), round(q[2], 5), round(q[3], 5)],
                })

            # Apply per-character offsets to rigid MR parts & transform into their attachBone's local space!
            exported_parts = []
            skinned_count = 0
            for rp in raw_parts:
                tag = rp["fitTag"]
                ox, oy, oz = 0.0, 0.0, 0.0
                if tag == "blade_l": ox, oy, oz = blade_l_off
                elif tag == "blade_r": ox, oy, oz = blade_r_off
                elif tag == "hip_odm": oy = waist_dy

                p = rp["pos"]
                nrm = rp["norm"]
                for i in range(0, len(p), 3):
                    p[i] = (p[i] + ox - cx) * scale
                    p[i + 1] = (p[i + 1] + oy - all_min[1]) * scale
                    p[i + 2] = (p[i + 2] + oz - cz) * scale

                # Rigid MR parts -> transform into attachBone local space so they follow animations rigidly!
                ab_raw = rp["attachBone"]
                attach_bone_safe = None
                if ab_raw and ab_raw in name_to_tid:
                    btid = name_to_tid[ab_raw]
                    inv_bw = mat4_inv(bone_world_rh[btid])
                    for i in range(0, len(p), 3):
                        px, py, pz = eua.xform_point(inv_bw, p[i], p[i + 1], p[i + 2])
                        p[i], p[i + 1], p[i + 2] = px, py, pz
                    for i in range(0, len(nrm), 3):
                        nx, ny, nz = eua.xform_dir(inv_bw, nrm[i], nrm[i + 1], nrm[i + 2])
                        nrm[i], nrm[i + 1], nrm[i + 2] = nx, ny, nz
                    attach_bone_safe = safe_bone_name(ab_raw)

                # Remap skin indices to character-global skeleton indices
                is_skinned = (
                    rp["kind"] == "SMR"
                    and len(rp["weights"]) == rp["vc"] * 4
                    and len(rp["boneIndices"]) == rp["vc"] * 4
                    and len(rp["localBoneTids"]) > 0
                )
                global_bi = []
                if is_skinned:
                    lbt = rp["localBoneTids"]
                    lut = [tid_to_idx.get(t, 0) for t in lbt]
                    max_lut = len(lut)
                    bi_raw = rp["boneIndices"]
                    global_bi = [lut[idx] if idx < max_lut else 0 for idx in bi_raw]
                    skinned_count += 1

                # Write binary slices
                meta = eua.write_mesh_to_bin(bf, p, nrm, rp["uv"], rp["indices"])
                if is_skinned:
                    wo, wl = append_bytes(bf, struct.pack(f"<{len(rp['weights'])}f", *rp["weights"]))
                    io, il = append_bytes(bf, struct.pack(f"<{len(global_bi)}H", *global_bi))
                    meta["wOff"] = wo
                    meta["wLen"] = wl
                    meta["biOff"] = io
                    meta["biLen"] = il

                exported_parts.append({
                    "name": rp["name"],
                    "isODM": rp["isODM"],
                    "materialKey": rp["materialKey"],
                    "skinned": is_skinned,
                    "attachBone": attach_bone_safe,
                    "vc": rp["vc"],
                    "bin": meta,
                })

            # Compute Hips-local anchor tips so cables fire cleanly from moving ODM holders!
            anchor_y = (0.86 + waist_dy - all_min[1]) * scale
            l_world = [(-0.23 - cx) * scale, anchor_y, (-0.22 - cz) * scale]
            r_world = [(0.23 - cx) * scale, anchor_y, (-0.22 - cz) * scale]
            hips_tid = name_to_tid.get("mixamorig:Hips")
            if hips_tid:
                inv_hips = mat4_inv(bone_world_rh[hips_tid])
                lw = eua.xform_point(inv_hips, *l_world)
                rw = eua.xform_point(inv_hips, *r_world)
                nozzle_l = eua.xform_point(inv_hips, (-0.18 - cx) * scale, anchor_y - 0.04, (0.56 - cz) * scale)
                nozzle_r = eua.xform_point(inv_hips, (0.18 - cx) * scale, anchor_y - 0.04, (0.56 - cz) * scale)
                tips_out = {
                    "l_tip": [round(x, 4) for x in lw],
                    "r_tip": [round(x, 4) for x in rw],
                    "l_nozzle": [round(x, 4) for x in nozzle_l],
                    "r_nozzle": [round(x, 4) for x in nozzle_r],
                    "bone": safe_bone_name("mixamorig:Hips"),
                }
            else:
                tips_out = {
                    "l_tip": [round(x, 4) for x in l_world],
                    "r_tip": [round(x, 4) for x in r_world],
                    "l_nozzle": [-0.18, round(anchor_y - 0.04, 4), 0.56],
                    "r_nozzle": [0.18, round(anchor_y - 0.04, 4), 0.56],
                    "bone": None,
                }

            manifest["characters"][cid] = {
                "id": cid,
                "label": cid.capitalize(),
                "height": round(target_h, 2),
                "rawHeight": round(raw_h, 4),
                "partCount": len(exported_parts),
                "odmPartCount": sum(1 for x in exported_parts if x["isODM"]),
                "skinnedPartCount": skinned_count,
                "boneCount": len(skeleton_out),
                "bones": skeleton_out,
                "anchors": tips_out,
                "parts": exported_parts,
            }
            print(f"  [CHAR] {cid:7s} bones={len(skeleton_out):2d} parts={len(exported_parts):2d} (skinned={skinned_count:2d}, ODM={manifest['characters'][cid]['odmPartCount']:2d}) rawBP={len(bone_world_lh):2d}")

    with open(json_path, "w", encoding="utf-8") as jf:
        json.dump(manifest, jf)


def parse_unity_anim(path, max_duration=None, min_dt=0.05):
    txt = open(path, "r", encoding="utf-8", errors="ignore").read()
    rot_sec = txt.split("m_RotationCurves:")[1].split("m_CompressedRotationCurves:")[0]
    tracks = []
    duration = 0.0

    for bl in rot_sec.split("- curve:")[1:]:
        pm = re.search(r"^\s+path:\s*(.*)$", bl, re.M)
        if not pm:
            continue
        raw_path = pm.group(1).strip()
        if not raw_path or "mixamorig:" not in raw_path:
            continue
        raw_bone = raw_path.split("/")[-1]
        bname = safe_bone_name(raw_bone)

        pairs = re.findall(
            r"time:\s*([-\d.E+]+)\s+value:\s*\{x:\s*([-\d.E+]+),\s*y:\s*([-\d.E+]+),\s*z:\s*([-\d.E+]+),\s*w:\s*([-\d.E+]+)\}",
            bl,
        )
        if not pairs:
            continue

        # Parse & convert Unity LH quat -> Three.js RH quat: (-qx, -qy, qz, qw)
        times = []
        vals = []
        last_t = -999.0
        for row in pairs:
            t = float(row[0])
            if max_duration is not None and t > max_duration + 1e-4:
                continue
            # Light decimation for dense 60fps clips so JSON stays fast & compact
            is_last = (row is pairs[-1])
            if not is_last and (t - last_t) < min_dt and times:
                continue
            qx, qy, qz, qw = -float(row[1]), -float(row[2]), float(row[3]), float(row[4])
            ln = math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw)
            if ln > 1e-8:
                qx, qy, qz, qw = qx / ln, qy / ln, qz / ln, qw / ln
            # Keep hemisphere continuity for crisp Three.js quaternion interpolation
            if vals:
                dot = vals[-4]*qx + vals[-3]*qy + vals[-2]*qz + vals[-1]*qw
                if dot < 0.0:
                    qx, qy, qz, qw = -qx, -qy, -qz, -qw
            times.append(round(t, 4))
            vals.extend([round(qx, 4), round(qy, 4), round(qz, 4), round(qw, 4)])
            last_t = t

        if times:
            if times[-1] > duration:
                duration = times[-1]
            tracks.append({"bone": bname, "t": times, "q": vals})

    # Optional hips vertical bob (ONLY relative Y delta so no 11m offset bugs!)
    hips_bob = None
    if "m_PositionCurves:" in txt and "m_ScaleCurves:" in txt:
        pos_sec = txt.split("m_PositionCurves:")[1].split("m_ScaleCurves:")[0]
        for bl in pos_sec.split("- curve:")[1:]:
            pm = re.search(r"^\s+path:\s*(.*)$", bl, re.M)
            if pm and pm.group(1).strip() == "mixamorig:Hips":
                pairs = re.findall(
                    r"time:\s*([-\d.E+]+)\s+value:\s*\{x:\s*([-\d.E+]+),\s*y:\s*([-\d.E+]+),\s*z:\s*([-\d.E+]+)\}",
                    bl,
                )
                if len(pairs) >= 2:
                    raw_ys = [float(r[2]) for r in pairs]
                    mean_y = sum(raw_ys) / len(raw_ys)
                    span = max(raw_ys) - min(raw_ys)
                    if 0.004 < span < 0.45:
                        ts, ys = [], []
                        last_t = -999.0
                        for r in pairs:
                            t = float(r[0])
                            if max_duration is not None and t > max_duration + 1e-4:
                                continue
                            if (t - last_t) < min_dt and r is not pairs[-1] and ts:
                                continue
                            dy = max(-0.10, min(0.10, float(r[2]) - mean_y))
                            ts.append(round(t, 4))
                            ys.append(round(dy, 4))
                            last_t = t
                        if ts:
                            hips_bob = {"t": ts, "dy": ys}
                break

    return round(duration, 4), tracks, hips_bob


def export_animations(json_path):
    specs = [
        ("idle",     "idle_1.anim",    "Parado (Idle)",     True,  None, 0.08),
        ("walk",     "walk.anim",      "Andar",             True,  None, 0.05),
        ("run",      "run.anim",       "Correr",            True,  None, 0.035),
        ("sprint",   "run2.anim",      "Corrida Rápida",    True,  None, 0.03),
        ("fly",      "fly.anim",       "Voo ODM",           True,  8.0,  0.1),
        ("fall",     "fall2.anim",     "Queda",             True,  4.0,  0.08),
        ("salute",   "salute.anim",    "Saudação",          True,  None, 0.06),
        ("attack1",  "attack1.anim",   "Ataque 1",          False, None, 0.035),
        ("attack2",  "attack2.anim",   "Ataque 2",          False, None, 0.035),
        ("attack3",  "attack3.anim",   "Ataque 3",          False, None, 0.035),
        ("reload",   "reloadGas.anim", "Recarregar Gás",    False, None, 0.06),
        ("hit",      "hit.anim",       "Impacto",           False, None, 0.04),
    ]
    out = {"clips": {}}
    for cid, fname, label, loop, max_d, min_dt in specs:
        fpath = os.path.join("AnimationClip/AnimationClip", fname)
        if not os.path.exists(fpath):
            print(f"SKIP missing anim: {fpath}")
            continue
        dur, tracks, hips_bob = parse_unity_anim(fpath, max_duration=max_d, min_dt=min_dt)
        out["clips"][cid] = {
            "id": cid,
            "source": fname,
            "label": label,
            "loop": loop,
            "duration": max(0.1, dur),
            "tracks": tracks,
            "hipsBob": hips_bob,
        }
        kcount = sum(len(tr["t"]) for tr in tracks)
        print(f"  [ANIM] {cid:8s} <- {fname:15s} dur={dur:5.2f}s tracks={len(tracks):2d} keys={kcount:4d} bob={bool(hips_bob)}")

    with open(json_path, "w", encoding="utf-8") as jf:
        json.dump(out, jf, separators=(",", ":"))
    print(f"Wrote {json_path} ({os.path.getsize(json_path) / 1024:.1f} KB)")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    guid_map = eua.build_guid_map()
    print("=== Exporting skinned characters ===")
    export_skinned_characters(
        os.path.join(OUT_DIR, "characters.bin"),
        os.path.join(OUT_DIR, "characters.json"),
        guid_map,
    )
    print("=== Exporting real Mixamo animations ===")
    export_animations(os.path.join(OUT_DIR, "animations.json"))


if __name__ == "__main__":
    main()
