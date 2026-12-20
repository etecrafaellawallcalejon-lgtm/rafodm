import * as THREE from 'three';
import type { ProceduralTerrainConfig } from '../types/terrain';
import type { ProceduralTextures } from './odmSceneAssets';

// Fast deterministic seeded hash -> [0, 1)
function hash2D(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fade(fx);
  const v = fade(fz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbmNoise2D(x: number, z: number, seed: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += valueNoise2D(x * freq, z * freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return norm > 0 ? value / norm : 0;
}

interface TerrainChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  props: THREE.Mesh[];
}

export class ODMProceduralTerrain {
  private readonly scene: THREE.Scene;
  private readonly root: THREE.Group;
  private readonly chunks = new Map<string, TerrainChunk>();
  private config: ProceduralTerrainConfig;
  private lastCenterCx = Number.NaN;
  private lastCenterCz = Number.NaN;

  // Shared materials & geometries for fast chunk streaming
  private readonly terrainMat: THREE.MeshStandardMaterial;
  private readonly trunkMat: THREE.MeshStandardMaterial;
  private readonly leafMat: THREE.MeshStandardMaterial;
  private readonly wallMat: THREE.MeshStandardMaterial;
  private readonly roofMat: THREE.MeshStandardMaterial;
  private readonly doorMat: THREE.MeshStandardMaterial;
  private readonly rockMat: THREE.MeshStandardMaterial;

  private readonly trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.6, 6);
  private readonly leafGeo = new THREE.ConeGeometry(2.1, 5.2, 7);
  private readonly houseWallGeo = new THREE.BoxGeometry(6.8, 4.6, 6.2);
  private readonly houseRoofGeo = new THREE.ConeGeometry(5.5, 3.2, 4);
  private readonly houseDoorGeo = new THREE.BoxGeometry(1.4, 2.5, 0.25);
  private readonly rockGeo = new THREE.DodecahedronGeometry(1.45, 0);

  constructor(
    scene: THREE.Scene,
    initialConfig: ProceduralTerrainConfig,
    textures?: ProceduralTextures,
  ) {
    this.scene = scene;
    this.config = { ...initialConfig };
    this.root = new THREE.Group();
    this.root.name = 'ProceduralTerrainRoot';
    this.root.visible = this.config.mode === 'procedural';
    this.scene.add(this.root);

    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures?.terrainDetail ?? null,
      bumpMap: textures?.terrainBump ?? null,
      bumpScale: 0.14,
      roughness: 0.92,
      metalness: 0.03,
    });
    this.trunkMat = new THREE.MeshStandardMaterial({
      color: textures ? 0xffffff : 0x5c3d28,
      map: textures?.woodBark ?? null,
      bumpMap: textures?.woodBarkBump ?? null,
      bumpScale: 0.08,
      roughness: 0.95,
    });
    this.leafMat = new THREE.MeshStandardMaterial({
      color: textures ? 0xffffff : 0x2d6b42,
      map: textures?.leaves ?? null,
      bumpMap: textures?.leavesBump ?? null,
      bumpScale: 0.09,
      roughness: 0.88,
    });
    this.wallMat = new THREE.MeshStandardMaterial({
      color: textures ? 0xffffff : 0xd8cfc2,
      map: textures?.houseWall ?? null,
      bumpMap: textures?.houseWallBump ?? null,
      bumpScale: 0.05,
      roughness: 0.88,
    });
    this.roofMat = new THREE.MeshStandardMaterial({
      color: textures ? 0xffffff : 0x9e3b30,
      map: textures?.houseRoof ?? null,
      bumpMap: textures?.houseRoofBump ?? null,
      bumpScale: 0.1,
      roughness: 0.78,
    });
    this.doorMat = new THREE.MeshStandardMaterial({
      color: textures ? 0xb08050 : 0x4b3222,
      map: textures?.woodPlanks ?? null,
      bumpMap: textures?.woodPlanksBump ?? null,
      bumpScale: 0.05,
      roughness: 0.85,
    });
    this.rockMat = new THREE.MeshStandardMaterial({
      color: textures ? 0xffffff : 0x6c7580,
      map: textures?.stone ?? null,
      bumpMap: textures?.stoneBump ?? null,
      bumpScale: 0.12,
      roughness: 0.94,
    });
  }

  public getConfig(): ProceduralTerrainConfig {
    return this.config;
  }

  public isEnabled(): boolean {
    return this.config.mode === 'procedural';
  }

  public applyConfig(next: ProceduralTerrainConfig, playerPos: THREE.Vector3) {
    this.config = { ...next };
    this.root.visible = this.config.mode === 'procedural';
    this.clearAllChunks();
    this.lastCenterCx = Number.NaN;
    this.lastCenterCz = Number.NaN;
    if (this.config.mode === 'procedural') {
      this.update(playerPos);
    }
  }

  public getHeightAt(worldX: number, worldZ: number): number {
    if (this.config.mode !== 'procedural') return 0;
    const s = this.config.noiseScale;
    const n = fbmNoise2D(worldX * s, worldZ * s, this.config.seed, 4);
    // Flatten gently around spawn (0, 12) so the player always starts on clear ground
    const spawnDist = Math.hypot(worldX, worldZ - 12);
    const spawnFlatten = THREE.MathUtils.clamp((spawnDist - 8) / 22, 0, 1);
    const rawHeight = (n - 0.36) * this.config.heightAmplitude * 1.45;
    return Math.max(-1.2, rawHeight * spawnFlatten);
  }

  public update(playerPos: THREE.Vector3) {
    if (this.config.mode !== 'procedural') return;
    const cs = this.config.chunkSize;
    const cx = Math.floor(playerPos.x / cs);
    const cz = Math.floor(playerPos.z / cs);
    if (cx === this.lastCenterCx && cz === this.lastCenterCz) return;
    this.lastCenterCx = cx;
    this.lastCenterCz = cz;

    const vd = Math.max(1, Math.min(4, Math.round(this.config.viewDistance)));
    const needed = new Set<string>();

    for (let dz = -vd; dz <= vd; dz++) {
      for (let dx = -vd; dx <= vd; dx++) {
        const key = `${cx + dx},${cz + dz}`;
        needed.add(key);
        if (!this.chunks.has(key)) {
          this.chunks.set(key, this.buildChunk(cx + dx, cz + dz, key));
        }
      }
    }

    for (const [key, chunk] of this.chunks.entries()) {
      if (!needed.has(key)) {
        this.disposeChunk(chunk);
        this.chunks.delete(key);
      }
    }
  }

  public getHookableMeshes(): THREE.Mesh[] {
    if (this.config.mode !== 'procedural') return [];
    const out: THREE.Mesh[] = [];
    for (const c of this.chunks.values()) {
      for (const m of c.props) {
        if (m.parent) out.push(m);
      }
    }
    return out;
  }

  private buildChunk(cx: number, cz: number, key: string): TerrainChunk {
    const { chunkSize, chunkSegments, seed, treeDensity, houseDensity, rockDensity } = this.config;
    const originX = cx * chunkSize;
    const originZ = cz * chunkSize;

    const geo = new THREE.PlaneGeometry(chunkSize, chunkSize, chunkSegments, chunkSegments);
    geo.rotateX(-Math.PI / 2);

    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const lx = posAttr.getX(i);
      const lz = posAttr.getZ(i);
      const wx = originX + chunkSize * 0.5 + lx;
      const wz = originZ + chunkSize * 0.5 + lz;
      const h = this.getHeightAt(wx, wz);
      posAttr.setY(i, h);

      // Height-based natural biome tint
      if (h < -0.25) col.setHex(0x8e8368); // shoreline sand
      else if (h < 3.5) col.setHex(0x4f7d45); // low grass
      else if (h < 9.5) col.setHex(0x3f693e); // highland grass
      else if (h < 15.5) col.setHex(0x6e7378); // rocky ridge
      else col.setHex(0xcbd5df); // snow cap

      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMesh = new THREE.Mesh(geo, this.terrainMat);
    terrainMesh.position.set(originX + chunkSize * 0.5, 0, originZ + chunkSize * 0.5);
    terrainMesh.receiveShadow = true;

    const group = new THREE.Group();
    group.add(terrainMesh);

    const props: THREE.Mesh[] = [];

    // Houses (hookable landmarks!)
    const maxHouses = Math.floor(houseDensity * 4.5);
    for (let i = 0; i < maxHouses; i++) {
      const r1 = hash2D(cx * 31 + i, cz * 17 + i, seed + 501);
      const r2 = hash2D(cx * 13 + i, cz * 29 + i, seed + 911);
      const r3 = hash2D(cx * 7 + i, cz * 41 + i, seed + 131);
      if (r3 > houseDensity + 0.15) continue;

      const wx = originX + 8 + r1 * (chunkSize - 16);
      const wz = originZ + 8 + r2 * (chunkSize - 16);
      if (Math.hypot(wx, wz - 12) < 14) continue;
      const wy = this.getHeightAt(wx, wz);

      const house = new THREE.Group();
      house.position.set(wx, wy, wz);
      house.rotation.y = Math.floor(r3 * 4) * (Math.PI / 2);

      const walls = new THREE.Mesh(this.houseWallGeo, this.wallMat);
      walls.position.y = 2.1;
      walls.castShadow = true;
      walls.receiveShadow = true;
      house.add(walls);

      const roof = new THREE.Mesh(this.houseRoofGeo, this.roofMat);
      roof.position.y = 5.95;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      house.add(roof);

      const door = new THREE.Mesh(this.houseDoorGeo, this.doorMat);
      door.position.set(0, 1.15, 3.12);
      house.add(door);

      group.add(house);
      props.push(walls);
    }

    // Trees
    const maxTrees = Math.floor(treeDensity * 18);
    for (let i = 0; i < maxTrees; i++) {
      const r1 = hash2D(cx * 19 + i * 3, cz * 23 + i * 5, seed + 211);
      const r2 = hash2D(cx * 37 + i * 7, cz * 11 + i * 2, seed + 617);
      const wx = originX + 3 + r1 * (chunkSize - 6);
      const wz = originZ + 3 + r2 * (chunkSize - 6);
      if (Math.hypot(wx, wz - 12) < 9) continue;
      const wy = this.getHeightAt(wx, wz);
      if (wy > 13) continue;

      const scale = 0.8 + hash2D(cx + i, cz - i, seed + 333) * 0.7;
      const trunk = new THREE.Mesh(this.trunkGeo, this.trunkMat);
      trunk.position.set(wx, wy + 1.6 * scale, wz);
      trunk.scale.setScalar(scale);
      trunk.castShadow = true;
      group.add(trunk);

      const leaves = new THREE.Mesh(this.leafGeo, this.leafMat);
      leaves.position.set(wx, wy + 5.2 * scale, wz);
      leaves.scale.setScalar(scale);
      leaves.castShadow = true;
      group.add(leaves);
      props.push(leaves);
    }

    // Rocks / Boulders
    const maxRocks = Math.floor(rockDensity * 10);
    for (let i = 0; i < maxRocks; i++) {
      const r1 = hash2D(cx * 43 + i, cz * 53 + i, seed + 777);
      const r2 = hash2D(cx * 61 + i, cz * 71 + i, seed + 888);
      const wx = originX + 4 + r1 * (chunkSize - 8);
      const wz = originZ + 4 + r2 * (chunkSize - 8);
      if (Math.hypot(wx, wz - 12) < 8) continue;
      const wy = this.getHeightAt(wx, wz);
      const rock = new THREE.Mesh(this.rockGeo, this.rockMat);
      const sc = 0.7 + r1 * 1.1;
      rock.position.set(wx, wy + 0.55 * sc, wz);
      rock.scale.set(sc * 1.15, sc * 0.75, sc);
      rock.rotation.set(r1 * 2, r2 * 4, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }

    this.root.add(group);
    return { key, cx, cz, group, terrainMesh, props };
  }

  private disposeChunk(chunk: TerrainChunk) {
    this.root.remove(chunk.group);
    chunk.terrainMesh.geometry.dispose();
  }

  private clearAllChunks() {
    for (const chunk of this.chunks.values()) {
      this.disposeChunk(chunk);
    }
    this.chunks.clear();
  }

  public dispose() {
    this.clearAllChunks();
    this.scene.remove(this.root);
    this.terrainMat.dispose();
    this.trunkMat.dispose();
    this.leafMat.dispose();
    this.wallMat.dispose();
    this.roofMat.dispose();
    this.doorMat.dispose();
    this.rockMat.dispose();
    this.trunkGeo.dispose();
    this.leafGeo.dispose();
    this.houseWallGeo.dispose();
    this.houseRoofGeo.dispose();
    this.houseDoorGeo.dispose();
    this.rockGeo.dispose();
  }
}
