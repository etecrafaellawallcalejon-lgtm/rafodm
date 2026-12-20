import * as THREE from 'three';

export type RealCharacterId = 'eren' | 'mikasa' | 'levi' | 'erwin';

export type RealAnimationId =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'fly'
  | 'fall'
  | 'salute'
  | 'attack1'
  | 'attack2'
  | 'attack3'
  | 'reload'
  | 'hit';

export interface RealAnimationMeta {
  id: RealAnimationId;
  label: string;
  shortLabel: string;
  loop: boolean;
}

export const REAL_ANIMATION_META: RealAnimationMeta[] = [
  { id: 'idle', label: 'Repouso', shortLabel: 'Idle', loop: true },
  { id: 'walk', label: 'Andar', shortLabel: 'Andar', loop: true },
  { id: 'run', label: 'Correr', shortLabel: 'Correr', loop: true },
  { id: 'sprint', label: 'Arrancada', shortLabel: 'Sprint', loop: true },
  { id: 'fly', label: 'Voo ODM', shortLabel: 'Voo ODM', loop: true },
  { id: 'fall', label: 'Queda', shortLabel: 'Queda', loop: true },
  { id: 'salute', label: 'Saudação', shortLabel: 'Saudar', loop: true },
  { id: 'attack1', label: 'Ataque 1', shortLabel: 'Atq 1', loop: false },
  { id: 'attack2', label: 'Ataque 2', shortLabel: 'Atq 2', loop: false },
  { id: 'attack3', label: 'Ataque 3', shortLabel: 'Atq 3', loop: false },
  { id: 'reload', label: 'Recarregar Gás', shortLabel: 'Gás', loop: false },
  { id: 'hit', label: 'Impacto', shortLabel: 'Hit', loop: false },
];

export interface RealCharacterMeta {
  id: RealCharacterId;
  label: string;
  role: string;
  accent: string;
}

export const REAL_CHARACTER_META: RealCharacterMeta[] = [
  { id: 'eren', label: 'Eren', role: '104º Esquadrão', accent: '#10b981' },
  { id: 'mikasa', label: 'Mikasa', role: 'Cachecol Vermelho', accent: '#ef4444' },
  { id: 'levi', label: 'Levi', role: 'Capitão', accent: '#38bdf8' },
  { id: 'erwin', label: 'Erwin', role: 'Comandante', accent: '#f59e0b' },
];

interface BinSlice {
  posOff: number;
  posLen: number;
  normOff: number;
  normLen: number;
  uvOff: number;
  uvLen: number;
  idxOff: number;
  idxLen: number;
  idxType: 'u16' | 'u32';
  wOff?: number;
  wLen?: number;
  biOff?: number;
  biLen?: number;
}

interface BuildingManifestEntry {
  name: string;
  vertexCount: number;
  size: [number, number, number];
  submeshes: { start: number; count: number; materialKey: string }[];
  bin: BinSlice;
}

interface BoneManifestEntry {
  name: string;
  rawName: string;
  parent: number;
  pos: [number, number, number];
  quat: [number, number, number, number];
}

interface CharacterPartManifest {
  name: string;
  isODM: boolean;
  materialKey: string;
  skinned?: boolean;
  attachBone?: string | null;
  vc: number;
  bin: BinSlice;
}

interface CharacterManifestEntry {
  id: RealCharacterId;
  label: string;
  height: number;
  rawHeight: number;
  partCount: number;
  odmPartCount: number;
  skinnedPartCount?: number;
  boneCount: number;
  bones: BoneManifestEntry[];
  anchors: {
    l_tip: [number, number, number];
    r_tip: [number, number, number];
    l_nozzle?: [number, number, number];
    r_nozzle?: [number, number, number];
    bone?: string | null;
  };
  parts: CharacterPartManifest[];
}

interface AnimationClipManifest {
  id: RealAnimationId;
  source: string;
  label: string;
  loop: boolean;
  duration: number;
  tracks: { bone: string; t: number[]; q: number[] }[];
  hipsBob?: { t: number[]; dy: number[] } | null;
}

export interface RealAssetsBundle {
  buildings: Record<string, {
    geometry: THREE.BufferGeometry;
    materials: THREE.MeshStandardMaterial[];
    size: [number, number, number];
  }>;
  characters: Record<RealCharacterId, {
    meta: CharacterManifestEntry;
    parts: {
      name: string;
      isODM: boolean;
      skinned: boolean;
      attachBone: string | null;
      geometry: THREE.BufferGeometry;
      material: THREE.MeshStandardMaterial;
    }[];
  }>;
  animationClips: Partial<Record<RealAnimationId, AnimationClipManifest>>;
  animationIds: RealAnimationId[];
  textures: THREE.Texture[];
  materials: THREE.MeshStandardMaterial[];
}

export interface RealCharacterInstance {
  id: RealCharacterId;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  odmGroup: THREE.Group;
  bones: THREE.Bone[];
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<RealAnimationId, THREE.AnimationAction>>;
  getCurrentAnim: () => RealAnimationId;
  getAnimDuration: (id: RealAnimationId) => number;
  playAnim: (id: RealAnimationId, fade?: number, restart?: boolean) => void;
  leftHookOrigin: THREE.Object3D;
  rightHookOrigin: THREE.Object3D;
  leftNozzle: THREE.Object3D;
  rightNozzle: THREE.Object3D;
  height: number;
  partCount: number;
  odmPartCount: number;
  skinnedPartCount: number;
  boneCount: number;
  dispose: () => void;
}

export interface RealVillageColliderEntry {
  mesh: THREE.Mesh;
  name: string;
  box: THREE.Box3;
}

export interface RealVillageInstance {
  group: THREE.Group;
  colliders: RealVillageColliderEntry[];
  hookableMeshes: THREE.Mesh[];
  windmillFan: THREE.Object3D | null;
  buildingCount: number;
}

function buildGeometryFromBin(buf: ArrayBuffer, slice: BinSlice, copyUvForAo = false): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();

  const posArr = new Float32Array(buf, slice.posOff, slice.posLen / 4);
  geo.setAttribute('position', new THREE.BufferAttribute(posArr.slice(), 3));

  if (slice.normLen > 0) {
    const normArr = new Float32Array(buf, slice.normOff, slice.normLen / 4);
    geo.setAttribute('normal', new THREE.BufferAttribute(normArr.slice(), 3));
  }

  if (slice.uvLen > 0) {
    const uvArr = new Float32Array(buf, slice.uvOff, slice.uvLen / 4);
    const uvCopy = uvArr.slice();
    geo.setAttribute('uv', new THREE.BufferAttribute(uvCopy, 2));
    if (copyUvForAo) {
      geo.setAttribute('uv1', new THREE.BufferAttribute(uvCopy.slice(), 2));
    }
  }

  if (slice.idxType === 'u32') {
    const idxArr = new Uint32Array(buf, slice.idxOff, slice.idxLen / 4);
    geo.setIndex(new THREE.BufferAttribute(idxArr.slice(), 1));
  } else {
    const idxArr = new Uint16Array(buf, slice.idxOff, slice.idxLen / 2);
    geo.setIndex(new THREE.BufferAttribute(idxArr.slice(), 1));
  }

  if (slice.wOff !== undefined && slice.wLen && slice.biOff !== undefined && slice.biLen) {
    const wArr = new Float32Array(buf, slice.wOff, slice.wLen / 4);
    const biArr = new Uint16Array(buf, slice.biOff, slice.biLen / 2);
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wArr.slice(), 4));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(biArr.slice(), 4));
  }

  if (slice.normLen === 0) {
    geo.computeVertexNormals();
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

const ENV_TEX_SPECS: Record<
  string,
  {
    albedo: string;
    normal?: string;
    ao?: string;
    roughness: number;
    metalness: number;
    normalScale?: number;
    repeat?: number;
    doubleSide?: boolean;
  }
> = {
  beam: {
    albedo: 'beam_albedo.png',
    normal: 'beam_normals.png',
    roughness: 0.78,
    metalness: 0.05,
    normalScale: 0.85,
  },
  bricks: {
    albedo: 'bricks_albedo.png',
    normal: 'bricks_normals.png',
    roughness: 0.9,
    metalness: 0.04,
    normalScale: 1.0,
  },
  buildings: {
    albedo: 'buildings_albedo.png',
    normal: 'buildings_normals.png',
    roughness: 0.85,
    metalness: 0.05,
    normalScale: 0.9,
  },
  buildings_2: {
    albedo: 'buildings_2_albedo.png',
    normal: 'buildings_2_normals.png',
    roughness: 0.84,
    metalness: 0.06,
    normalScale: 0.9,
  },
  buildings_3: {
    albedo: 'buildings_3_albedo.png',
    normal: 'buildings_3__normals.png',
    roughness: 0.82,
    metalness: 0.08,
    normalScale: 0.9,
  },
  planks: {
    albedo: 'planks_albedo.png',
    normal: 'planks_normals.png',
    roughness: 0.8,
    metalness: 0.04,
    normalScale: 0.9,
  },
  planks_2: {
    albedo: 'planks_2_albedo.png',
    normal: 'planks_2_normals.png',
    roughness: 0.82,
    metalness: 0.04,
    normalScale: 0.85,
  },
  plaster: {
    albedo: 'plaster_albedo.png',
    normal: 'plaster_normals.png',
    roughness: 0.9,
    metalness: 0.02,
    normalScale: 0.8,
  },
  plaster2: {
    albedo: 'plaster2_albedo.png',
    normal: 'plaster2_normals.png',
    roughness: 0.9,
    metalness: 0.02,
    normalScale: 0.8,
  },
  roof_2: {
    albedo: 'roof_2_albedo.png',
    normal: 'roof_2_normals.png',
    roughness: 0.72,
    metalness: 0.06,
    normalScale: 1.0,
    doubleSide: true,
  },
  thatch: {
    albedo: 'thatch_albedo.png',
    normal: 'thatch_normals.png',
    ao: 'thatch_ao.png',
    roughness: 0.94,
    metalness: 0.01,
    normalScale: 1.05,
    doubleSide: true,
  },
  wood: {
    albedo: 'wood_albedo.png',
    normal: 'wood_normals.png',
    roughness: 0.82,
    metalness: 0.04,
    normalScale: 0.9,
  },
};

const CHAR_TEX_SPECS: Record<
  string,
  { file: string; roughness: number; metalness: number; doubleSide: boolean }
> = {
  char_head_eren: { file: '0698_1.png', roughness: 0.72, metalness: 0.02, doubleSide: true },
  char_shirt_eren: { file: '0698_11.png', roughness: 0.84, metalness: 0.02, doubleSide: true },
  char_head_mikasa: { file: '0703_1.png', roughness: 0.7, metalness: 0.02, doubleSide: true },
  char_shirt_mikasa: { file: '0703_11.png', roughness: 0.84, metalness: 0.02, doubleSide: true },
  char_head_levi: { file: '0843_1.png', roughness: 0.7, metalness: 0.02, doubleSide: true },
  char_shirt_levi: { file: '0843_11.png', roughness: 0.84, metalness: 0.02, doubleSide: true },
  char_head_erwin: { file: '0853_1_highlight.png', roughness: 0.7, metalness: 0.02, doubleSide: true },
  char_shirt_erwin: { file: '0853_11.png', roughness: 0.84, metalness: 0.02, doubleSide: true },
  clothes: { file: 'clothes.png', roughness: 0.78, metalness: 0.04, doubleSide: true },
  survey: { file: 'survey.png', roughness: 0.76, metalness: 0.05, doubleSide: true },
  blade: { file: 'blade.png', roughness: 0.24, metalness: 0.86, doubleSide: true },
  odm_blade_spare: { file: '0908_5.png', roughness: 0.3, metalness: 0.78, doubleSide: true },
  odm: { file: '908_0.png', roughness: 0.38, metalness: 0.72, doubleSide: true },
};

export async function loadRealAssetsBundle(
  maxAnisotropy: number,
  onProgress?: (pct: number, label: string) => void,
): Promise<RealAssetsBundle> {
  onProgress?.(5, 'Carregando manifests reais...');

  const [bJsonRes, cJsonRes, aJsonRes, bBinRes, cBinRes] = await Promise.all([
    fetch('/real_assets/buildings.json'),
    fetch('/real_assets/characters.json'),
    fetch('/real_assets/animations.json'),
    fetch('/real_assets/buildings.bin'),
    fetch('/real_assets/characters.bin'),
  ]);

  if (!bJsonRes.ok || !cJsonRes.ok || !bBinRes.ok || !cBinRes.ok) {
    throw new Error('Falha ao carregar pacotes binários em /real_assets/');
  }

  onProgress?.(25, 'Decodificando geometrias e animações reais...');

  const [bManifest, cManifest, aManifest, bBin, cBin] = await Promise.all([
    bJsonRes.json() as Promise<{ buildings: Record<string, BuildingManifestEntry> }>,
    cJsonRes.json() as Promise<{ characters: Record<RealCharacterId, CharacterManifestEntry> }>,
    aJsonRes.ok
      ? (aJsonRes.json() as Promise<{ clips: Partial<Record<RealAnimationId, AnimationClipManifest>> }>)
      : Promise.resolve({ clips: {} as Partial<Record<RealAnimationId, AnimationClipManifest>> }),
    bBinRes.arrayBuffer(),
    cBinRes.arrayBuffer(),
  ]);

  const loader = new THREE.TextureLoader();
  const texCache = new Map<string, THREE.Texture>();
  const allTextures: THREE.Texture[] = [];
  const allMaterials: THREE.MeshStandardMaterial[] = [];

  const loadTex = (filename: string, isSRGB: boolean, repeat = 1): Promise<THREE.Texture> => {
    const cacheKey = `${filename}:${isSRGB ? 'srgb' : 'lin'}:${repeat}`;
    const cached = texCache.get(cacheKey);
    if (cached) return Promise.resolve(cached);

    return new Promise((resolve, reject) => {
      loader.load(
        `/real_assets/textures/${filename}`,
        (tex) => {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.anisotropy = Math.min(8, maxAnisotropy);
          if (repeat !== 1) tex.repeat.set(repeat, repeat);
          tex.needsUpdate = true;
          texCache.set(cacheKey, tex);
          allTextures.push(tex);
          resolve(tex);
        },
        undefined,
        () => reject(new Error(`Falha ao carregar textura: ${filename}`)),
      );
    });
  };

  onProgress?.(45, 'Carregando texturas PBR reais...');

  // Preload all environment PBR materials
  const envMaterials: Record<string, THREE.MeshStandardMaterial> = {};
  const envEntries = Object.entries(ENV_TEX_SPECS);
  await Promise.all(
    envEntries.map(async ([key, spec]) => {
      const [map, normalMap, aoMap] = await Promise.all([
        loadTex(spec.albedo, true, spec.repeat ?? 1),
        spec.normal ? loadTex(spec.normal, false, spec.repeat ?? 1) : Promise.resolve(null),
        spec.ao ? loadTex(spec.ao, false, spec.repeat ?? 1) : Promise.resolve(null),
      ]);
      const mat = new THREE.MeshStandardMaterial({
        name: `env_${key}`,
        map,
        normalMap: normalMap ?? undefined,
        normalScale: spec.normalScale ? new THREE.Vector2(spec.normalScale, spec.normalScale) : undefined,
        aoMap: aoMap ?? undefined,
        aoMapIntensity: aoMap ? 0.65 : undefined,
        roughness: spec.roughness,
        metalness: spec.metalness,
        side: spec.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      });
      envMaterials[key] = mat;
      allMaterials.push(mat);
    }),
  );

  // Wall brick material with stronger tiling for the colossal Great_Wall_01
  const [wallAlbedo, wallNormal] = await Promise.all([
    loadTex('bricks_albedo.png', true, 1),
    loadTex('bricks_normals.png', false, 1),
  ]);
  const wallAlbedoTiled = wallAlbedo.clone();
  wallAlbedoTiled.wrapS = THREE.RepeatWrapping;
  wallAlbedoTiled.wrapT = THREE.RepeatWrapping;
  wallAlbedoTiled.repeat.set(8, 2.2);
  wallAlbedoTiled.colorSpace = THREE.SRGBColorSpace;
  wallAlbedoTiled.needsUpdate = true;
  allTextures.push(wallAlbedoTiled);

  const wallNormalTiled = wallNormal.clone();
  wallNormalTiled.wrapS = THREE.RepeatWrapping;
  wallNormalTiled.wrapT = THREE.RepeatWrapping;
  wallNormalTiled.repeat.set(8, 2.2);
  wallNormalTiled.colorSpace = THREE.NoColorSpace;
  wallNormalTiled.needsUpdate = true;
  allTextures.push(wallNormalTiled);

  const greatWallMat = new THREE.MeshStandardMaterial({
    name: 'great_wall_bricks',
    map: wallAlbedoTiled,
    normalMap: wallNormalTiled,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.92,
    metalness: 0.04,
    color: 0xd8cfc4,
  });
  allMaterials.push(greatWallMat);

  onProgress?.(72, 'Carregando texturas dos personagens e ODM...');

  // Preload all character & ODM materials
  const charMaterials: Record<string, THREE.MeshStandardMaterial> = {};
  const charEntries = Object.entries(CHAR_TEX_SPECS);
  await Promise.all(
    charEntries.map(async ([key, spec]) => {
      const map = await loadTex(spec.file, true, 1);
      const mat = new THREE.MeshStandardMaterial({
        name: `char_${key}`,
        map,
        roughness: spec.roughness,
        metalness: spec.metalness,
        side: spec.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      });
      charMaterials[key] = mat;
      allMaterials.push(mat);
    }),
  );

  onProgress?.(90, 'Montando personagens e vila...');

  // Build building geometries with multi-submesh groups
  const buildings: RealAssetsBundle['buildings'] = {};
  for (const [bName, entry] of Object.entries(bManifest.buildings)) {
    const needsAo = entry.submeshes.some((s) => s.materialKey === 'thatch');
    const geo = buildGeometryFromBin(bBin, entry.bin, needsAo);
    const mats: THREE.MeshStandardMaterial[] = [];

    geo.clearGroups();
    entry.submeshes.forEach((sub, idx) => {
      geo.addGroup(sub.start, sub.count, idx);
      if (bName === 'Great_Wall_01') {
        mats.push(greatWallMat);
      } else {
        mats.push(envMaterials[sub.materialKey] ?? envMaterials.buildings);
      }
    });

    buildings[bName] = {
      geometry: geo,
      materials: mats,
      size: entry.size,
    };
  }

  // Build character parts (with skinning attributes when available)
  const characters = {} as RealAssetsBundle['characters'];
  for (const cid of ['eren', 'mikasa', 'levi', 'erwin'] as RealCharacterId[]) {
    const entry = cManifest.characters[cid];
    if (!entry) continue;
    const parts = entry.parts.map((p) => {
      const geo = buildGeometryFromBin(cBin, p.bin, false);
      const mat = charMaterials[p.materialKey] ?? charMaterials.clothes;
      return {
        name: p.name,
        isODM: p.isODM,
        skinned: Boolean(p.skinned && p.bin.wLen && p.bin.biLen),
        attachBone: p.attachBone ?? null,
        geometry: geo,
        material: mat,
      };
    });
    characters[cid] = { meta: entry, parts };
  }

  const animationClips = aManifest.clips ?? {};
  const animationIds = Object.keys(animationClips) as RealAnimationId[];

  onProgress?.(100, 'Pronto');

  return {
    buildings,
    characters,
    animationClips,
    animationIds,
    textures: allTextures,
    materials: allMaterials,
  };
}

function buildCharacterAnimationClips(
  hipsRestPos: [number, number, number],
  clipDefs: Partial<Record<RealAnimationId, AnimationClipManifest>>,
  validBones: Set<string>,
): Partial<Record<RealAnimationId, THREE.AnimationClip>> {
  const result: Partial<Record<RealAnimationId, THREE.AnimationClip>> = {};
  const [rx, ry, rz] = hipsRestPos;

  for (const [key, def] of Object.entries(clipDefs) as [RealAnimationId, AnimationClipManifest | undefined][]) {
    if (!def || !def.tracks.length) continue;
    const tracks: THREE.KeyframeTrack[] = [];

    for (const tr of def.tracks) {
      if (!validBones.has(tr.bone)) continue;
      if (tr.t.length > 0 && tr.q.length === tr.t.length * 4) {
        tracks.push(
          new THREE.QuaternionKeyframeTrack(
            `${tr.bone}.quaternion`,
            tr.t,
            tr.q,
            THREE.InterpolateLinear,
          ),
        );
      }
    }

    if (def.hipsBob && def.hipsBob.t.length > 0 && def.hipsBob.dy.length === def.hipsBob.t.length && validBones.has('mixamorig_Hips')) {
      const posValues = new Array<number>(def.hipsBob.t.length * 3);
      for (let i = 0; i < def.hipsBob.t.length; i++) {
        posValues[i * 3] = rx;
        posValues[i * 3 + 1] = ry + def.hipsBob.dy[i];
        posValues[i * 3 + 2] = rz;
      }
      tracks.push(
        new THREE.VectorKeyframeTrack(
          'mixamorig_Hips.position',
          def.hipsBob.t,
          posValues,
          THREE.InterpolateLinear,
        ),
      );
    }

    if (tracks.length > 0) {
      result[key] = new THREE.AnimationClip(key, def.duration, tracks);
    }
  }

  return result;
}

export function buildRealCharacterGroup(
  id: RealCharacterId,
  bundle: RealAssetsBundle,
): RealCharacterInstance {
  const data = bundle.characters[id];
  const root = new THREE.Group();
  root.name = `RealCharacter_${id}`;

  const bodyPivot = new THREE.Group();
  bodyPivot.name = `BodyPivot_${id}`;
  root.add(bodyPivot);

  const odmGroup = new THREE.Group();
  odmGroup.name = `ODMGear_${id}`;
  bodyPivot.add(odmGroup);

  // Build real Mixamo THREE.Bone hierarchy matching normalized RH bind pose
  const boneEntries = data.meta.bones ?? [];
  const bones: THREE.Bone[] = [];
  const boneMap = new Map<string, THREE.Bone>();

  for (const b of boneEntries) {
    const bone = new THREE.Bone();
    bone.name = b.name;
    bone.position.set(b.pos[0], b.pos[1], b.pos[2]);
    bone.quaternion.set(b.quat[0], b.quat[1], b.quat[2], b.quat[3]);
    bones.push(bone);
    boneMap.set(b.name, bone);
  }

  for (let i = 0; i < boneEntries.length; i++) {
    const parIdx = boneEntries[i].parent;
    if (parIdx >= 0 && parIdx < bones.length) {
      bones[parIdx].add(bones[i]);
    } else {
      bodyPivot.add(bones[i]);
    }
  }

  // Compute exact rest-pose boneInverses while root & bodyPivot are at identity
  root.updateMatrixWorld(true);
  const boneInverses = bones.map((bone) => bone.matrixWorld.clone().invert());
  const skeleton = bones.length > 0 ? new THREE.Skeleton(bones, boneInverses) : null;

  let skinnedPartCount = 0;
  for (const p of data.parts) {
    if (p.skinned && skeleton) {
      const skinnedMesh = new THREE.SkinnedMesh(p.geometry, p.material);
      skinnedMesh.name = p.name;
      skinnedMesh.castShadow = true;
      skinnedMesh.receiveShadow = true;
      skinnedMesh.frustumCulled = false;
      bodyPivot.add(skinnedMesh);
      skinnedMesh.bind(skeleton);
      skinnedPartCount++;
    } else {
      const mesh = new THREE.Mesh(p.geometry, p.material);
      mesh.name = p.name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const targetBone = p.attachBone ? boneMap.get(p.attachBone) : undefined;
      if (targetBone) {
        targetBone.add(mesh);
      } else if (p.isODM) {
        odmGroup.add(mesh);
      } else {
        bodyPivot.add(mesh);
      }
    }
  }

  // Attach real hook & gas nozzle origins to the animated Hips bone so cables follow every movement
  const anchorBoneName = data.meta.anchors.bone ?? 'mixamorig_Hips';
  const anchorParent = boneMap.get(anchorBoneName) ?? bodyPivot;
  const lTip = data.meta.anchors.l_tip ?? [-0.23, -0.15, -0.22];
  const rTip = data.meta.anchors.r_tip ?? [0.23, -0.15, -0.22];
  const lNoz = data.meta.anchors.l_nozzle ?? [-0.18, -0.19, 0.55];
  const rNoz = data.meta.anchors.r_nozzle ?? [0.18, -0.19, 0.55];

  const leftHookOrigin = new THREE.Object3D();
  leftHookOrigin.position.set(lTip[0], lTip[1], lTip[2]);
  anchorParent.add(leftHookOrigin);

  const rightHookOrigin = new THREE.Object3D();
  rightHookOrigin.position.set(rTip[0], rTip[1], rTip[2]);
  anchorParent.add(rightHookOrigin);

  const leftNozzle = new THREE.Object3D();
  leftNozzle.position.set(lNoz[0], lNoz[1], lNoz[2]);
  anchorParent.add(leftNozzle);

  const rightNozzle = new THREE.Object3D();
  rightNozzle.position.set(rNoz[0], rNoz[1], rNoz[2]);
  anchorParent.add(rightNozzle);

  // Build real Unity Mixamo AnimationMixer & actions
  const mixer = new THREE.AnimationMixer(bodyPivot);
  const hipsEntry = boneEntries.find((b) => b.name === 'mixamorig_Hips');
  const hipsRestPos: [number, number, number] = hipsEntry ? hipsEntry.pos : [0, 0.98, 0];
  const validBoneSet = new Set(boneMap.keys());
  const builtClips = buildCharacterAnimationClips(hipsRestPos, bundle.animationClips, validBoneSet);

  const actions: Partial<Record<RealAnimationId, THREE.AnimationAction>> = {};
  const durations: Partial<Record<RealAnimationId, number>> = {};

  for (const [animId, clip] of Object.entries(builtClips) as [RealAnimationId, THREE.AnimationClip][]) {
    const def = bundle.animationClips[animId];
    const action = mixer.clipAction(clip);
    const isLoop = def?.loop ?? true;
    action.setLoop(isLoop ? THREE.LoopRepeat : THREE.LoopOnce, isLoop ? Infinity : 1);
    action.clampWhenFinished = !isLoop;
    action.enabled = true;
    actions[animId] = action;
    durations[animId] = clip.duration;
  }

  let currentAnim: RealAnimationId = 'idle';
  if (actions.idle) {
    actions.idle.play();
    mixer.update(0);
  }

  const playAnim = (animId: RealAnimationId, fade = 0.18, restart = false) => {
    const nextAction = actions[animId];
    if (!nextAction) return;
    if (animId === currentAnim && !restart) {
      if (!nextAction.isRunning()) {
        nextAction.enabled = true;
        nextAction.play();
      }
      return;
    }

    const prevAction = actions[currentAnim];
    currentAnim = animId;

    nextAction.enabled = true;
    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);
    if (restart || !(bundle.animationClips[animId]?.loop ?? true)) {
      nextAction.reset();
    }
    nextAction.play();

    if (prevAction && prevAction !== nextAction) {
      if (fade > 0) {
        prevAction.crossFadeTo(nextAction, fade, false);
      } else {
        prevAction.stop();
      }
    }
  };

  return {
    id,
    root,
    bodyPivot,
    odmGroup,
    bones,
    mixer,
    actions,
    getCurrentAnim: () => currentAnim,
    getAnimDuration: (animId) => durations[animId] ?? 0.6,
    playAnim,
    leftHookOrigin,
    rightHookOrigin,
    leftNozzle,
    rightNozzle,
    height: data.meta.height,
    partCount: data.meta.partCount,
    odmPartCount: data.meta.odmPartCount,
    skinnedPartCount,
    boneCount: bones.length,
    dispose: () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(bodyPivot);
      skeleton?.dispose();
    },
  };
}

interface BuildingPlacement {
  asset: string;
  label: string;
  x: number;
  z: number;
  rotY: number;
  scale?: [number, number, number];
}

export function buildRealVillageGroup(bundle: RealAssetsBundle): RealVillageInstance {
  const group = new THREE.Group();
  group.name = 'RealShiganshinaVillage';

  const colliders: RealVillageColliderEntry[] = [];
  const hookableMeshes: THREE.Mesh[] = [];
  let windmillFan: THREE.Object3D | null = null;
  let buildingCount = 0;

  // Coherent walled Shiganshina district:
  // Open central plaza around (0, 0, 12), cross streets, all 10 unique village buildings,
  // street lantern/details, rotating windmill fan, and monumental Great_Wall_01 perimeter.
  const placements: BuildingPlacement[] = [
    // West side of main street
    { asset: 'bakery', label: 'Padaria', x: -16, z: 2, rotY: Math.PI / 2, scale: [1.15, 1.15, 1.15] },
    { asset: 'dom', label: 'Casa', x: -17, z: -12, rotY: Math.PI / 2, scale: [1.2, 1.2, 1.2] },
    { asset: 'smith', label: 'Ferraria', x: -18, z: -27, rotY: Math.PI / 2, scale: [1.2, 1.2, 1.2] },
    { asset: 'barrack', label: 'Quartel', x: -34, z: -10, rotY: 0, scale: [1.3, 1.3, 1.3] },
    { asset: 'warehouse', label: 'Armazém', x: -34, z: 10, rotY: Math.PI / 2, scale: [1.25, 1.25, 1.25] },
    { asset: 'quarry', label: 'Pedreira', x: -36, z: -32, rotY: 0.2, scale: [1.2, 1.2, 1.2] },
    { asset: 'dom', label: 'Casa', x: -19, z: 22, rotY: Math.PI / 2, scale: [1.15, 1.15, 1.15] },

    // East side of main street
    { asset: 'marketpace', label: 'Mercado', x: 15, z: 4, rotY: -Math.PI / 2, scale: [1.25, 1.25, 1.25] },
    { asset: 'ironworks', label: 'Fundição', x: 18, z: -14, rotY: -Math.PI / 2, scale: [1.2, 1.2, 1.2] },
    { asset: 'sawmill', label: 'Serraria', x: 18, z: -30, rotY: -Math.PI / 2, scale: [1.2, 1.2, 1.2] },
    { asset: 'barrack', label: 'Quartel Leste', x: 35, z: -12, rotY: Math.PI, scale: [1.3, 1.3, 1.3] },
    { asset: 'bakery', label: 'Padaria Leste', x: 35, z: 10, rotY: -Math.PI / 2, scale: [1.15, 1.15, 1.15] },
    { asset: 'dom', label: 'Casa Leste', x: 20, z: 24, rotY: -Math.PI / 2, scale: [1.2, 1.2, 1.2] },
    { asset: 'warehouse', label: 'Depósito Leste', x: 36, z: -32, rotY: -Math.PI / 2, scale: [1.2, 1.2, 1.2] },

    // Focal landmark directly ahead of spawn
    { asset: 'windmill', label: 'Moinho', x: 0, z: -46, rotY: 0, scale: [1.25, 1.25, 1.25] },

    // Flanking secondary district buildings near the north wall
    { asset: 'dom', label: 'Casa Norte-Oeste', x: -20, z: -48, rotY: 0, scale: [1.25, 1.25, 1.25] },
    { asset: 'dom', label: 'Casa Norte-Leste', x: 20, z: -48, rotY: 0, scale: [1.25, 1.25, 1.25] },
    { asset: 'smith', label: 'Oficina Sul', x: -42, z: 30, rotY: Math.PI / 2, scale: [1.15, 1.15, 1.15] },
    { asset: 'ironworks', label: 'Ferreiro Sul', x: 40, z: 28, rotY: -Math.PI / 2, scale: [1.15, 1.15, 1.15] },

    // Street architectural details (detale.006) lining the plaza
    { asset: 'detale.006', label: 'Poste', x: -7.5, z: 11, rotY: 0, scale: [1.0, 1.0, 1.0] },
    { asset: 'detale.006', label: 'Poste', x: 7.5, z: 11, rotY: Math.PI, scale: [1.0, 1.0, 1.0] },
    { asset: 'detale.006', label: 'Poste', x: -7.5, z: -8, rotY: 0, scale: [1.0, 1.0, 1.0] },
    { asset: 'detale.006', label: 'Poste', x: 7.5, z: -8, rotY: Math.PI, scale: [1.0, 1.0, 1.0] },

    // Monumental real Great_Wall_01 enclosing the entire village district
    { asset: 'Great_Wall_01', label: 'Muralha Norte', x: 0, z: -78, rotY: Math.PI / 2, scale: [0.24, 0.85, 0.72] },
    { asset: 'Great_Wall_01', label: 'Muralha Sul', x: 0, z: 68, rotY: Math.PI / 2, scale: [0.24, 0.75, 0.72] },
    { asset: 'Great_Wall_01', label: 'Muralha Oeste', x: -78, z: -5, rotY: 0, scale: [0.24, 0.8, 0.65] },
    { asset: 'Great_Wall_01', label: 'Muralha Leste', x: 78, z: -5, rotY: 0, scale: [0.24, 0.8, 0.65] },
  ];

  // Subtle paved village street strips (grounded cleanly with polygonOffset)
  const streetMat = new THREE.MeshStandardMaterial({
    color: 0x5c554c,
    roughness: 0.94,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(14, 130), streetMat);
  mainRoad.rotation.x = -Math.PI / 2;
  mainRoad.position.set(0, 0.02, -4);
  mainRoad.receiveShadow = true;
  group.add(mainRoad);

  const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(140, 10), streetMat);
  crossRoad.rotation.x = -Math.PI / 2;
  crossRoad.position.set(0, 0.022, 12);
  crossRoad.receiveShadow = true;
  group.add(crossRoad);

  const plaza = new THREE.Mesh(new THREE.CircleGeometry(11.5, 36), streetMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.024, 12);
  plaza.receiveShadow = true;
  group.add(plaza);

  for (const p of placements) {
    const asset = bundle.buildings[p.asset];
    if (!asset) continue;

    const mesh = new THREE.Mesh(asset.geometry, asset.materials);
    mesh.name = `${p.asset}_${p.label}`;
    mesh.position.set(p.x, 0, p.z);
    mesh.rotation.y = p.rotY;
    if (p.scale) {
      mesh.scale.set(p.scale[0], p.scale[1], p.scale[2]);
    }
    mesh.castShadow = p.asset !== 'Great_Wall_01';
    mesh.receiveShadow = true;
    group.add(mesh);

    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);

    // Mount rotating real fan mesh onto the windmill tower
    if (p.asset === 'windmill' && bundle.buildings.fan) {
      const fanAsset = bundle.buildings.fan;
      const fanPivot = new THREE.Group();
      fanPivot.name = 'WindmillFanPivot';
      const sy = p.scale ? p.scale[1] : 1;
      fanPivot.position.set(p.x, 14.2 * sy, p.z + 4.35 * (p.scale ? p.scale[2] : 1));
      const fanMesh = new THREE.Mesh(fanAsset.geometry, fanAsset.materials);
      fanMesh.position.set(0, -4.0, 0); // center vertically (fan height = 8m)
      fanMesh.castShadow = true;
      fanMesh.receiveShadow = true;
      fanPivot.scale.setScalar(1.35);
      fanPivot.add(fanMesh);
      group.add(fanPivot);
      windmillFan = fanPivot;
    }

    // Add real building/wall colliders & hookable meshes (skip small street lamp details for physics boxes)
    hookableMeshes.push(mesh);
    if (p.asset !== 'detale.006') {
      colliders.push({
        mesh,
        name: p.label,
        box,
      });
    }
    buildingCount++;
  }

  return {
    group,
    colliders,
    hookableMeshes,
    windmillFan,
    buildingCount,
  };
}

export function disposeRealAssetsBundle(bundle: RealAssetsBundle) {
  for (const b of Object.values(bundle.buildings)) {
    b.geometry.dispose();
  }
  for (const c of Object.values(bundle.characters)) {
    for (const p of c.parts) {
      p.geometry.dispose();
    }
  }
  for (const m of bundle.materials) {
    m.dispose();
  }
  for (const t of bundle.textures) {
    t.dispose();
  }
}
