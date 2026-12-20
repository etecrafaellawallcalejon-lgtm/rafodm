export type WorldMode = 'arena' | 'procedural';

export interface ProceduralTerrainConfig {
  mode: WorldMode;
  seed: number;
  chunkSize: number;
  chunkSegments: number;
  viewDistance: number;
  noiseScale: number;
  heightAmplitude: number;
  treeDensity: number;
  houseDensity: number;
  rockDensity: number;
}

export const DEFAULT_TERRAIN_CONFIG: ProceduralTerrainConfig = {
  mode: 'arena',
  seed: 4219,
  chunkSize: 48,
  chunkSegments: 16,
  viewDistance: 2,
  noiseScale: 0.018,
  heightAmplitude: 14,
  treeDensity: 0.55,
  houseDensity: 0.16,
  rockDensity: 0.28,
};
