import * as THREE from 'three';

export interface ProceduralTextures {
  courtyard: THREE.CanvasTexture;
  courtyardBump: THREE.CanvasTexture;
  limestone: THREE.CanvasTexture;
  limestoneBump: THREE.CanvasTexture;
  steel: THREE.CanvasTexture;
  terrainDetail: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  dirtBump: THREE.CanvasTexture;
  dugDirt: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  stoneBlock: THREE.CanvasTexture;
  stoneBlockBump: THREE.CanvasTexture;
  woodBark: THREE.CanvasTexture;
  woodBarkBump: THREE.CanvasTexture;
  woodPlanks: THREE.CanvasTexture;
  woodPlanksBump: THREE.CanvasTexture;
  leaves: THREE.CanvasTexture;
  leavesBump: THREE.CanvasTexture;
  houseWall: THREE.CanvasTexture;
  houseWallBump: THREE.CanvasTexture;
  houseRoof: THREE.CanvasTexture;
  houseRoofBump: THREE.CanvasTexture;
  dispose: () => void;
}

// Fast deterministic seeded hash -> [0, 1)
function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

// Seamless periodic value noise on [0, period)
function periodicNoise(x: number, y: number, periodX: number, periodY: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = fade(x - xi);
  const fy = fade(y - yi);

  const x0 = ((xi % periodX) + periodX) % periodX;
  const x1 = (x0 + 1) % periodX;
  const y0 = ((yi % periodY) + periodY) % periodY;
  const y1 = (y0 + 1) % periodY;

  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);

  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function tileableFbm(
  u: number,
  v: number,
  baseFreqX: number,
  baseFreqY: number,
  octaves: number,
  seed: number,
): number {
  let val = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseFreqX;
  let fy = baseFreqY;
  for (let i = 0; i < octaves; i++) {
    val += periodicNoise(u * fx, v * fy, Math.max(1, Math.round(fx)), Math.max(1, Math.round(fy)), seed + i * 73) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return norm > 0 ? val / norm : 0;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function configureTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function makeNoisePair(
  size: number,
  anisotropy: number,
  sampler: (u: number, v: number, x: number, y: number) => { r: number; g: number; b: number; h: number },
  repeatX = 1,
  repeatY = 1,
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const sample = sampler(u, v, x, y);
      const idx = (y * size + x) * 4;
      cImg.data[idx] = clampByte(sample.r);
      cImg.data[idx + 1] = clampByte(sample.g);
      cImg.data[idx + 2] = clampByte(sample.b);
      cImg.data[idx + 3] = 255;

      const hv = clampByte(sample.h * 255);
      bImg.data[idx] = hv;
      bImg.data[idx + 1] = hv;
      bImg.data[idx + 2] = hv;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: configureTexture(colorCanvas, anisotropy, true, repeatX, repeatY),
    bump: configureTexture(bumpCanvas, anisotropy, false, repeatX, repeatY),
  };
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Arena courtyard stone tiles with fBm weathering
  const courtyardPair = makeNoisePair(
    256,
    maxAnisotropy,
    (u, v) => {
      const rows = 4;
      const cols = 4;
      const gy = (v * rows) % 1;
      const rowIdx = Math.floor(v * rows);
      const gx = ((u * cols) + (rowIdx % 2 === 0 ? 0 : 0.5)) % 1;
      const colIdx = Math.floor(u * cols + (rowIdx % 2 === 0 ? 0 : 0.5));
      const isGrout = gx < 0.035 || gx > 0.965 || gy < 0.035 || gy > 0.965;
      const n = tileableFbm(u, v, 8, 8, 4, 101);
      const speck = hash2(Math.floor(u * 256), Math.floor(v * 256), 17);
      if (isGrout) {
        return { r: 24 + n * 14, g: 29 + n * 15, b: 38 + n * 18, h: 0.12 };
      }
      const alt = (rowIdx + colIdx) % 2 === 0 ? 0 : 12;
      const vBase = 38 + alt + n * 28 + (speck - 0.5) * 12;
      return { r: vBase, g: vBase + 7, b: vBase + 17, h: 0.55 + n * 0.35 };
    },
    24,
    24,
  );

  // 2. Arena limestone masonry with chipped noise edge
  const limestonePair = makeNoisePair(
    256,
    maxAnisotropy,
    (u, v) => {
      const rows = 6;
      const cols = 3;
      const rowIdx = Math.floor(v * rows);
      const gy = (v * rows) % 1;
      const gx = (u * cols + (rowIdx % 2 === 0 ? 0 : 0.5)) % 1;
      const colIdx = Math.floor(u * cols + (rowIdx % 2 === 0 ? 0 : 0.5));
      const n = tileableFbm(u, v, 10, 10, 4, 211);
      const isGrout = gy < 0.05 || gx < 0.03;
      if (isGrout) return { r: 122 + n * 20, g: 112 + n * 18, b: 96 + n * 16, h: 0.2 };
      const tint = ((rowIdx * 7 + colIdx * 13) % 3) * 10 - 8;
      return {
        r: 178 + tint + n * 34,
        g: 168 + tint + n * 32,
        b: 152 + tint + n * 28,
        h: 0.6 + n * 0.35,
      };
    },
    2,
    6,
  );

  // 3. Brushed steel with anisotropic noise streaks
  const steel = makeBrushedMetalTexture('#535d6b', '#768294', maxAnisotropy);
  steel.repeat.set(2, 2);

  // 4. Neutral bright terrain detail noise (preserves biome vertexColors while adding rich grain/grass blades)
  const terrainPair = makeNoisePair(
    256,
    maxAnisotropy,
    (u, v) => {
      const macro = tileableFbm(u, v, 6, 6, 4, 307);
      const blades = tileableFbm(u, v, 24, 24, 2, 419);
      const fine = hash2(Math.floor(u * 256), Math.floor(v * 256), 521);
      const lum = 188 + macro * 52 + (blades - 0.5) * 34 + (fine - 0.5) * 18;
      return { r: lum, g: lum + 4, b: lum - 4, h: 0.25 + macro * 0.45 + blades * 0.3 };
    },
    5,
    5,
  );

  // 5. Dirt / soil noise (Monte de Terra & Bloco de Terra)
  const dirtPair = makeNoisePair(256, maxAnisotropy, (u, v) => {
    const n = tileableFbm(u, v, 8, 8, 4, 601);
    const grit = tileableFbm(u, v, 24, 24, 2, 617);
    const pebble = hash2(Math.floor(u * 64), Math.floor(v * 64), 631);
    const isPebble = pebble > 0.96;
    if (isPebble) {
      return { r: 152, g: 138, b: 120, h: 0.92 };
    }
    const r = 88 + n * 58 + (grit - 0.5) * 28;
    const g = 58 + n * 42 + (grit - 0.5) * 20;
    const b = 32 + n * 24 + (grit - 0.5) * 14;
    return { r, g, b, h: 0.2 + n * 0.5 + grit * 0.3 };
  });

  // 6. Freshly dug dark damp soil patch
  const dugDirtPair = makeNoisePair(128, maxAnisotropy, (u, v) => {
    const n = tileableFbm(u, v, 6, 6, 3, 709);
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    const rim = Math.max(0, Math.min(1, d));
    return {
      r: 52 + n * 38 + rim * 18,
      g: 34 + n * 24 + rim * 12,
      b: 18 + n * 14 + rim * 8,
      h: 0.2 + rim * 0.5 + n * 0.3,
    };
  });

  // 7. Natural rock / boulder noise (Rocha)
  const stonePair = makeNoisePair(256, maxAnisotropy, (u, v) => {
    const n = tileableFbm(u, v, 6, 6, 5, 809);
    const cracks = Math.abs(tileableFbm(u, v, 10, 10, 3, 823) - 0.5) * 2;
    const vein = cracks < 0.08 ? -28 : 0;
    const base = 96 + n * 78 + vein;
    return { r: base, g: base + 4, b: base + 10, h: 0.25 + n * 0.55 + (vein < 0 ? -0.18 : 0.15) };
  });

  // 8. Crafted stone block (Bloco de Pedra) with carved bevel + cobble noise
  const stoneBlockPair = makeNoisePair(256, maxAnisotropy, (u, v) => {
    const n = tileableFbm(u, v, 8, 8, 4, 853);
    const border = Math.min(u, 1 - u, v, 1 - v);
    const bevel = border < 0.045 ? -36 : border < 0.08 ? 14 : 0;
    const midSeam = Math.abs(v - 0.5) < 0.018 || (v < 0.5 ? Math.abs(u - 0.5) < 0.018 : Math.abs(u - 0.25) < 0.016 || Math.abs(u - 0.75) < 0.016);
    const seamDrop = midSeam ? -28 : 0;
    const base = 104 + n * 58 + bevel + seamDrop;
    return { r: base - 2, g: base + 3, b: base + 12, h: midSeam || border < 0.045 ? 0.15 : 0.55 + n * 0.4 };
  });

  // 9. Tree bark (anisotropic vertical noise fibers)
  const woodBarkPair = makeNoisePair(256, maxAnisotropy, (u, v) => {
    const ridge = tileableFbm(u, v, 18, 4, 4, 907);
    const groove = Math.sin(u * Math.PI * 16 + ridge * 3.8) * 0.5 + 0.5;
    const knot = tileableFbm(u, v, 6, 6, 2, 919);
    const r = 64 + groove * 44 + ridge * 28 - (knot < 0.25 ? 18 : 0);
    const g = 42 + groove * 28 + ridge * 20 - (knot < 0.25 ? 12 : 0);
    const b = 24 + groove * 16 + ridge * 10;
    return { r, g, b, h: 0.15 + groove * 0.55 + ridge * 0.3 };
  });

  // 10. Crafted wood planks (Bloco de Madeira)
  const woodPlanksPair = makeNoisePair(256, maxAnisotropy, (u, v) => {
    const planks = 4;
    const plankIdx = Math.floor(v * planks);
    const py = (v * planks) % 1;
    const isSeam = py < 0.045 || py > 0.96 || (plankIdx % 2 === 0 ? Math.abs(u - 0.5) < 0.014 : Math.abs(u - 0.012) < 0.012);
    const warp = tileableFbm(u, v, 4, 10, 3, 941 + plankIdx * 11);
    const grain = Math.sin((v * 26 + warp * 4.2 + plankIdx * 1.3) * Math.PI) * 0.5 + 0.5;
    const shade = (plankIdx % 2 === 0 ? 8 : -8);
    if (isSeam) return { r: 62, g: 38, b: 18, h: 0.12 };
    return {
      r: 138 + shade + grain * 42 + warp * 24,
      g: 92 + shade * 0.7 + grain * 28 + warp * 16,
      b: 44 + shade * 0.4 + grain * 14 + warp * 10,
      h: 0.5 + grain * 0.3 + warp * 0.2,
    };
  });

  // 11. Dappled tree leaves / foliage canopy noise
  const leavesPair = makeNoisePair(256, maxAnisotropy, (u, v) => {
    const cluster = tileableFbm(u, v, 10, 10, 4, 971);
    const micro = hash2(Math.floor(u * 128), Math.floor(v * 128), 983);
    const r = 28 + cluster * 46 + (micro - 0.5) * 14;
    const g = 74 + cluster * 78 + (micro - 0.5) * 20;
    const b = 34 + cluster * 38 + (micro - 0.5) * 12;
    return { r, g, b, h: 0.2 + cluster * 0.65 + micro * 0.15 };
  });

  // 12. House stucco wall noise
  const houseWallPair = makeNoisePair(256, maxAnisotropy, (u, v) => {
    const n = tileableFbm(u, v, 8, 8, 4, 1021);
    const fine = hash2(Math.floor(u * 256), Math.floor(v * 256), 1031);
    const lum = 194 + n * 38 + (fine - 0.5) * 12;
    return { r: lum, g: lum - 9, b: lum - 20, h: 0.4 + n * 0.5 };
  });

  // 13. House terracotta roof shingles noise
  const houseRoofPair = makeNoisePair(
    256,
    maxAnisotropy,
    (u, v) => {
      const rows = 8;
      const cols = 6;
      const rIdx = Math.floor(v * rows);
      const ry = (v * rows) % 1;
      const rx = (u * cols + (rIdx % 2 === 0 ? 0 : 0.5)) % 1;
      const cIdx = Math.floor(u * cols + (rIdx % 2 === 0 ? 0 : 0.5));
      const n = tileableFbm(u, v, 8, 8, 3, 1061);
      const isEdge = ry < 0.08 || rx < 0.04;
      const tileVar = (hash2(cIdx, rIdx, 1087) - 0.5) * 28;
      if (isEdge) return { r: 84, g: 30, b: 24, h: 0.15 };
      return {
        r: 146 + tileVar + n * 34,
        g: 54 + tileVar * 0.4 + n * 20,
        b: 42 + tileVar * 0.3 + n * 16,
        h: 0.35 + ry * 0.45 + n * 0.2,
      };
    },
    2,
    2,
  );

  return {
    courtyard: courtyardPair.map,
    courtyardBump: courtyardPair.bump,
    limestone: limestonePair.map,
    limestoneBump: limestonePair.bump,
    steel,
    terrainDetail: terrainPair.map,
    terrainBump: terrainPair.bump,
    dirt: dirtPair.map,
    dirtBump: dirtPair.bump,
    dugDirt: dugDirtPair.map,
    stone: stonePair.map,
    stoneBump: stonePair.bump,
    stoneBlock: stoneBlockPair.map,
    stoneBlockBump: stoneBlockPair.bump,
    woodBark: woodBarkPair.map,
    woodBarkBump: woodBarkPair.bump,
    woodPlanks: woodPlanksPair.map,
    woodPlanksBump: woodPlanksPair.bump,
    leaves: leavesPair.map,
    leavesBump: leavesPair.bump,
    houseWall: houseWallPair.map,
    houseWallBump: houseWallPair.bump,
    houseRoof: houseRoofPair.map,
    houseRoofBump: houseRoofPair.bump,
    dispose: () => {
      courtyardPair.map.dispose();
      courtyardPair.bump.dispose();
      limestonePair.map.dispose();
      limestonePair.bump.dispose();
      steel.dispose();
      terrainPair.map.dispose();
      terrainPair.bump.dispose();
      dirtPair.map.dispose();
      dirtPair.bump.dispose();
      dugDirtPair.map.dispose();
      stonePair.map.dispose();
      stonePair.bump.dispose();
      stoneBlockPair.map.dispose();
      stoneBlockPair.bump.dispose();
      woodBarkPair.map.dispose();
      woodBarkPair.bump.dispose();
      woodPlanksPair.map.dispose();
      woodPlanksPair.bump.dispose();
      leavesPair.map.dispose();
      leavesPair.bump.dispose();
      houseWallPair.map.dispose();
      houseWallPair.bump.dispose();
      houseRoofPair.map.dispose();
      houseRoofPair.bump.dispose();
    },
  };
}

function makeBrushedMetalTexture(base: string, streak: string, anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = y % 6 === 0 ? streak : 'rgba(0,0,0,0.09)';
    ctx.globalAlpha = 0.22 + hash2(y, 3, 401) * 0.28;
    ctx.fillRect(0, y, size, 1);
  }
  ctx.globalAlpha = 1;

  return configureTexture(canvas, anisotropy, true, 1, 1);
}

export type CharacterModelId = 'capsule' | 'scout' | 'soldier' | 'mech';

export interface ScoutRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  cloak: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftHookOrigin: THREE.Object3D;
  rightHookOrigin: THREE.Object3D;
  leftNozzle: THREE.Object3D;
  rightNozzle: THREE.Object3D;
  setModel: (modelId: CharacterModelId) => void;
  dispose: () => void;
}

function clearAndDisposeGroup(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}

function addPart(
  parent: THREE.Group,
  geo: THREE.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
  roughness = 0.55,
  metalness = 0.12,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color, roughness, metalness }),
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function buildScoutRig(initialModel: CharacterModelId = 'capsule'): ScoutRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Clean replaceable visual container (matches Unity's Visual_ReplaceWithYourCharacter child)
  const visualGroup = new THREE.Group();
  visualGroup.name = 'Visual_ReplaceWithYourCharacter';
  bodyPivot.add(visualGroup);

  // Non-rendered dummy anchors kept solely to preserve the existing simulator interface untouched
  const dummyGeo = new THREE.BufferGeometry();
  const dummyMat = new THREE.MeshBasicMaterial({ visible: false });
  let cloak: THREE.Mesh = new THREE.Mesh(dummyGeo, dummyMat);
  let leftLeg: THREE.Mesh = new THREE.Mesh(dummyGeo, dummyMat);
  let rightLeg: THREE.Mesh = new THREE.Mesh(dummyGeo, dummyMat);
  cloak.visible = false;
  leftLeg.visible = false;
  rightLeg.visible = false;
  bodyPivot.add(cloak, leftLeg, rightLeg);

  const setModel = (modelId: CharacterModelId) => {
    clearAndDisposeGroup(visualGroup);

    // Reset dummy animation targets
    cloak.rotation.set(0, 0, 0);
    leftLeg.rotation.set(0, 0, 0);
    rightLeg.rotation.set(0, 0, 0);
    cloak = new THREE.Mesh(dummyGeo, dummyMat);
    leftLeg = new THREE.Mesh(dummyGeo, dummyMat);
    rightLeg = new THREE.Mesh(dummyGeo, dummyMat);
    cloak.visible = false;
    leftLeg.visible = false;
    rightLeg.visible = false;

    if (modelId === 'scout' || modelId === 'soldier') {
      const isScout = modelId === 'scout';
      const torsoCol = isScout ? 0x3b5d44 : 0x334155;
      const pantsCol = isScout ? 0x6b4a2c : 0x1e293b;
      const headCol = isScout ? 0xe0be9f : 0x2b3440;
      addPart(visualGroup, new THREE.BoxGeometry(0.56, 0.64, 0.3), torsoCol, 0, 1.18, 0, 0.65, isScout ? 0.08 : 0.45);
      addPart(visualGroup, new THREE.SphereGeometry(0.19, 16, 12), headCol, 0, 1.72, 0, 0.5, isScout ? 0.05 : 0.5);
      addPart(visualGroup, new THREE.CapsuleGeometry(0.085, 0.42, 6, 10), torsoCol, -0.37, 1.16, 0, 0.6, 0.15);
      addPart(visualGroup, new THREE.CapsuleGeometry(0.085, 0.42, 6, 10), torsoCol, 0.37, 1.16, 0, 0.6, 0.15);
      leftLeg = addPart(visualGroup, new THREE.CapsuleGeometry(0.105, 0.54, 6, 10), pantsCol, -0.15, 0.44, 0, 0.7, 0.15);
      rightLeg = addPart(visualGroup, new THREE.CapsuleGeometry(0.105, 0.54, 6, 10), pantsCol, 0.15, 0.44, 0, 0.7, 0.15);
      if (isScout) {
        cloak = addPart(visualGroup, new THREE.BoxGeometry(0.64, 0.72, 0.06), 0x214a31, 0, 1.18, -0.2, 0.9, 0.02);
      } else {
        addPart(visualGroup, new THREE.BoxGeometry(0.28, 0.09, 0.08), 0x38bdf8, 0, 1.74, 0.16, 0.2, 0.6);
      }
      return;
    }

    if (modelId === 'mech') {
      addPart(visualGroup, new THREE.BoxGeometry(0.76, 0.7, 0.54), 0xd98e1e, 0, 1.24, 0, 0.38, 0.65);
      addPart(visualGroup, new THREE.BoxGeometry(0.44, 0.14, 0.08), 0x2dd4bf, 0, 1.35, 0.27, 0.2, 0.2);
      addPart(visualGroup, new THREE.BoxGeometry(0.26, 0.44, 0.34), 0x273242, -0.52, 1.34, 0, 0.42, 0.72);
      addPart(visualGroup, new THREE.BoxGeometry(0.26, 0.44, 0.34), 0x273242, 0.52, 1.34, 0, 0.42, 0.72);
      leftLeg = addPart(visualGroup, new THREE.BoxGeometry(0.26, 0.88, 0.28), 0x273242, -0.22, 0.44, 0, 0.45, 0.72);
      rightLeg = addPart(visualGroup, new THREE.BoxGeometry(0.26, 0.88, 0.28), 0x273242, 0.22, 0.44, 0, 0.45, 0.72);
      return;
    }

    // Default capsule placeholder
    const capsuleMesh = addPart(
      visualGroup,
      new THREE.CapsuleGeometry(0.36, 1.28, 12, 24),
      0xe6eaf0,
      0,
      1.0,
      0,
      0.48,
      0.08,
    );
    capsuleMesh.name = 'CapsulePlaceholder';
  };

  setModel(initialModel);

  // Launch & exhaust anchor transforms on the root rig (independent from replaceable visual mesh)
  const leftHookOrigin = new THREE.Object3D();
  leftHookOrigin.position.set(-0.36, 1.15, 0.16);
  bodyPivot.add(leftHookOrigin);

  const rightHookOrigin = new THREE.Object3D();
  rightHookOrigin.position.set(0.36, 1.15, 0.16);
  bodyPivot.add(rightHookOrigin);

  const leftNozzle = new THREE.Object3D();
  leftNozzle.position.set(-0.32, 0.94, -0.36);
  bodyPivot.add(leftNozzle);

  const rightNozzle = new THREE.Object3D();
  rightNozzle.position.set(0.32, 0.94, -0.36);
  bodyPivot.add(rightNozzle);

  return {
    root,
    bodyPivot,
    get cloak() { return cloak; },
    get leftLeg() { return leftLeg; },
    get rightLeg() { return rightLeg; },
    leftHookOrigin,
    rightHookOrigin,
    leftNozzle,
    rightNozzle,
    setModel,
    dispose: () => {
      clearAndDisposeGroup(visualGroup);
      dummyGeo.dispose();
      dummyMat.dispose();
    },
  };
}
