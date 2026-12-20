export interface ODMParams {
  // Hook & Pendulum
  maxRange: number;
  pullAcceleration: number;
  reelSpeed: number;
  maxHookSpeed: number;
  ropeSlack: number;
  tensionStiffness: number;
  radialDamping: number;
  tangentialBoost: number;
  dualHookFanOffset: number;
  attachDashImpulse: number;
  switchDashImpulse: number;
  releaseMomentum: number;
  airDrag: number;
  allowHookWhileGrounded: boolean;

  // Gas System
  maxGas: number;
  boostImpulse: number;
  continuousBoostForce: number;
  burstGasCost: number;
  gasBurnRate: number;
  gasRechargeRate: number;
  gasRechargeDelay: number;

  // Camera & Feel
  baseFov: number;
  maxFovBoost: number;
  firstPersonBaseFov: number;
  firstPersonMaxFovBoost: number;
  thirdPersonDistance: number;
  odmSpeedExtraDistance: number;
  bankAngleDeg: number;
  shakeTrauma: number;
  positionSmooth: number;
  rotationSmooth: number;
  firstPersonThreshold: number;
  sensitivity: number;

  // Wind & Speed Lines VFX
  windMinSpeed: number;
  windIntensity: number;

  // Cable Visuals
  cableSegments: number;
  cableWidth: number;
  whipAmplitude: number;
  whipFrequency: number;
  extendTime: number;

  // Movement & Wall-Run
  walkSpeed: number;
  runSpeed: number;
  crouchSpeed: number;
  groundAcceleration: number;
  groundDeceleration: number;
  airControl: number;
  jumpHeight: number;
  maxAirDashes: number;
  airDashCooldown: number;
  gravity: number;
  coyoteTime: number;
  jumpBufferTime: number;
  wallRunSpeed: number;
  wallRunGravity: number;
}

export interface ODMPreset {
  id: string;
  label: string;
  subtitle: string;
  params: ODMParams;
}

export const DEFAULT_ODM_PARAMS: ODMParams = {
  maxRange: 95,
  pullAcceleration: 56,
  reelSpeed: 28,
  maxHookSpeed: 46,
  ropeSlack: 0.25,
  tensionStiffness: 0.92,
  radialDamping: 2.0,
  tangentialBoost: 18,
  dualHookFanOffset: 0.65,
  attachDashImpulse: 10,
  switchDashImpulse: 6.5,
  releaseMomentum: 0.985,
  airDrag: 0.14,
  allowHookWhileGrounded: true,

  maxGas: 100,
  boostImpulse: 15,
  continuousBoostForce: 36,
  burstGasCost: 14,
  gasBurnRate: 24,
  gasRechargeRate: 16,
  gasRechargeDelay: 0.85,

  baseFov: 68,
  maxFovBoost: 20,
  firstPersonBaseFov: 78,
  firstPersonMaxFovBoost: 20,
  thirdPersonDistance: 5.4,
  odmSpeedExtraDistance: 2.2,
  bankAngleDeg: 6.5,
  shakeTrauma: 0.35,
  positionSmooth: 18,
  rotationSmooth: 28,
  firstPersonThreshold: 0.5,
  sensitivity: 2.2,

  windMinSpeed: 9,
  windIntensity: 0.78,

  cableSegments: 18,
  cableWidth: 0.03,
  whipAmplitude: 0.55,
  whipFrequency: 16,
  extendTime: 0.09,

  walkSpeed: 6.5,
  runSpeed: 10.5,
  crouchSpeed: 3.2,
  groundAcceleration: 18,
  groundDeceleration: 22,
  airControl: 0.62,
  jumpHeight: 1.9,
  maxAirDashes: 4,
  airDashCooldown: 0.22,
  gravity: -24,
  coyoteTime: 0.14,
  jumpBufferTime: 0.12,
  wallRunSpeed: 14,
  wallRunGravity: -3.2,
};

export const ODM_PRESETS: ODMPreset[] = [
  {
    id: 'balanced',
    label: 'Equilibrado',
    subtitle: 'Controle preciso com impulso forte e pêndulo fluido',
    params: { ...DEFAULT_ODM_PARAMS },
  },
  {
    id: 'scout',
    label: 'Scout Rápido',
    subtitle: 'Alta velocidade, gás agressivo e FOV dinâmico amplo',
    params: {
      ...DEFAULT_ODM_PARAMS,
      maxRange: 118,
      pullAcceleration: 72,
      reelSpeed: 38,
      maxHookSpeed: 62,
      tangentialBoost: 26,
      attachDashImpulse: 14,
      switchDashImpulse: 9,
      releaseMomentum: 0.992,
      airDrag: 0.09,
      boostImpulse: 21,
      continuousBoostForce: 50,
      gasRechargeRate: 22,
      maxFovBoost: 30,
      bankAngleDeg: 10.5,
      wallRunSpeed: 18,
    },
  },
  {
    id: 'precision',
    label: 'Precisão Técnica',
    subtitle: 'Amortecimento alto para manobras apertadas entre torres',
    params: {
      ...DEFAULT_ODM_PARAMS,
      maxRange: 80,
      pullAcceleration: 44,
      reelSpeed: 22,
      maxHookSpeed: 35,
      radialDamping: 3.4,
      tangentialBoost: 13,
      attachDashImpulse: 7,
      switchDashImpulse: 4.5,
      airDrag: 0.24,
      boostImpulse: 11,
      bankAngleDeg: 4.5,
      shakeTrauma: 0.25,
      whipAmplitude: 0.3,
    },
  },
  {
    id: 'original',
    label: 'Referência Original',
    subtitle: 'Comportamento próximo ao protótipo enviado para comparação',
    params: {
      ...DEFAULT_ODM_PARAMS,
      maxRange: 80,
      pullAcceleration: 48,
      reelSpeed: 16,
      maxHookSpeed: 34,
      ropeSlack: 0.35,
      tensionStiffness: 0.35,
      radialDamping: 2.2,
      tangentialBoost: 0,
      dualHookFanOffset: 0,
      attachDashImpulse: 8,
      switchDashImpulse: 5,
      releaseMomentum: 0.96,
      airDrag: 0.35,
      boostImpulse: 0,
      continuousBoostForce: 0,
      maxFovBoost: 0,
      bankAngleDeg: 0,
      shakeTrauma: 0,
      cableSegments: 2,
      whipAmplitude: 0,
      extendTime: 0,
      walkSpeed: 5,
      runSpeed: 8,
      crouchSpeed: 2.5,
      airControl: 0.45,
      jumpHeight: 1.5,
      gravity: -25,
      coyoteTime: 0,
      jumpBufferTime: 0,
      wallRunSpeed: 0,
      wallRunGravity: -25,
    },
  },
];

export type UnityFileStatus = 'upgraded' | 'new';

export type UnityFileCategory =
  | 'Core'
  | 'Systems'
  | 'Terrain'
  | 'UI'
  | 'Editor'
  | 'Docs';

export interface UnityFileSpec {
  id: string;
  fileName: string;
  path: string;
  category: UnityFileCategory;
  status: UnityFileStatus;
  summary: string;
  highlights: string[];
  originalKey?: string;
  generate: (params: ODMParams) => string;
}

export interface SimTelemetry {
  speedMs: number;
  speedKmh: number;
  altitude: number;
  gas: number;
  maxGas: number;
  leftAttached: boolean;
  rightAttached: boolean;
  leftDistance: number;
  rightDistance: number;
  targetValid: boolean;
  targetDistance: number;
  targetLabel: string;
  stateLabel: 'Solo' | 'Ar' | 'Pêndulo' | 'Boost' | 'Parede';
  isFirstPerson: boolean;
  pointerLocked: boolean;
  fov: number;
  bestSpeedKmh: number;
  hooksFired: number;
  wallSide: -1 | 0 | 1;
  // Simple Player Health (HP)
  health: number;
  maxHealth: number;
}

export type AppTab = 'simulator' | 'code' | 'parameters' | 'improvements';
