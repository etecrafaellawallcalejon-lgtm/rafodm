import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Heart,
  Mountain,
  RotateCcw,
  Settings,
  Users,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { ODM_PRESETS, type ODMParams, type SimTelemetry } from '../types/odm';
import {
  DEFAULT_TERRAIN_CONFIG,
  type ProceduralTerrainConfig,
} from '../types/terrain';
import { ODMAudioEngine, type ODMSoundSlot } from '../engine/odmAudio';
import { createProceduralTextures } from '../engine/odmSceneAssets';
import {
  buildRealCharacterGroup,
  buildRealVillageGroup,
  disposeRealAssetsBundle,
  loadRealAssetsBundle,
  REAL_ANIMATION_META,
  REAL_CHARACTER_META,
  type RealAnimationId,
  type RealAssetsBundle,
  type RealCharacterId,
  type RealCharacterInstance,
  type RealVillageInstance,
} from '../engine/realAssetLoader';
import { ODMProceduralTerrain } from '../engine/odmProceduralTerrain';
import { PauseMenuModal } from './PauseMenuModal';
import { StartMenuOverlay } from './StartMenuOverlay';

type ViewMode = 'sim' | 'inspect' | 'village';

interface ODMSimulator3DProps {
  params: ODMParams;
  activePresetId: string;
  onSelectPreset: (presetId: string) => void;
}

interface ColliderBox {
  mesh: THREE.Mesh;
  name: string;
  isMoving?: boolean;
  lastPos: THREE.Vector3;
  velocity: THREE.Vector3;
  box: THREE.Box3;
}

interface HookRuntime {
  side: 'left' | 'right';
  attached: boolean;
  anchorWorld: THREE.Vector3;
  anchorLocal: THREE.Vector3;
  anchorTarget: ColliderBox | null;
  ropeLength: number;
  extendProgress: number;
  whipTime: number;
  tension01: number;
  line: THREE.Line;
  positions: Float32Array;
  clampMesh: THREE.Mesh;
}

// Pre-allocated scratch math helpers for zero GC inside render loop
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _vForward = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _vRayOrigin = new THREE.Vector3();
const _vRayDir = new THREE.Vector3();
const _vLookPos = new THREE.Vector3();
const _vCamPivot = new THREE.Vector3();
const _qLook = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _colorTmp = new THREE.Color();

export function ODMSimulator3D({
  params,
  activePresetId,
  onSelectPreset,
}: ODMSimulator3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const paramsRef = useRef<ODMParams>(params);
  paramsRef.current = params;

  const actionsRef = useRef<{
    reset: () => void;
    toggleView: () => void;
    triggerDemoSwing: () => void;
    setAudio: (enabled: boolean) => void;
    loadCustomSound: (slot: ODMSoundSlot, file: File) => Promise<string>;
    clearCustomSound: (slot: ODMSoundSlot) => void;
    previewSound: (slot: ODMSoundSlot) => void;
    restartGame: () => void;
    applyTerrain: (next: ProceduralTerrainConfig) => void;
    setRealCharacter: (charId: RealCharacterId) => void;
    setViewMode: (mode: ViewMode) => void;
    playAnimation: (animId: RealAnimationId, restart?: boolean) => void;
    pauseAndUnlock: () => void;
    resumeControl: (lockPointer?: boolean) => void;
  } | null>(null);

  const [dockOpen, setDockOpen] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [customSoundNames, setCustomSoundNames] = useState<Partial<Record<ODMSoundSlot, string>>>({});
  const [webglError, setWebglError] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [terrainConfig, setTerrainConfig] = useState<ProceduralTerrainConfig>({
    ...DEFAULT_TERRAIN_CONFIG,
  });
  const [realCharacter, setRealCharacterState] = useState<RealCharacterId>('eren');
  const [previewAnim, setPreviewAnimState] = useState<RealAnimationId>('idle');
  const [viewMode, setViewModeState] = useState<ViewMode>('sim');
  const [loadingAssets, setLoadingAssets] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadLabel, setLoadLabel] = useState('Preparando assets reais...');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [assetSummary, setAssetSummary] = useState<{ buildings: number; parts: number; odmParts: number }>({
    buildings: 0,
    parts: 0,
    odmParts: 0,
  });
  const [userSensitivity, setUserSensitivity] = useState(params.sensitivity);
  const [userBaseFov, setUserBaseFov] = useState(params.baseFov);

  const gameStartedRef = useRef(false);
  gameStartedRef.current = gameStarted;
  const menuOpenRef = useRef(false);
  menuOpenRef.current = menuOpen;
  const viewModeRef = useRef<ViewMode>('sim');
  viewModeRef.current = viewMode;
  const userSensRef = useRef(userSensitivity);
  userSensRef.current = userSensitivity;
  const userFovRef = useRef(userBaseFov);
  userFovRef.current = userBaseFov;

  const [telemetry, setTelemetry] = useState<SimTelemetry>({
    speedMs: 0,
    speedKmh: 0,
    altitude: 0,
    gas: params.maxGas,
    maxGas: params.maxGas,
    leftAttached: false,
    rightAttached: false,
    leftDistance: 0,
    rightDistance: 0,
    targetValid: false,
    targetDistance: 0,
    targetLabel: '',
    stateLabel: 'Solo',
    isFirstPerson: false,
    pointerLocked: false,
    fov: params.baseFov,
    bestSpeedKmh: 0,
    hooksFired: 0,
    wallSide: 0,
    health: 100,
    maxHealth: 100,
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL once from renderer string (never UA)
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9fb2c7);
    scene.fog = new THREE.FogExp2(0xa5b4c4, 0.0046);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      paramsRef.current.baseFov,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      500,
    );

    // Warm golden-hour key light + cool sky/ground hemisphere fill
    const hemi = new THREE.HemisphereLight(0xdceaff, 0x4b443b, 1.05);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.35);
    sun.position.set(58, 92, 42);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -80;
    sun.shadow.camera.right = 80;
    sun.shadow.camera.top = 80;
    sun.shadow.camera.bottom = -80;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 230;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0x88b4e6, 0.65);
    rimLight.position.set(-60, 40, -50);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);

    // Sky dome gradient shader (zero external assets)
    const skyGeo = new THREE.SphereGeometry(280, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x28476e) },
        horizonColor: { value: new THREE.Color(0xcbd5df) },
        sunColor: { value: new THREE.Color(0xffe1ad) },
        sunDir: { value: new THREE.Vector3(58, 92, 42).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 1.15, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.65));
          float sunAmt = max(dot(dir, sunDir), 0.0);
          col += sunColor * pow(sunAmt, 14.0) * 0.45;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Arena group holds the real Shiganshina village ground, buildings, and Great Walls
    const arenaGroup = new THREE.Group();
    arenaGroup.name = 'RealVillageArenaGroup';
    scene.add(arenaGroup);

    // Base meadow/courtyard ground extending beyond the walled village
    const groundMat = new THREE.MeshStandardMaterial({
      map: textures.courtyard,
      bumpMap: textures.courtyardBump,
      bumpScale: 0.06,
      roughness: 0.92,
      metalness: 0.03,
      color: 0xa69d8a,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(460, 460), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    arenaGroup.add(ground);

    const colliders: ColliderBox[] = [];
    const hookableMeshes: THREE.Mesh[] = [];

    // Infinite procedural terrain streamer (optional alternative mode from menu/dock)
    const proceduralTerrain = new ODMProceduralTerrain(scene, DEFAULT_TERRAIN_CONFIG, textures);
    const getActiveHookables = () =>
      proceduralTerrain.isEnabled() ? proceduralTerrain.getHookableMeshes() : hookableMeshes;
    const getGroundY = (x: number, z: number) =>
      proceduralTerrain.isEnabled() ? proceduralTerrain.getHeightAt(x, z) : 0;

    // Real character container (switches seamlessly between Eren, Mikasa, Levi, Erwin)
    const playerContainer = new THREE.Group();
    playerContainer.name = 'RealPlayerContainer';
    scene.add(playerContainer);

    const realChars: Partial<Record<RealCharacterId, RealCharacterInstance>> = {};
    let activeCharId: RealCharacterId = 'eren';
    let activeChar: RealCharacterInstance | null = null;
    let realBundle: RealAssetsBundle | null = null;
    let realVillage: RealVillageInstance | null = null;

    // Fallback dummy origins until async bundle finishes (typically < 1.5s)
    const fallbackOrigin = new THREE.Object3D();
    playerContainer.add(fallbackOrigin);

    // Animation state machine variables
    let inspectAnimId: RealAnimationId = 'idle';
    let oneShotAnimTimer = 0;
    let saluteHeld = false;
    let attackComboIndex = 0;
    let lastSimAnim: RealAnimationId = 'idle';
    const attackSequence: RealAnimationId[] = ['attack1', 'attack2', 'attack3'];

    const triggerCharacterOneShot = (animId: RealAnimationId, fade = 0.1) => {
      if (!activeChar) return;
      saluteHeld = false;
      activeChar.playAnim(animId, fade, true);
      oneShotAnimTimer = Math.max(0.25, activeChar.getAnimDuration(animId) * 0.92);
      lastSimAnim = animId;
    };

    const selectRealCharacter = (id: RealCharacterId) => {
      activeCharId = id;
      for (const key of Object.keys(realChars) as RealCharacterId[]) {
        const inst = realChars[key];
        if (inst) inst.root.visible = key === id;
      }
      activeChar = realChars[id] ?? null;
      if (activeChar) {
        const syncAnim = viewModeRef.current === 'inspect' ? inspectAnimId : lastSimAnim;
        activeChar.playAnim(syncAnim, 0.05, false);
        activeChar.mixer.update(0);
        setAssetSummary((prev) => ({
          ...prev,
          parts: activeChar!.partCount,
          odmParts: activeChar!.odmPartCount,
        }));
      }
      setRealCharacterState(id);
    };

    let disposed = false;

    // Asynchronously load the REAL Unity meshes & PBR PNG textures
    loadRealAssetsBundle(maxAniso, (pct, label) => {
      if (disposed) return;
      setLoadProgress(pct);
      setLoadLabel(label);
    })
      .then((bundle) => {
        if (disposed) {
          disposeRealAssetsBundle(bundle);
          return;
        }
        realBundle = bundle;

        // Build real walled Shiganshina village (all 10 buildings + detale + windmill fan + Great Walls)
        realVillage = buildRealVillageGroup(bundle);
        arenaGroup.add(realVillage.group);

        for (const vc of realVillage.colliders) {
          colliders.push({
            mesh: vc.mesh,
            name: vc.name,
            isMoving: false,
            lastPos: vc.mesh.position.clone(),
            velocity: new THREE.Vector3(),
            box: vc.box,
          });
        }
        for (const hm of realVillage.hookableMeshes) {
          hookableMeshes.push(hm);
        }

        // Instantiate all 4 real characters sharing decoded geometries & textures
        for (const meta of REAL_CHARACTER_META) {
          const inst = buildRealCharacterGroup(meta.id, bundle);
          inst.root.visible = meta.id === activeCharId;
          playerContainer.add(inst.root);
          realChars[meta.id] = inst;
        }
        activeChar = realChars[activeCharId] ?? null;
        setAssetSummary({
          buildings: realVillage.buildingCount,
          parts: activeChar?.partCount ?? 0,
          odmParts: activeChar?.odmPartCount ?? 0,
        });
        setLoadingAssets(false);
        setLoadProgress(100);
        setLoadLabel('Pronto');
      })
      .catch((err: unknown) => {
        if (disposed) return;
        setLoadingAssets(false);
        setLoadError(err instanceof Error ? err.message : 'Erro ao carregar assets reais.');
      });

    // Create 2 multi-segment dynamic cables (max 32 vertices buffered)
    const MAX_SEGMENTS = 32;
    const createHookRuntime = (side: 'left' | 'right', colorHex: number): HookRuntime => {
      const positions = new Float32Array(MAX_SEGMENTS * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setDrawRange(0, 2);

      const mat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      line.visible = false;
      scene.add(line);

      const clampMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.75,
          roughness: 0.25,
          metalness: 0.85,
        }),
      );
      clampMesh.visible = false;
      scene.add(clampMesh);

      return {
        side,
        attached: false,
        anchorWorld: new THREE.Vector3(),
        anchorLocal: new THREE.Vector3(),
        anchorTarget: null,
        ropeLength: 10,
        extendProgress: 0,
        whipTime: 0,
        tension01: 0,
        line,
        positions,
        clampMesh,
      };
    };

    const leftHook = createHookRuntime('left', 0xf59e0b);
    const rightHook = createHookRuntime('right', 0x38bdf8);

    // Particle pool for gas exhaust & anchor impact sparks
    const MAX_PARTICLES = 140;
    const particlePositions = new Float32Array(MAX_PARTICLES * 3);
    const particleVel: THREE.Vector3[] = [];
    const particleLife = new Float32Array(MAX_PARTICLES);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      particlePositions[i * 3 + 1] = -999;
      particleVel.push(new THREE.Vector3());
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xe6f4ff,
      size: 0.38,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const particles = new THREE.Points(pGeo, pMat);
    particles.frustumCulled = false;
    scene.add(particles);
    let pCursor = 0;

    const spawnParticle = (pos: THREE.Vector3, vel: THREE.Vector3, life: number) => {
      const i = pCursor % MAX_PARTICLES;
      pCursor++;
      particlePositions[i * 3] = pos.x;
      particlePositions[i * 3 + 1] = pos.y;
      particlePositions[i * 3 + 2] = pos.z;
      particleVel[i].copy(vel);
      particleLife[i] = life;
    };

    // Anime-style Wind & Speed Lines pool (zero GC per frame, hollow cylinder around player)
    const WIND_LINES = 68;
    const windPos = new Float32Array(WIND_LINES * 2 * 3);
    const windCol = new Float32Array(WIND_LINES * 2 * 3);
    interface WindStreak {
      angle: number;
      radius: number;
      offset: number;
      speedMul: number;
      len: number;
      isAccent: boolean;
    }
    const windStreaks: WindStreak[] = [];
    for (let i = 0; i < WIND_LINES; i++) {
      windStreaks.push({
        angle: Math.random() * Math.PI * 2,
        radius: 2.1 + Math.random() * 4.4,
        offset: Math.random() * 18 - 9,
        speedMul: 0.75 + Math.random() * 0.7,
        len: 1.4 + Math.random() * 2.6,
        isAccent: i % 3 === 0,
      });
    }
    const windGeo = new THREE.BufferGeometry();
    windGeo.setAttribute('position', new THREE.BufferAttribute(windPos, 3));
    windGeo.setAttribute('color', new THREE.BufferAttribute(windCol, 3));
    const windMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const windLinesMesh = new THREE.LineSegments(windGeo, windMat);
    windLinesMesh.frustumCulled = false;
    windLinesMesh.visible = false;
    scene.add(windLinesMesh);
    let currentWindAlpha = 0;

    // Audio synthesizer
    const audio = new ODMAudioEngine();

    // Simple standalone Player Health state (no combat/enemies)
    const maxHealth = 100;
    let health = maxHealth;

    // Simulation state
    const playerPos = new THREE.Vector3(0, 0, 12);
    const smoothedPivot = new THREE.Vector3(0, 1.72, 12);
    const velocity = new THREE.Vector3();
    let yaw = 0;
    let pitch = 0.08;
    let camDistance = paramsRef.current.thirdPersonDistance;
    let lastThirdDist = paramsRef.current.thirdPersonDistance;
    let currentSafeDist = paramsRef.current.thirdPersonDistance;
    let currentPullback = 0;
    let currentFov = paramsRef.current.baseFov;
    let currentRoll = 0;
    let trauma = 0;
    let grounded = true;
    let wasGrounded = true;
    let peakFallSpeed = 0;
    let footstepTimer = 0.14;
    let coyoteTimer = 0;
    let jumpBufferTimer = 0;
    let airDashesRemaining = paramsRef.current.maxAirDashes;
    let airDashCooldown = 0;
    let wallSide: -1 | 0 | 1 = 0;
    const wallNormal = new THREE.Vector3(0, 1, 0);
    let gas = paramsRef.current.maxGas;
    let gasRechargeDelay = 0;
    let isBoosting = false;
    let bestSpeedKmh = 0;
    let hooksFired = 0;
    let pointerLocked = false;
    let isDragging = false;
    let lastMouseX = 0;
    let lastMouseY = 0;
    let elapsed = 0;
    let demoActiveTimer = 0;
    let lastHudPush = 0;
    let lastAccelX = 0;
    let lastAccelZ = 0;

    const keys = new Set<string>();
    const raycaster = new THREE.Raycaster();

    // Orbit inspection & village exploration camera states (no pointer lock required)
    let inspectYaw = 0.45;
    let inspectPitch = 0.14;
    let inspectDist = 2.65;
    let villageYaw = 0.55;
    let villagePitch = 0.42;
    let villageDist = 66;

    const resetPlayer = () => {
      playerPos.set(0, 0, 12);
      velocity.set(0, 0, 0);
      yaw = 0;
      pitch = 0.08;
      gas = paramsRef.current.maxGas;
      health = maxHealth;
      grounded = true;
      peakFallSpeed = 0;
      footstepTimer = 0.14;
      wallSide = 0;
      airDashesRemaining = paramsRef.current.maxAirDashes;
      airDashCooldown = 0;
      demoActiveTimer = 0;
      releaseHook(leftHook, true);
      releaseHook(rightHook, true);
      playerContainer.position.copy(playerPos);
      playerContainer.rotation.set(0, 0, 0);
      if (activeChar) activeChar.bodyPivot.rotation.set(0, 0, 0);
    };

    const toggleView = () => {
      if (camDistance <= paramsRef.current.firstPersonThreshold) {
        camDistance = Math.max(2.6, lastThirdDist);
      } else {
        lastThirdDist = camDistance;
        camDistance = 0;
      }
    };

    const attachHookFromRay = (hook: HookRuntime, rayOrigin: THREE.Vector3, rayDir: THREE.Vector3): boolean => {
      const p = paramsRef.current;
      if (!p.allowHookWhileGrounded && grounded) return false;

      raycaster.set(rayOrigin, rayDir);
      raycaster.far = p.maxRange;
      const hits = raycaster.intersectObjects(getActiveHookables(), false);
      if (hits.length === 0) return false;

      const hit = hits[0];
      const targetCollider = colliders.find((c) => c.mesh === hit.object) ?? null;

      hook.attached = true;
      hook.anchorWorld.copy(hit.point);
      hook.anchorTarget = targetCollider;
      if (targetCollider) {
        hook.anchorLocal.copy(hit.point).sub(targetCollider.mesh.position);
      } else {
        hook.anchorLocal.copy(hit.point);
      }

      _vA.set(playerPos.x, playerPos.y + 1.1, playerPos.z);
      const dist = _vA.distanceTo(hit.point);
      hook.ropeLength = Math.max(1.8, dist + p.ropeSlack);
      hook.extendProgress = 0;
      hook.whipTime = 0;
      hook.tension01 = 0.25;
      hook.line.visible = true;
      hook.clampMesh.visible = true;
      hook.clampMesh.position.copy(hit.point);

      const switching = (hook === leftHook ? rightHook.attached : leftHook.attached);
      _vB.copy(hit.point).sub(_vA).normalize();
      const impulse = switching ? p.switchDashImpulse : p.attachDashImpulse;
      velocity.addScaledVector(_vB, impulse);
      if (velocity.length() > p.maxHookSpeed) velocity.setLength(p.maxHookSpeed);

      trauma = Math.min(1, trauma + p.shakeTrauma * 0.45);
      hooksFired++;
      audio.unlock();
      audio.playHookFire(hook.side);
      const travelDelayMs = Math.min(72, Math.max(26, Math.round(dist * 1.4)));
      window.setTimeout(() => {
        if (hook.attached) audio.playHookAttach(hook.side);
      }, travelDelayMs);

      // Anchor sparks
      for (let i = 0; i < 10; i++) {
        _vC.set(
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.2) * 9,
          (Math.random() - 0.5) * 9,
        );
        spawnParticle(hit.point, _vC, 0.28 + Math.random() * 0.25);
      }

      return true;
    };

    const fireHook = (hook: HookRuntime, spreadAngle = 0) => {
      _vRayOrigin.copy(camera.position);
      camera.getWorldDirection(_vRayDir);
      if (Math.abs(spreadAngle) > 0.001) {
        _vRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _vRayDir.addScaledVector(_vRight, spreadAngle * 0.14).normalize();
      }
      attachHookFromRay(hook, _vRayOrigin, _vRayDir);
    };

    const releaseHook = (hook: HookRuntime, silent = false) => {
      if (!hook.attached) return;
      if (hook.anchorTarget && hook.anchorTarget.isMoving) {
        velocity.addScaledVector(hook.anchorTarget.velocity, 0.7);
      }
      hook.attached = false;
      hook.anchorTarget = null;
      hook.line.visible = false;
      hook.clampMesh.visible = false;
      hook.tension01 = 0;
      if (!silent) audio.playHookRelease(hook.side);
    };

    const triggerDemoSwing = () => {
      if (viewModeRef.current !== 'sim') {
        setViewModeState('sim');
        viewModeRef.current = 'sim';
      }
      resetPlayer();
      playerPos.set(0, 2.5, 16);
      velocity.set(0, 7, -14);
      yaw = 0;
      pitch = 0.22;
      _vRayOrigin.set(playerPos.x, playerPos.y + 1.5, playerPos.z);
      _vRayDir.set(-16, 8, -28).normalize();
      attachHookFromRay(leftHook, _vRayOrigin, _vRayDir);
      _vRayDir.set(16, 8, -28).normalize();
      attachHookFromRay(rightHook, _vRayOrigin, _vRayDir);
      demoActiveTimer = 2.6;
      audio.unlock();
      audio.playGasBurst();
    };

    actionsRef.current = {
      reset: resetPlayer,
      toggleView,
      triggerDemoSwing,
      setAudio: (enabled: boolean) => audio.setEnabled(enabled),
      loadCustomSound: async (slot: ODMSoundSlot, file: File) => {
        const name = await audio.loadCustomSound(slot, file);
        setCustomSoundNames(audio.getCustomSoundNames());
        return name;
      },
      clearCustomSound: (slot: ODMSoundSlot) => {
        audio.clearCustomSound(slot);
        setCustomSoundNames(audio.getCustomSoundNames());
      },
      previewSound: (slot: ODMSoundSlot) => audio.previewSlot(slot),
      restartGame: () => {
        setMenuOpen(false);
        resetPlayer();
      },
      applyTerrain: (next: ProceduralTerrainConfig) => {
        arenaGroup.visible = next.mode === 'arena';
        proceduralTerrain.applyConfig(next, playerPos);
        if (next.mode === 'procedural') {
          playerPos.y = proceduralTerrain.getHeightAt(playerPos.x, playerPos.z);
          releaseHook(leftHook);
          releaseHook(rightHook);
        } else {
          playerPos.y = 0;
        }
        velocity.set(0, 0, 0);
        setTerrainConfig({ ...next });
      },
      setRealCharacter: (charId: RealCharacterId) => {
        selectRealCharacter(charId);
      },
      playAnimation: (animId: RealAnimationId, restart = true) => {
        inspectAnimId = animId;
        setPreviewAnimState(animId);
        if (!activeChar) return;
        if (viewModeRef.current === 'inspect') {
          activeChar.playAnim(animId, 0.16, restart);
        } else if (viewModeRef.current === 'sim') {
          const meta = REAL_ANIMATION_META.find((m) => m.id === animId);
          if (meta && !meta.loop) {
            triggerCharacterOneShot(animId, 0.1);
          } else if (animId === 'salute') {
            saluteHeld = !saluteHeld;
            activeChar.playAnim(saluteHeld ? 'salute' : 'idle', 0.18, saluteHeld);
            lastSimAnim = saluteHeld ? 'salute' : 'idle';
          } else {
            saluteHeld = false;
            oneShotAnimTimer = 0;
            activeChar.playAnim(animId, 0.18, restart);
            lastSimAnim = animId;
          }
        }
      },
      setViewMode: (mode: ViewMode) => {
        viewModeRef.current = mode;
        setViewModeState(mode);
        isDragging = false;
        keys.clear();
        if (mode !== 'sim') {
          if (document.pointerLockElement === renderer.domElement) {
            document.exitPointerLock?.();
          }
          releaseHook(leftHook, true);
          releaseHook(rightHook, true);
          velocity.set(0, 0, 0);
          oneShotAnimTimer = 0;
          saluteHeld = false;
          playerContainer.visible = true;
          if (activeChar) {
            activeChar.bodyPivot.rotation.set(0, 0, 0);
            if (mode === 'inspect') {
              activeChar.playAnim(inspectAnimId, 0.16, false);
            } else {
              activeChar.playAnim('idle', 0.2, false);
            }
          }
          if (mode === 'inspect') {
            playerPos.set(0, getGroundY(0, 12), 12);
            playerContainer.position.copy(playerPos);
            playerContainer.quaternion.identity();
            inspectYaw = 0.55;
            inspectPitch = 0.14;
            inspectDist = 2.65;
          }
          if (mode === 'village' && proceduralTerrain.isEnabled()) {
            arenaGroup.visible = true;
            proceduralTerrain.applyConfig({ ...terrainConfig, mode: 'arena' }, playerPos);
            setTerrainConfig((prev) => ({ ...prev, mode: 'arena' }));
          }
        } else if (activeChar) {
          oneShotAnimTimer = 0;
          saluteHeld = false;
          lastSimAnim = 'idle';
          activeChar.playAnim('idle', 0.18, false);
        }
      },
      pauseAndUnlock: () => {
        isDragging = false;
        keys.clear();
        if (document.pointerLockElement === renderer.domElement) {
          document.exitPointerLock?.();
        }
      },
      resumeControl: (lockPointer = true) => {
        isDragging = false;
        keys.clear();
        lastTime = performance.now();
        audio.unlock();
        if (lockPointer && renderer.domElement.requestPointerLock) {
          try {
            const res = renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
            if (res && typeof res.catch === 'function') res.catch(() => {});
          } catch {
            // Safe fallback to click-drag look inside sandboxed iframes
          }
        }
      },
    };

    // Input handlers
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const code = e.code;

      if (!gameStartedRef.current) return;

      if (code === 'Escape') {
        e.preventDefault();
        const next = !menuOpenRef.current;
        setMenuOpen(next);
        if (next) {
          actionsRef.current?.pauseAndUnlock();
        } else {
          actionsRef.current?.resumeControl(false);
        }
        return;
      }

      if (menuOpenRef.current || viewModeRef.current !== 'sim') {
        if (viewModeRef.current !== 'sim' && code === 'KeyC') resetPlayer();
        return;
      }

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      if (!keys.has(code)) {
        keys.add(code);
        audio.unlock();
        if (code === 'KeyQ') fireHook(leftHook, 0);
        if (code === 'KeyE') fireHook(rightHook, 0);
        if (code === 'KeyR') {
          const offset = paramsRef.current.dualHookFanOffset;
          fireHook(leftHook, -offset);
          fireHook(rightHook, offset);
        }
        if (code === 'Space') jumpBufferTimer = paramsRef.current.jumpBufferTime || 0.05;
        if (code === 'KeyV') toggleView();
        if (code === 'KeyC') resetPlayer();
        if (code === 'KeyF') {
          const nextAtk = attackSequence[attackComboIndex % attackSequence.length];
          attackComboIndex = (attackComboIndex + 1) % attackSequence.length;
          triggerCharacterOneShot(nextAtk, 0.08);
          audio.playGasBurst();
        }
        if (code === 'KeyX') {
          triggerCharacterOneShot('reload', 0.14);
          gas = paramsRef.current.maxGas;
        }
        if (code === 'KeyG' && activeChar) {
          saluteHeld = !saluteHeld;
          oneShotAnimTimer = 0;
          activeChar.playAnim(saluteHeld ? 'salute' : 'idle', 0.2, saluteHeld);
          lastSimAnim = saluteHeld ? 'salute' : 'idle';
        }
        if (code === 'ShiftLeft' || code === 'ShiftRight') {
          const p = paramsRef.current;
          if ((!grounded || leftHook.attached || rightHook.attached) && p.boostImpulse > 0 && gas >= p.burstGasCost) {
            gas = Math.max(0, gas - p.burstGasCost);
            gasRechargeDelay = p.gasRechargeDelay;
            camera.getWorldDirection(_vRayDir);
            velocity.addScaledVector(_vRayDir, p.boostImpulse);
            trauma = Math.min(1, trauma + p.shakeTrauma * 0.55);
            audio.playGasBurst();
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      keys.delete(code);
      if (code === 'KeyQ') releaseHook(leftHook);
      if (code === 'KeyE') releaseHook(rightHook);
      if (code === 'KeyR') {
        releaseHook(leftHook);
        releaseHook(rightHook);
      }
    };

    const onPointerLockChange = () => {
      pointerLocked = document.pointerLockElement === renderer.domElement;
    };

    const onMouseDown = (e: MouseEvent) => {
      if (!gameStartedRef.current || menuOpenRef.current) return;
      audio.unlock();
      isDragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      if (viewModeRef.current === 'sim' && e.button === 0 && !pointerLocked && renderer.domElement.requestPointerLock) {
        try {
          const res = renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
          if (res && typeof res.catch === 'function') res.catch(() => {});
        } catch {
          // Fallback to drag-look seamlessly inside sandboxed iframes
        }
      }
    };

    const onMouseUp = () => {
      isDragging = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!gameStartedRef.current || menuOpenRef.current) return;
      const mode = viewModeRef.current;
      const sens = userSensRef.current * 0.0021;
      if (mode === 'inspect' && isDragging) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        inspectYaw -= dx * 0.0075;
        inspectPitch = THREE.MathUtils.clamp(inspectPitch + dy * 0.006, -0.35, 1.15);
        return;
      }
      if (mode === 'village' && isDragging) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        villageYaw -= dx * 0.0065;
        villagePitch = THREE.MathUtils.clamp(villagePitch + dy * 0.0055, 0.08, 1.25);
        return;
      }
      if (pointerLocked) {
        yaw -= e.movementX * sens;
        pitch = THREE.MathUtils.clamp(pitch - e.movementY * sens, -1.25, 1.32);
      } else if (isDragging) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        yaw -= dx * sens * 1.4;
        pitch = THREE.MathUtils.clamp(pitch - dy * sens * 1.4, -1.25, 1.32);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (viewModeRef.current === 'inspect') {
        inspectDist = THREE.MathUtils.clamp(inspectDist + e.deltaY * 0.0025, 1.05, 6.5);
        return;
      }
      if (viewModeRef.current === 'village') {
        villageDist = THREE.MathUtils.clamp(villageDist + e.deltaY * 0.06, 14, 135);
        return;
      }
      camDistance = THREE.MathUtils.clamp(camDistance + e.deltaY * 0.005, 0, 11.5);
      if (camDistance > paramsRef.current.firstPersonThreshold) {
        lastThirdDist = camDistance;
      }
    };

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    renderer.domElement.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', onResize);

    // Helper: update hook cable multi-segment catenary/whip geometry
    const updateHookCable = (hook: HookRuntime, originObj: THREE.Object3D, dt: number) => {
      if (!hook.attached) return;
      const p = paramsRef.current;

      if (hook.anchorTarget) {
        hook.anchorWorld.copy(hook.anchorTarget.mesh.position).add(hook.anchorLocal);
        hook.clampMesh.position.copy(hook.anchorWorld);
      }

      originObj.getWorldPosition(_vA);
      hook.extendProgress = Math.min(1, hook.extendProgress + dt / Math.max(0.01, p.extendTime));
      hook.whipTime += dt;

      _vB.lerpVectors(_vA, hook.anchorWorld, hook.extendProgress);
      _vC.copy(_vB).sub(_vA);
      const len = _vC.length();
      if (len < 0.01) return;
      _vC.divideScalar(len); // direction

      _vD.crossVectors(_vC, _vUp);
      if (_vD.lengthSq() < 0.001) _vD.set(1, 0, 0);
      _vD.normalize(); // side vector

      const segs = Math.max(2, Math.min(MAX_SEGMENTS, Math.round(p.cableSegments)));
      const settle = Math.exp(-hook.whipTime * 7.2) * (1 - hook.tension01 * 0.65);
      const sag = (1 - hook.tension01) * Math.min(0.85, len * 0.015) * hook.extendProgress;
      const sign = hook.side === 'left' ? -1 : 1;

      for (let i = 0; i < segs; i++) {
        const t = i / (segs - 1);
        const px = THREE.MathUtils.lerp(_vA.x, _vB.x, t);
        const py = THREE.MathUtils.lerp(_vA.y, _vB.y, t);
        const pz = THREE.MathUtils.lerp(_vA.z, _vB.z, t);
        const env = Math.sin(t * Math.PI);
        const whip =
          Math.sin(t * Math.PI * 2.2 - hook.whipTime * p.whipFrequency) *
          p.whipAmplitude *
          settle *
          env *
          sign;

        hook.positions[i * 3] = px + _vD.x * whip;
        hook.positions[i * 3 + 1] = py - sag * env;
        hook.positions[i * 3 + 2] = pz + _vD.z * whip;
      }

      const posAttr = hook.line.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.needsUpdate = true;
      hook.line.geometry.setDrawRange(0, segs);

      // Tint intensifies with cable tension
      const idleColor = hook.side === 'left' ? 0x6b7280 : 0x64748b;
      const activeColor = hook.side === 'left' ? 0xf59e0b : 0x38bdf8;
      _colorTmp.setHex(idleColor).lerp(_vColorActive.setHex(activeColor), Math.min(1, hook.tension01 + 0.35));
      (hook.line.material as THREE.LineBasicMaterial).color.copy(_colorTmp);
    };
    const _vColorActive = new THREE.Color();

    // Pre-warm shaders once on real GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Gentle ambient animation for real windmill fan even while on menu
      if (realVillage?.windmillFan) {
        realVillage.windmillFan.rotation.z += dt * 0.42;
      }

      // Freeze physics & ODM simulation while on start menu or ESC menu
      if (!gameStartedRef.current || menuOpenRef.current) {
        // Keep real character softly breathing in idle pose behind menus
        if (activeChar) {
          if (activeChar.getCurrentAnim() !== 'idle' && !menuOpenRef.current) {
            activeChar.playAnim('idle', 0.2, false);
          }
          activeChar.mixer.update(dt);
          activeChar.bodyPivot.updateMatrixWorld(true);
        }
        // Frame a heroic establishing view of the real character & walled village behind StartMenu
        const menuAngle = elapsed * 0.08 + 0.52;
        if (activeChar) {
          camera.position.set(
            playerPos.x + Math.sin(menuAngle) * 3.8,
            1.65,
            playerPos.z + Math.cos(menuAngle) * 3.8,
          );
          camera.lookAt(playerPos.x, 1.05, playerPos.z - 2.5);
        } else {
          camera.position.set(0, 14, 34);
          camera.lookAt(0, 8, -28);
        }
        renderer.render(scene, camera);
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
        return;
      }

      elapsed += dt;

      // Dedicated 360° Character Inspection mode (smooth orbit + scroll zoom + live Mixamo preview)
      if (viewModeRef.current === 'inspect') {
        playerContainer.visible = true;
        playerContainer.position.copy(playerPos);
        if (activeChar) {
          activeChar.mixer.update(dt);
          activeChar.bodyPivot.updateMatrixWorld(true);
        }
        const focusY = (activeChar?.height ?? 1.7) * 0.56;
        const cx = playerPos.x + Math.sin(inspectYaw) * Math.cos(inspectPitch) * inspectDist;
        const cy = Math.max(0.25, playerPos.y + focusY + Math.sin(inspectPitch) * inspectDist);
        const cz = playerPos.z + Math.cos(inspectYaw) * Math.cos(inspectPitch) * inspectDist;
        camera.fov = THREE.MathUtils.lerp(camera.fov, 44, 1 - Math.exp(-8 * dt));
        camera.updateProjectionMatrix();
        camera.position.set(cx, cy, cz);
        camera.lookAt(playerPos.x, playerPos.y + focusY, playerPos.z);
        windLinesMesh.visible = false;
        renderer.render(scene, camera);
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
        return;
      }

      // Dedicated Walled Village Exploration mode (elevated 360° orbit + scroll zoom)
      if (viewModeRef.current === 'village') {
        playerContainer.visible = true;
        if (activeChar) {
          activeChar.mixer.update(dt);
          activeChar.bodyPivot.updateMatrixWorld(true);
        }
        const tx = 0;
        const ty = 6.5;
        const tz = -12;
        const cx = tx + Math.sin(villageYaw) * Math.cos(villagePitch) * villageDist;
        const cy = Math.max(2.5, ty + Math.sin(villagePitch) * villageDist);
        const cz = tz + Math.cos(villageYaw) * Math.cos(villagePitch) * villageDist;
        camera.fov = THREE.MathUtils.lerp(camera.fov, 54, 1 - Math.exp(-8 * dt));
        camera.updateProjectionMatrix();
        camera.position.set(cx, cy, cz);
        camera.lookAt(tx, ty, tz);
        windLinesMesh.visible = false;
        renderer.render(scene, camera);
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
        return;
      }

      const p = paramsRef.current;

      // Demo swing auto-release after showcase arc
      if (demoActiveTimer > 0) {
        demoActiveTimer -= dt;
        if (demoActiveTimer <= 0) {
          releaseHook(leftHook);
          releaseHook(rightHook);
        }
      }

      // Compute camera basis vectors (horizontal)
      _vForward.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
      _vRight.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

      const moveForward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const moveSide = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const anyHook = leftHook.attached || rightHook.attached;

      // Ground movement / air control
      _vA.set(0, 0, 0);
      if (moveForward !== 0 || moveSide !== 0) {
        _vA.addScaledVector(_vForward, moveForward).addScaledVector(_vRight, moveSide).normalize();
      }

      const targetGroundSpeed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? p.runSpeed : p.walkSpeed;
      const hasMoveInput = moveForward !== 0 || moveSide !== 0;
      if (airDashCooldown > 0) airDashCooldown = Math.max(0, airDashCooldown - dt);
      if (grounded) {
        coyoteTimer = p.coyoteTime;
        airDashesRemaining = p.maxAirDashes;
        // Zero-slide landing: trim leftover flying/dash momentum the instant feet hit the ground.
        if (!wasGrounded && !anyHook) {
          if (peakFallSpeed > 3.2) {
            audio.playLanding(peakFallSpeed);
          }
          if (peakFallSpeed > 15.0 && oneShotAnimTimer <= 0) {
            triggerCharacterOneShot('hit', 0.08);
          }
          peakFallSpeed = 0;
          footstepTimer = 0.22;
          if (!hasMoveInput) {
            velocity.x = 0;
            velocity.z = 0;
          } else {
            const hSpd = Math.hypot(velocity.x, velocity.z);
            if (hSpd > targetGroundSpeed) {
              const clampScale = targetGroundSpeed / hSpd;
              velocity.x *= clampScale;
              velocity.z *= clampScale;
            }
          }
        }
        if (hasMoveInput) {
          const accelT = 1 - Math.exp(-Math.max(4, p.groundAcceleration) * dt);
          velocity.x = THREE.MathUtils.lerp(velocity.x, _vA.x * targetGroundSpeed, accelT);
          velocity.z = THREE.MathUtils.lerp(velocity.z, _vA.z * targetGroundSpeed, accelT);
        } else {
          // Smooth yet firm stop when releasing WASD (no stutter, no ice skating).
          const stopBrake = 1 - Math.exp(-Math.max(6, p.groundDeceleration) * dt);
          velocity.x = THREE.MathUtils.lerp(velocity.x, 0, stopBrake);
          velocity.z = THREE.MathUtils.lerp(velocity.z, 0, stopBrake);
          if (Math.hypot(velocity.x, velocity.z) < 0.08) {
            velocity.x = 0;
            velocity.z = 0;
          }
        }
        // Footstep cadence synced to ground planar speed
        const gSpeed = Math.hypot(velocity.x, velocity.z);
        if (gSpeed > 1.4) {
          const sprinting = gSpeed > p.walkSpeed * 1.12;
          const stepInterval = sprinting ? 0.31 : 0.45;
          footstepTimer -= dt;
          if (footstepTimer <= 0) {
            audio.playFootstep(sprinting);
            footstepTimer = stepInterval;
          }
        } else {
          footstepTimer = 0.1;
        }
      } else {
        coyoteTimer = Math.max(0, coyoteTimer - dt);
        if (velocity.y < 0) peakFallSpeed = Math.max(peakFallSpeed, -velocity.y);
        velocity.x += _vA.x * 16 * p.airControl * dt;
        velocity.z += _vA.z * 16 * p.airControl * dt;
        if (!anyHook && !isBoosting && !hasMoveInput) {
          const airDamp = Math.exp(-2.2 * dt);
          velocity.x *= airDamp;
          velocity.z *= airDamp;
        }
      }
      wasGrounded = grounded;

      // Continuous gas boost when airborne or hooked
      const shiftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight');
      isBoosting = (!grounded || anyHook) && shiftHeld && gas > 0.5 && p.continuousBoostForce > 0;
      if (isBoosting) {
        gas = Math.max(0, gas - p.gasBurnRate * dt);
        gasRechargeDelay = p.gasRechargeDelay;
        camera.getWorldDirection(_vRayDir);
        velocity.addScaledVector(_vRayDir, p.continuousBoostForce * dt);
        if (Math.random() < 0.7 && activeChar) {
          activeChar.leftNozzle.getWorldPosition(_vB);
          _vC.copy(_vRayDir).multiplyScalar(-8).add(new THREE.Vector3((Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5));
          spawnParticle(_vB, _vC, 0.24 + Math.random() * 0.14);
          activeChar.rightNozzle.getWorldPosition(_vB);
          spawnParticle(_vB, _vC, 0.24 + Math.random() * 0.14);
        }
      } else if (gasRechargeDelay > 0) {
        gasRechargeDelay -= dt;
      } else if (gas < p.maxGas) {
        gas = Math.min(p.maxGas, gas + p.gasRechargeRate * dt);
      }

      // Pendulum + Active Reel Hook Physics
      const playerCenterY = playerPos.y + 1.1;
      let hookAccelX = 0;
      let hookAccelY = 0;
      let hookAccelZ = 0;
      let hookCount = 0;

      const applySingleHook = (hook: HookRuntime) => {
        if (!hook.attached) return;
        if (hook.anchorTarget) {
          hook.anchorWorld.copy(hook.anchorTarget.mesh.position).add(hook.anchorLocal);
        }
        const ox = hook.anchorWorld.x - playerPos.x;
        const oy = hook.anchorWorld.y - playerCenterY;
        const oz = hook.anchorWorld.z - playerPos.z;
        const dist = Math.hypot(ox, oy, oz);
        if (dist < 0.35) return;

        const dx = ox / dist;
        const dy = oy / dist;
        const dz = oz / dist;

        hook.ropeLength = Math.max(1.8, hook.ropeLength - p.reelSpeed * dt);
        const stretch = Math.max(0, dist - hook.ropeLength);
        hook.tension01 = THREE.MathUtils.clamp(stretch / 3.5 + 0.35, 0, 1);

        const radialSpeed = velocity.x * dx + velocity.y * dy + velocity.z * dz;
        const distScale = THREE.MathUtils.clamp(dist / 12, 0.3, 1);
        const damping = THREE.MathUtils.clamp(
          radialSpeed * p.radialDamping,
          -p.pullAcceleration * 0.4,
          p.pullAcceleration * 0.45,
        );
        const pull = THREE.MathUtils.clamp(
          p.pullAcceleration * distScale + stretch * 14 - damping,
          0,
          p.pullAcceleration * 1.45,
        );

        hookAccelX += dx * pull;
        hookAccelY += dy * pull;
        hookAccelZ += dz * pull;
        hookCount++;

        // Auto-release if stretched way past maxRange
        if (dist > p.maxRange + 14) {
          releaseHook(hook);
        }
      };

      applySingleHook(leftHook);
      applySingleHook(rightHook);

      if (hookCount > 0) {
        hookAccelX /= hookCount;
        hookAccelY /= hookCount;
        hookAccelZ /= hookCount;

        // Tangential strafe boost
        if (moveSide !== 0) {
          hookAccelX += _vRight.x * moveSide * p.tangentialBoost;
          hookAccelZ += _vRight.z * moveSide * p.tangentialBoost;
        }

        velocity.x += hookAccelX * dt;
        velocity.y += hookAccelY * dt;
        velocity.z += hookAccelZ * dt;

        // Pendulum radial constraint
        const constrain = (hook: HookRuntime) => {
          if (!hook.attached) return;
          const ox = hook.anchorWorld.x - playerPos.x;
          const oy = hook.anchorWorld.y - playerCenterY;
          const oz = hook.anchorWorld.z - playerPos.z;
          const dist = Math.hypot(ox, oy, oz);
          if (dist < 0.25 || dist < hook.ropeLength) return;
          const dx = ox / dist;
          const dy = oy / dist;
          const dz = oz / dist;
          const rVel = velocity.x * dx + velocity.y * dy + velocity.z * dz;
          if (rVel < 0) {
            velocity.x -= dx * rVel * p.tensionStiffness;
            velocity.y -= dy * rVel * p.tensionStiffness;
            velocity.z -= dz * rVel * p.tensionStiffness;
          }
        };
        constrain(leftHook);
        constrain(rightHook);

        if (velocity.length() > p.maxHookSpeed) velocity.setLength(p.maxHookSpeed);
        lastAccelX = hookAccelX;
        lastAccelZ = hookAccelZ;
      } else {
        const drag = Math.exp(-p.airDrag * dt * (grounded ? 3.5 : 1));
        velocity.x *= drag;
        velocity.z *= drag;
        lastAccelX = THREE.MathUtils.lerp(lastAccelX, 0, 1 - Math.exp(-8 * dt));
        lastAccelZ = THREE.MathUtils.lerp(lastAccelZ, 0, 1 - Math.exp(-8 * dt));
      }

      // Automatic wall-run detection
      wallSide = 0;
      if (!grounded && p.wallRunSpeed > 0.1 && velocity.length() > 6.5) {
        _vA.set(playerPos.x, playerPos.y + 1.1, playerPos.z);
        raycaster.set(_vA, _vRight);
        raycaster.far = 1.25;
        const rHits = raycaster.intersectObjects(hookableMeshes, false);
        if (rHits.length > 0) {
          wallSide = 1;
          wallNormal.copy(rHits[0].face?.normal ?? _vRight.clone().negate()).normalize();
        } else {
          raycaster.set(_vA, _vRight.clone().negate());
          const lHits = raycaster.intersectObjects(hookableMeshes, false);
          if (lHits.length > 0) {
            wallSide = -1;
            wallNormal.copy(lHits[0].face?.normal ?? _vRight).normalize();
          }
        }
      }

      // Jump / Wall-kick / Air Dash with Coyote Time & Buffer
      if (jumpBufferTimer > 0) {
        jumpBufferTimer -= dt;
        if (coyoteTimer > 0) {
          velocity.y = Math.sqrt(p.jumpHeight * -2 * p.gravity);
          grounded = false;
          coyoteTimer = 0;
          jumpBufferTimer = 0;
          audio.playJump();
        } else if (wallSide !== 0) {
          velocity.y = Math.sqrt(p.jumpHeight * -2.2 * p.gravity);
          velocity.addScaledVector(wallNormal, 11);
          wallSide = 0;
          airDashesRemaining = p.maxAirDashes;
          jumpBufferTimer = 0;
          audio.playJump();
        } else if (!grounded && airDashesRemaining > 0 && airDashCooldown <= 0) {
          // Mid-air dash impulse along WASD direction (or camera forward if no movement key held)
          if (_vA.lengthSq() > 0.01) {
            _vB.copy(_vA).normalize();
          } else {
            camera.getWorldDirection(_vB);
            _vB.y = Math.max(0.08, _vB.y * 0.45);
            _vB.normalize();
          }
          const dashSpeed = 22;
          const horizX = _vB.x;
          const horizZ = _vB.z;
          const horizLen = Math.hypot(horizX, horizZ);
          const dirX = horizLen > 0.001 ? horizX / horizLen : 0;
          const dirZ = horizLen > 0.001 ? horizZ / horizLen : -1;

          const currentAlong = velocity.x * dirX + velocity.z * dirZ;
          if (currentAlong < dashSpeed) {
            const boost = dashSpeed - Math.max(0, currentAlong);
            velocity.x += dirX * boost;
            velocity.z += dirZ * boost;
          } else {
            velocity.x += dirX * 8;
            velocity.z += dirZ * 8;
          }
          velocity.y = Math.max(velocity.y, 4.4);
          const usedDashNumber = Math.max(1, p.maxAirDashes - airDashesRemaining + 1);
          airDashesRemaining -= 1;
          airDashCooldown = p.airDashCooldown;
          jumpBufferTimer = 0;
          trauma = Math.min(1, trauma + 0.2);
          audio.playAirDash(usedDashNumber);
        }
      }

      // Gravity
      const activeGrav = wallSide !== 0 ? p.wallRunGravity : hookCount > 0 ? p.gravity * 0.48 : p.gravity;
      velocity.y += activeGrav * dt;
      if (wallSide !== 0 && velocity.y < p.wallRunGravity) {
        velocity.y = p.wallRunGravity;
      }

      // Integrate position
      playerPos.addScaledVector(velocity, dt);

      // Stream infinite procedural chunks around the player when enabled
      if (proceduralTerrain.isEnabled()) {
        proceduralTerrain.update(playerPos);
      }

      // Ground collision (supports procedural terrain height seamlessly)
      const floorY = getGroundY(playerPos.x, playerPos.z);
      if (playerPos.y <= floorY) {
        playerPos.y = floorY;
        if (velocity.y < 0) velocity.y = 0;
        grounded = true;
      } else {
        grounded = false;
      }

      const resolveBoxCollisions = (boxList: ColliderBox[], pRadius: number, landingTolerance: number) => {
        for (const c of boxList) {
          const b = c.box;
          if (
            playerPos.x + pRadius > b.min.x &&
            playerPos.x - pRadius < b.max.x &&
            playerPos.z + pRadius > b.min.z &&
            playerPos.z - pRadius < b.max.z &&
            playerPos.y + 1.8 > b.min.y &&
            playerPos.y < b.max.y
          ) {
            // Top landing check
            if (playerPos.y >= b.max.y - landingTolerance && velocity.y <= 0) {
              playerPos.y = b.max.y;
              velocity.y = 0;
              grounded = true;
              airDashesRemaining = p.maxAirDashes;
              if (c.isMoving) playerPos.addScaledVector(c.velocity, dt);
            } else if (velocity.y > 0 && playerPos.y + 1.8 - velocity.y * dt <= b.min.y + 0.25) {
              // Ceiling / head bump check (prevents jumping upward through built roofs/floors)
              playerPos.y = b.min.y - 1.8;
              velocity.y = 0;
            } else {
              const dxMin = Math.abs(playerPos.x + pRadius - b.min.x);
              const dxMax = Math.abs(b.max.x - (playerPos.x - pRadius));
              const dzMin = Math.abs(playerPos.z + pRadius - b.min.z);
              const dzMax = Math.abs(b.max.z - (playerPos.z - pRadius));
              const minPen = Math.min(dxMin, dxMax, dzMin, dzMax);
              if (minPen === dxMin) { playerPos.x = b.min.x - pRadius; velocity.x = Math.min(0, velocity.x); }
              else if (minPen === dxMax) { playerPos.x = b.max.x + pRadius; velocity.x = Math.max(0, velocity.x); }
              else if (minPen === dzMin) { playerPos.z = b.min.z - pRadius; velocity.z = Math.min(0, velocity.z); }
              else { playerPos.z = b.max.z + pRadius; velocity.z = Math.max(0, velocity.z); }
            }
          }
        }
      };

      // Arena AABB collisions & perimeter guard only in Arena mode
      if (!proceduralTerrain.isEnabled()) {
        resolveBoxCollisions(colliders, 0.6, 0.85);

        // Soft arena perimeter wrap/guard
        const bound = 95;
        if (Math.abs(playerPos.x) > bound) { playerPos.x = Math.sign(playerPos.x) * bound; velocity.x *= -0.35; }
        if (Math.abs(playerPos.z) > bound) { playerPos.z = Math.sign(playerPos.z) * bound; velocity.z *= -0.35; }
      }

      // Update real character visual rig & dynamic aerodynamic lean
      const speed = velocity.length();
      const speedKmh = speed * 3.6;
      if (speedKmh > bestSpeedKmh) bestSpeedKmh = speedKmh;

      playerContainer.position.copy(playerPos);
      // Real characters face -Z in Three.js RH space
      if (Math.hypot(velocity.x, velocity.z) > 1.0) {
        const targetYaw = Math.atan2(-velocity.x, -velocity.z);
        _euler.set(0, targetYaw, 0);
        _qTarget.setFromEuler(_euler);
        playerContainer.quaternion.slerp(_qTarget, 1 - Math.exp(-10 * dt));
      } else {
        _euler.set(0, yaw, 0);
        _qTarget.setFromEuler(_euler);
        playerContainer.quaternion.slerp(_qTarget, 1 - Math.exp(-8 * dt));
      }

      if (activeChar) {
        const horizSpeed = Math.hypot(velocity.x, velocity.z);
        if (anyHook || isBoosting || horizSpeed > 0.6) {
          saluteHeld = false;
        }

        // Advance one-shot combat/reload/hit timer
        if (oneShotAnimTimer > 0) {
          oneShotAnimTimer = Math.max(0, oneShotAnimTimer - dt);
        } else if (saluteHeld) {
          if (lastSimAnim !== 'salute') {
            activeChar.playAnim('salute', 0.2, false);
            lastSimAnim = 'salute';
          }
        } else {
          let desiredAnim: RealAnimationId = 'idle';
          if (anyHook || isBoosting) {
            desiredAnim = 'fly';
          } else if (!grounded) {
            desiredAnim = velocity.y < -1.5 ? 'fall' : 'fly';
          } else if (horizSpeed > p.walkSpeed * 1.15) {
            desiredAnim = 'sprint';
          } else if (horizSpeed > 2.8) {
            desiredAnim = 'run';
          } else if (horizSpeed > 0.45) {
            desiredAnim = 'walk';
          }

          if (desiredAnim !== lastSimAnim) {
            const fade = desiredAnim === 'fly' || desiredAnim === 'fall' ? 0.16 : 0.18;
            activeChar.playAnim(desiredAnim, fade, false);
            lastSimAnim = desiredAnim;
          }
        }

        // Advance real Mixamo skeletal animation & refresh bone matrices for attached ODM hooks/nozzles
        activeChar.mixer.update(dt);

        // Subtle aerodynamic lean that complements the real Unity fly/sprint animations
        const forwardLean = grounded
          ? -Math.min(0.06, horizSpeed * 0.004)
          : anyHook || isBoosting
            ? -Math.min(0.16, speed * 0.004)
            : 0;
        activeChar.bodyPivot.rotation.x = THREE.MathUtils.lerp(
          activeChar.bodyPivot.rotation.x,
          forwardLean,
          1 - Math.exp(-8 * dt),
        );
        activeChar.bodyPivot.updateMatrixWorld(true);
      }

      // Dynamic Camera (Independent 1P/3P FOV + pivot-only 3P smoothing + ODM speed pullback + true FPS 1P)
      const isFP = camDistance <= p.firstPersonThreshold;
      playerContainer.visible = !isFP;

      const rawSpeedT = THREE.MathUtils.clamp((speed - 8) / 40, 0, 1);
      const shapedT = rawSpeedT * rawSpeedT * (3 - 2 * rawSpeedT);
      const tpTargetFov = userFovRef.current + p.maxFovBoost * shapedT + (isBoosting ? 3.5 : 0);
      const fpTargetFov = p.firstPersonBaseFov + p.firstPersonMaxFovBoost * shapedT + (isBoosting ? 3.5 : 0);
      const targetFov = isFP ? fpTargetFov : tpTargetFov;
      const fovRate = targetFov > currentFov ? 6.5 : 4.5;
      currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-fovRate * dt));
      if (Math.abs(camera.fov - currentFov) > 0.04) {
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }

      const targetPullback = p.odmSpeedExtraDistance * shapedT + (isBoosting ? 0.45 : 0);
      currentPullback = THREE.MathUtils.lerp(currentPullback, targetPullback, 1 - Math.exp(-5.5 * dt));

      const latDot = lastAccelX * _vRight.x + lastAccelZ * _vRight.z;
      const maxBankRad = THREE.MathUtils.degToRad(p.bankAngleDeg);
      const targetRoll =
        THREE.MathUtils.clamp(-latDot * 0.0018, -maxBankRad, maxBankRad) +
        wallSide * maxBankRad * 0.8;
      currentRoll = THREE.MathUtils.lerp(currentRoll, targetRoll, 1 - Math.exp(-9 * dt));

      trauma = Math.max(0, trauma - dt * 1.85);
      const sh = trauma * trauma;
      const shakeScale = isFP ? 0.018 : 0.028;
      const shakePitch = (Math.sin(elapsed * 43) * 0.6 + Math.cos(elapsed * 29) * 0.4) * shakeScale * sh;
      const shakeYaw = (Math.sin(elapsed * 37) * 0.6 + Math.cos(elapsed * 23) * 0.4) * shakeScale * sh;

      _euler.set(pitch + shakePitch, yaw + shakeYaw, currentRoll, 'YXZ');
      _qLook.setFromEuler(_euler);

      if (isFP) {
        // True FPS 1P eye position: crisp, zero lag, never clips into player mesh
        camera.position.set(playerPos.x, playerPos.y + 1.66, playerPos.z);
        camera.quaternion.copy(_qLook);
      } else {
        // Smooth ONLY the follow pivot, NEVER the boom endpoint -> zero rubber-band lag into the back!
        const hT = 1 - Math.exp(-Math.max(14, p.positionSmooth) * dt);
        const vT = 1 - Math.exp(-14 * dt);
        smoothedPivot.x = THREE.MathUtils.lerp(smoothedPivot.x, playerPos.x, hT);
        smoothedPivot.z = THREE.MathUtils.lerp(smoothedPivot.z, playerPos.z, hT);
        smoothedPivot.y = THREE.MathUtils.lerp(smoothedPivot.y, playerPos.y + 1.72, vT);

        _vCamPivot.copy(smoothedPivot).addScaledVector(_vRight, 0.55);
        _vRayDir.set(0, 0, 1).applyQuaternion(_qLook); // backwards vector
        let desiredDist = Math.max(camDistance, 1.5) + currentPullback;
        if (!proceduralTerrain.isEnabled()) {
          raycaster.set(_vCamPivot, _vRayDir);
          raycaster.far = desiredDist;
          const cHits = raycaster.intersectObjects(hookableMeshes, false);
          if (cHits.length > 0) {
            desiredDist = Math.max(0.85, cHits[0].distance - 0.35);
          }
        }
        const distK = desiredDist < currentSafeDist ? 28 : 9;
        currentSafeDist = THREE.MathUtils.lerp(currentSafeDist, desiredDist, 1 - Math.exp(-distK * dt));
        _vLookPos.copy(_vCamPivot).addScaledVector(_vRayDir, currentSafeDist);
        const minCamY = getGroundY(_vLookPos.x, _vLookPos.z) + 0.55;
        if (_vLookPos.y < minCamY) _vLookPos.y = minCamY;

        camera.position.copy(_vLookPos);
        camera.quaternion.copy(_qLook);
      }

      // Update anime-style wind/speed lines rushing smoothly around the character
      const windRange = Math.max(1, 42 - p.windMinSpeed);
      const targetWind = Math.min(1, THREE.MathUtils.clamp((speed - p.windMinSpeed) / windRange, 0, 1) + (isBoosting ? 0.25 : 0));
      currentWindAlpha = THREE.MathUtils.lerp(currentWindAlpha, targetWind, 1 - Math.exp(-7.5 * dt));
      if (currentWindAlpha > 0.02 && p.windIntensity > 0.01) {
        windLinesMesh.visible = true;
        windMat.opacity = Math.min(0.85, currentWindAlpha * 0.62 * p.windIntensity);

        if (speed > 0.5) {
          _vB.copy(velocity).divideScalar(speed);
        } else {
          camera.getWorldDirection(_vB);
        }
        _vC.crossVectors(_vB, _vUp);
        if (_vC.lengthSq() < 0.001) _vC.set(1, 0, 0);
        _vC.normalize();
        _vD.crossVectors(_vC, _vB).normalize();

        const centerX = playerPos.x;
        const centerY = playerPos.y + 1.4;
        const centerZ = playerPos.z;
        const streakSpeed = (18 + speed * 0.95);
        const lenScale = 0.7 + currentWindAlpha * 1.15;

        for (let i = 0; i < WIND_LINES; i++) {
          const st = windStreaks[i];
          st.offset -= streakSpeed * st.speedMul * dt;
          if (st.offset < -9) {
            st.offset = 9 + Math.random() * 4;
            st.angle = Math.random() * Math.PI * 2;
            st.radius = (isFP ? 2.4 : 2.1) + Math.random() * 4.4;
          }
          const rx = Math.cos(st.angle) * st.radius;
          const ry = Math.sin(st.angle) * st.radius;
          const hx = centerX + _vC.x * rx + _vD.x * ry + _vB.x * st.offset;
          const hy = centerY + _vC.y * rx + _vD.y * ry + _vB.y * st.offset;
          const hz = centerZ + _vC.z * rx + _vD.z * ry + _vB.z * st.offset;
          const l = st.len * lenScale;
          const bi = i * 6;
          windPos[bi] = hx;
          windPos[bi + 1] = hy;
          windPos[bi + 2] = hz;
          windPos[bi + 3] = hx - _vB.x * l;
          windPos[bi + 4] = hy - _vB.y * l;
          windPos[bi + 5] = hz - _vB.z * l;

          const cR = st.isAccent ? 0.62 : 0.96;
          const cG = st.isAccent ? 0.87 : 0.98;
          const cB = 1.0;
          windCol[bi] = cR; windCol[bi + 1] = cG; windCol[bi + 2] = cB;
          windCol[bi + 3] = cR * 0.25; windCol[bi + 4] = cG * 0.25; windCol[bi + 5] = cB * 0.25;
        }
        (windGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
        (windGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
      } else {
        windLinesMesh.visible = false;
      }

      // Update cables from real ODM hip holder muzzles
      updateHookCable(leftHook, activeChar?.leftHookOrigin ?? fallbackOrigin, dt);
      updateHookCable(rightHook, activeChar?.rightHookOrigin ?? fallbackOrigin, dt);

      // Update particles
      const pAttr = pGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        if (particleLife[i] > 0) {
          particleLife[i] -= dt;
          if (particleLife[i] <= 0) {
            particlePositions[i * 3 + 1] = -999;
          } else {
            particlePositions[i * 3] += particleVel[i].x * dt;
            particlePositions[i * 3 + 1] += particleVel[i].y * dt;
            particlePositions[i * 3 + 2] += particleVel[i].z * dt;
            particleVel[i].multiplyScalar(0.95);
          }
        }
      }
      pAttr.needsUpdate = true;

      // Update center reticle raycast preview
      const activeTargets = getActiveHookables();
      camera.getWorldDirection(_vRayDir);
      raycaster.set(camera.position, _vRayDir);
      raycaster.far = p.maxRange;
      const previewHits = raycaster.intersectObjects(activeTargets, false);
      const targetValid = previewHits.length > 0;
      const targetDist = targetValid ? previewHits[0].distance : 0;
      const targetLabel = targetValid
        ? (colliders.find((c) => c.mesh === previewHits[0].object)?.name ?? 'Estrutura')
        : '';

      // Update audio wind bed
      audio.updateWind(speed, isBoosting);

      // Render frame
      renderer.render(scene, camera);

      // Throttled HUD React state push (~18Hz) to keep React zero-overhead
      if (now - lastHudPush > 55) {
        lastHudPush = now;
        let stateLabel: SimTelemetry['stateLabel'] = 'Solo';
        if (isBoosting) stateLabel = 'Boost';
        else if (hookCount > 0) stateLabel = 'Pêndulo';
        else if (wallSide !== 0) stateLabel = 'Parede';
        else if (!grounded) stateLabel = 'Ar';

        setTelemetry({
          speedMs: speed,
          speedKmh,
          altitude: Math.max(0, playerPos.y),
          gas,
          maxGas: p.maxGas,
          leftAttached: leftHook.attached,
          rightAttached: rightHook.attached,
          leftDistance: leftHook.attached ? leftHook.anchorWorld.distanceTo(playerPos) : 0,
          rightDistance: rightHook.attached ? rightHook.anchorWorld.distanceTo(playerPos) : 0,
          targetValid,
          targetDistance: targetDist,
          targetLabel,
          stateLabel,
          isFirstPerson: isFP,
          pointerLocked,
          fov: currentFov,
          bestSpeedKmh,
          hooksFired,
          wallSide,
          health,
          maxHealth,
        });
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    const onDockKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !(e.target instanceof HTMLInputElement)) {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onDockKey);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('keydown', onDockKey);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      audio.dispose();
      proceduralTerrain.dispose();
      for (const inst of Object.values(realChars)) {
        inst?.dispose();
      }
      if (realBundle) disposeRealAssetsBundle(realBundle);
      ground.geometry.dispose();
      groundMat.dispose();
      textures.dispose();
      pGeo.dispose();
      pMat.dispose();
      windGeo.dispose();
      windMat.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleToggleAudio = () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    actionsRef.current?.setAudio(next);
  };

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b0e14] p-8 text-center">
        <div className="max-w-md border border-[#1e2636] bg-[#111620] p-6 rounded-xl">
          <h2 className="font-display text-xl font-semibold text-white mb-2">
            WebGL indisponível neste dispositivo
          </h2>
          <p className="text-sm text-slate-400">
            O simulador 3D requer aceleração WebGL. Você ainda pode explorar, comparar,
            ajustar parâmetros e baixar o pacote Unity 6 completo nas outras abas.
          </p>
        </div>
      </div>
    );
  }

  const gasPct = Math.max(0, Math.min(100, (telemetry.gas / Math.max(1, telemetry.maxGas)) * 100));
  const hpPct = Math.max(0, Math.min(100, (telemetry.health / Math.max(1, telemetry.maxHealth)) * 100));
  const speedExpand = 1 + Math.min(0.32, telemetry.speedMs / 55 * 0.32);
  const hpBarColor = hpPct < 30 ? '#ef4444' : hpPct < 60 ? '#f59e0b' : '#10b981';

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0b0e14]">
      {/* Isolated WebGL Canvas Mount */}
      <div ref={mountRef} className="h-full w-full cursor-crosshair" />

      {/* Top-Left Enlarged High-Visibility Health & Gas Panel (hidden in inspect/village orbit modes) */}
      {viewMode === 'sim' && gameStarted && (
      <div className="pointer-events-none absolute top-5 left-5 z-10 flex flex-col gap-2">
        <div className="border border-white/15 bg-[#0b0e14]/84 px-5 py-4 rounded-xl min-w-[290px] shadow-xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Heart className="h-6 w-6" style={{ color: hpBarColor }} fill={hpBarColor} />
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300">
                Vida
              </span>
            </div>
            <div className="flex items-baseline gap-1 font-display tabular-nums">
              <span className="text-4xl font-bold leading-none text-white">
                {Math.ceil(telemetry.health)}
              </span>
              <span className="font-mono text-base text-slate-400">
                / {telemetry.maxHealth}
              </span>
            </div>
          </div>

          <div className="mt-3 h-6 w-full overflow-hidden rounded-lg bg-slate-800/95 border border-white/10">
            <div
              className="h-full transition-[width] duration-100"
              style={{
                width: `${hpPct}%`,
                backgroundColor: hpBarColor,
              }}
            />
          </div>

          <div className="mt-3.5 h-3 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${gasPct}%`,
                backgroundColor: gasPct < 20 ? '#ef4444' : '#38bdf8',
              }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-xs font-mono text-slate-300 tabular-nums">
            <span>Gás {Math.round(gasPct)}%</span>
            <span>
              {telemetry.stateLabel}
              <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
              {telemetry.altitude.toFixed(1)}m
            </span>
          </div>
        </div>
      </div>
      )}

      {/* Compact Real Asset Badge in Inspect / Village modes */}
      {viewMode !== 'sim' && gameStarted && (
        <div className="pointer-events-none absolute top-5 left-5 z-10 rounded-xl border border-white/15 bg-[#0b0e14]/88 px-4 py-2.5 shadow-xl">
          <div className="font-mono text-[10px] uppercase tracking-wider text-amber-400">
            {viewMode === 'inspect' ? 'Inspeção 360° · Assets Reais' : 'Exploração da Vila · Assets Reais'}
          </div>
          <div className="mt-0.5 text-sm font-semibold text-white">
            {viewMode === 'inspect'
              ? `${REAL_CHARACTER_META.find((m) => m.id === realCharacter)?.label ?? 'Eren'} (${assetSummary.parts} peças · ${assetSummary.odmParts} ODM)`
              : `Shiganshina (${assetSummary.buildings} estruturas + muralhas)`}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-400">
            Arraste para girar · Scroll para aproximar/afastar
          </div>
        </div>
      )}

      {/* Top-Right Minimal ODM Speed & Settings Button */}
      <div className="absolute top-5 right-5 z-10 flex flex-col items-end gap-2">
        <div className="border border-white/15 bg-[#0b0e14]/84 px-4 py-3 rounded-xl text-right min-w-[180px] shadow-xl">
          {viewMode === 'sim' && (
            <>
              <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Velocidade
              </div>
              <div className="mt-0.5 font-display text-3xl font-bold text-white tabular-nums leading-none">
                {Math.round(telemetry.speedKmh)} <span className="text-sm font-mono text-slate-400">km/h</span>
              </div>
            </>
          )}
          <div className={`${viewMode === 'sim' ? 'mt-2.5' : ''} flex items-center justify-end gap-2`}>
            <span className="font-mono text-[11px] text-slate-400">
              {terrainConfig.mode === 'procedural' ? `Seed ${terrainConfig.seed}` : 'Vila Real'}
            </span>
            <button
              type="button"
              onClick={() => {
                if (gameStarted) {
                  setMenuOpen((prev) => {
                    const next = !prev;
                    if (next) actionsRef.current?.pauseAndUnlock();
                    else actionsRef.current?.resumeControl(viewModeRef.current === 'sim');
                    return next;
                  });
                }
              }}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#1a2232] hover:bg-[#243046] px-2.5 py-1 font-mono text-xs font-semibold text-slate-200 cursor-pointer transition-colors"
              title="Menu e Terreno Procedural (ESC)"
            >
              <Settings className="h-3.5 w-3.5 text-sky-400" />
              ESC
            </button>
          </div>
        </div>
      </div>

      {/* Start Menu Overlay */}
      {!gameStarted && (
        <StartMenuOverlay
          loadingAssets={loadingAssets}
          loadProgress={loadProgress}
          loadLabel={loadLabel}
          loadError={loadError}
          onPlay={() => {
            actionsRef.current?.setViewMode('sim');
            setGameStarted(true);
            setMenuOpen(false);
            actionsRef.current?.resumeControl(true);
          }}
          onInspectCharacters={() => {
            actionsRef.current?.setViewMode('inspect');
            setGameStarted(true);
            setMenuOpen(false);
          }}
          onExploreVillage={() => {
            actionsRef.current?.setViewMode('village');
            setGameStarted(true);
            setMenuOpen(false);
          }}
          onPlayProcedural={() => {
            actionsRef.current?.applyTerrain({
              ...terrainConfig,
              mode: 'procedural',
            });
            actionsRef.current?.setViewMode('sim');
            setGameStarted(true);
            setMenuOpen(false);
            actionsRef.current?.resumeControl(true);
          }}
        />
      )}

      {/* ESC Pause & Infinite Procedural Terrain Settings Menu */}
      {gameStarted && menuOpen && (
        <PauseMenuModal
          terrainConfig={terrainConfig}
          realCharacter={realCharacter}
          sensitivity={userSensitivity}
          baseFov={userBaseFov}
          audioEnabled={audioEnabled}
          onApplyTerrain={(next) => actionsRef.current?.applyTerrain(next)}
          onChangeRealCharacter={(charId) => actionsRef.current?.setRealCharacter(charId)}
          onChangeSensitivity={(v) => setUserSensitivity(v)}
          onChangeBaseFov={(v) => setUserBaseFov(v)}
          onToggleAudio={handleToggleAudio}
          customSoundNames={customSoundNames}
          onUploadCustomSound={(slot, file) => actionsRef.current?.loadCustomSound(slot, file)}
          onClearCustomSound={(slot) => actionsRef.current?.clearCustomSound(slot)}
          onPreviewSound={(slot) => actionsRef.current?.previewSound(slot)}
          onRestartGame={() => {
            actionsRef.current?.restartGame();
            actionsRef.current?.resumeControl(viewModeRef.current === 'sim');
          }}
          onResume={() => {
            setMenuOpen(false);
            actionsRef.current?.resumeControl(viewModeRef.current === 'sim');
          }}
        />
      )}

      {/* Dynamic Center Tactical Crosshair (only in simulator mode) */}
      {viewMode === 'sim' && gameStarted && (
      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
        <div
          className="relative flex items-center justify-center transition-transform duration-75"
          style={{
            width: 58,
            height: 58,
            transform: `scale(${speedExpand.toFixed(3)})`,
          }}
        >
          {/* Left hook indicator bracket (Q) */}
          <span
            className="absolute left-0 h-5 w-1 rounded-sm transition-colors duration-100"
            style={{
              backgroundColor: telemetry.leftAttached
                ? '#f59e0b'
                : telemetry.targetValid
                  ? 'rgba(16, 185, 129, 0.85)'
                  : 'rgba(255,255,255,0.45)',
            }}
          />
          {/* Right hook indicator bracket (E) */}
          <span
            className="absolute right-0 h-5 w-1 rounded-sm transition-colors duration-100"
            style={{
              backgroundColor: telemetry.rightAttached
                ? '#38bdf8'
                : telemetry.targetValid
                  ? 'rgba(16, 185, 129, 0.85)'
                  : 'rgba(255,255,255,0.45)',
            }}
          />
          {/* Center reticle dot */}
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: telemetry.targetValid ? '#10b981' : 'rgba(255,255,255,0.8)',
            }}
          />
          {/* Distance readout */}
          <span className="absolute -bottom-6 whitespace-nowrap font-mono text-[11px] font-medium tabular-nums text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
            {telemetry.targetValid ? `${telemetry.targetDistance.toFixed(1)}m · ${telemetry.targetLabel}` : 'Sem alvo'}
          </span>
        </div>
      </div>
      )}

      {/* Collapsible Controls Dock */}
      <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2 max-w-[min(1040px,96vw)]">
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="mb-1 flex items-center gap-1.5 rounded-t-md border border-b-0 border-white/12 bg-[#0b0e14]/90 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            {dockOpen ? 'Ocultar Controles' : 'Mostrar Controles'}
          </button>

          {dockOpen && (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#0b0e14]/90 px-3.5 py-2 shadow-2xl">
              {/* View mode switcher */}
              <div className="flex items-center gap-1 rounded-lg bg-[#141a26] p-1">
                {(
                  [
                    { id: 'sim', label: 'Simulador', icon: Wind },
                    { id: 'inspect', label: 'Inspecionar', icon: Users },
                    { id: 'village', label: 'Explorar Vila', icon: Compass },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = viewMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => actionsRef.current?.setViewMode(m.id)}
                      className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-400 text-[#0b0e14]'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <div className="hidden sm:block h-5 w-px bg-white/10" />

              {/* Real character switcher */}
              <div className="flex items-center gap-1 rounded-lg bg-[#141a26] p-1">
                {REAL_CHARACTER_META.map((ch) => {
                  const active = realCharacter === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => actionsRef.current?.setRealCharacter(ch.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#f59e0b] text-[#0b0e14]'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {ch.label}
                    </button>
                  );
                })}
              </div>

              <div className="hidden sm:block h-5 w-px bg-white/10" />

              {/* Preset switcher (only shown in simulator mode to keep bar compact) */}
              {viewMode === 'sim' && (
                <div className="flex items-center gap-1 rounded-lg bg-[#141a26] p-1">
                  {ODM_PRESETS.map((preset) => {
                    const active = preset.id === activePresetId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectPreset(preset.id)}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-white/90 text-[#0b0e14]'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Action buttons */}
              <button
                type="button"
                onClick={() => actionsRef.current?.triggerDemoSwing()}
                className="flex items-center gap-1.5 rounded-lg bg-[#1a2232] hover:bg-[#232d42] border border-white/10 px-2.5 py-1.5 text-xs font-medium text-amber-300 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Wind className="h-3.5 w-3.5" />
                Testar Balanço
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextMode = terrainConfig.mode === 'arena' ? 'procedural' : 'arena';
                  actionsRef.current?.applyTerrain({
                    ...terrainConfig,
                    mode: nextMode,
                  });
                  if (nextMode === 'procedural') actionsRef.current?.setViewMode('sim');
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  terrainConfig.mode === 'procedural'
                    ? 'border-emerald-400/50 bg-[#12261c] text-emerald-300'
                    : 'border-white/10 bg-[#1a2232] hover:bg-[#232d42] text-emerald-300'
                }`}
              >
                <Mountain className="h-3.5 w-3.5" />
                {terrainConfig.mode === 'procedural' ? 'Vila Real' : 'Infinito'}
              </button>

              {viewMode === 'sim' && (
                <button
                  type="button"
                  onClick={() => actionsRef.current?.toggleView()}
                  className="flex items-center gap-1.5 rounded-lg bg-[#1a2232] hover:bg-[#232d42] border border-white/10 px-2.5 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {telemetry.isFirstPerson ? '3P' : '1P'}
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleAudio}
                className="flex items-center gap-1.5 rounded-lg bg-[#1a2232] hover:bg-[#232d42] border border-white/10 px-2 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                title="Alternar Áudio Procedural"
              >
                {audioEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 text-slate-500" />}
              </button>

              <button
                type="button"
                onClick={() => actionsRef.current?.reset()}
                className="flex items-center gap-1.5 rounded-lg bg-[#1a2232] hover:bg-[#232d42] border border-white/10 px-2 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                title="Resetar posição (C)"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              {/* Real Mixamo animation selector (inspect mode) */}
              {viewMode === 'inspect' && (
                <div className="w-full flex flex-wrap items-center justify-center gap-1 rounded-lg bg-[#141a26] p-1">
                  {REAL_ANIMATION_META.map((anim) => {
                    const active = previewAnim === anim.id;
                    return (
                      <button
                        key={anim.id}
                        type="button"
                        onClick={() => actionsRef.current?.playAnimation(anim.id, true)}
                        title={anim.label}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-400 text-[#0b0e14] font-semibold'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        {anim.shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Clean inline key legend */}
              <div className="w-full text-center font-mono text-[11px] text-slate-300 pt-0.5">
                {viewMode === 'sim'
                  ? 'WASD mover · Espaço pulo/dash · Q/E gancho · R duplo · Shift gás · F ataque · G saudar · X recarregar · V 1P/3P · C reset · H painel'
                  : 'Arrastar mouse para girar 360° · Scroll para zoom · Selecione personagem e animação acima · H painel'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
