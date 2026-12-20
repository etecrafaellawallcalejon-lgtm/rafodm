import type { UnityFileSpec } from '../types/odm';

export const UNITY_TERRAIN_SCRIPTS: UnityFileSpec[] = [
  {
    id: 'NoiseGenerator',
    fileName: 'NoiseGenerator.cs',
    path: 'Assets/ODMStarter/ProceduralTerrain/Scripts/NoiseGenerator.cs',
    category: 'Terrain',
    status: 'new',
    summary:
      'Gerador determinístico de ruído Perlin/fBm e Ridged Noise com seed e múltiplas oitavas para terrenos infinitos consistentes.',
    highlights: [
      'A mesma seed gera exatamente o mesmo relevo, casas, árvores e pedras',
      'Suporte a Ridged Noise para montanhas e falésias dramáticas',
      'Hash 2D rápido para spawn determinístico de prefabs por chunk',
    ],
    generate: () => `using UnityEngine;

namespace ODMStarter.ProceduralTerrain
{
    public static class NoiseGenerator
    {
        public static float SampleFbm(float worldX, float worldZ, int seed, float scale, int octaves, float persistence, float lacunarity)
        {
            if (scale <= 0.0001f) scale = 0.0001f;

            float amplitude = 1f;
            float frequency = 1f;
            float value = 0f;
            float maxAmp = 0f;

            float seedOffsetX = (seed * 73.137f) % 10000f;
            float seedOffsetZ = (seed * 191.573f) % 10000f;

            int oct = Mathf.Max(1, octaves);
            for (int i = 0; i < oct; i++)
            {
                float sx = (worldX * scale * frequency) + seedOffsetX + i * 31.7f;
                float sz = (worldZ * scale * frequency) + seedOffsetZ + i * 57.3f;
                value += Mathf.PerlinNoise(sx, sz) * amplitude;
                maxAmp += amplitude;
                amplitude *= persistence;
                frequency *= lacunarity;
            }

            return maxAmp > 0f ? value / maxAmp : 0f;
        }

        public static float SampleRidgedFbm(float worldX, float worldZ, int seed, float scale, int octaves, float persistence, float lacunarity)
        {
            if (scale <= 0.0001f) scale = 0.0001f;

            float amplitude = 1f;
            float frequency = 1f;
            float value = 0f;
            float maxAmp = 0f;

            float seedOffsetX = (seed * 97.413f) % 10000f;
            float seedOffsetZ = (seed * 139.271f) % 10000f;

            int oct = Mathf.Max(1, octaves);
            for (int i = 0; i < oct; i++)
            {
                float sx = (worldX * scale * frequency) + seedOffsetX + i * 41.3f;
                float sz = (worldZ * scale * frequency) + seedOffsetZ + i * 67.9f;
                float n = Mathf.PerlinNoise(sx, sz);
                float ridge = 1f - Mathf.Abs(n * 2f - 1f);
                ridge *= ridge;
                value += ridge * amplitude;
                maxAmp += amplitude;
                amplitude *= persistence;
                frequency *= lacunarity;
            }

            return maxAmp > 0f ? value / maxAmp : 0f;
        }

        public static float Hash01(int x, int z, int seed)
        {
            unchecked
            {
                int n = x * 374761393 + z * 668265263 + seed * 1442695041;
                n = (n ^ (n >> 13)) * 1274126177;
                n = n ^ (n >> 16);
                return (n & 0x7fffffff) / (float)0x7fffffff;
            }
        }
    }
}
`,
  },

  {
    id: 'ProceduralTerrainConfig',
    fileName: 'ProceduralTerrainConfig.cs',
    path: 'Assets/ODMStarter/ProceduralTerrain/Scripts/ProceduralTerrainConfig.cs',
    category: 'Terrain',
    status: 'new',
    summary:
      'ScriptableObject completo com todas as configurações do terreno: seed, noise, relevo, texturas por camada (Albedo + Normal + Tiling + Altura/Inclinação) e listas de prefabs de árvores, casas, pedras e props com frequência, chance, escala e inclinação individuais.',
    highlights: [
      'Cada prefab (árvore, casa, pedra, prop) tem frequência, chance, escala, altura, inclinação e rotação próprios',
      '3 modos de textura: Multi-Camadas (Unity TerrainLayer + Splatmap), Textura Única ou Cores por Altura',
      'Funciona tanto pelo ODM_TerrainConfig.asset quanto direto pelo InfiniteTerrainManager no Inspector',
    ],
    generate: () => `using System;
using UnityEngine;

namespace ODMStarter.ProceduralTerrain
{
    public enum TerrainTextureMode
    {
        MultiTextureLayers = 0,
        SingleTexture = 1,
        VertexColors = 2
    }

    public enum SpawnRotationMode
    {
        RandomY = 0,
        Fixed = 1,
        Snap90 = 2
    }

    [Serializable]
    public class SpawnablePrefabEntry
    {
        [Tooltip("Nome opcional apenas para facilitar a identificação no Inspector.")]
        public string label = "Novo Prefab";

        [Tooltip("Ativa ou desativa este prefab sem removê-lo da lista.")]
        public bool enabled = true;

        [Tooltip("Arraste aqui o Prefab (árvore, casa, pedra ou outro objeto).")]
        public GameObject prefab;

        [Header("Frequência & Chance")]
        [Tooltip("Peso relativo na escolha entre os prefabs desta categoria (maior = aparece mais vezes).")]
        [Range(0f, 100f)] public float frequencyWeight = 50f;

        [Tooltip("Chance individual (0 a 1) de instanciar quando sorteado.")]
        [Range(0f, 1f)] public float spawnChance = 0.85f;

        [Header("Escala & Posição")]
        [Min(0.05f)] public float minScale = 0.9f;
        [Min(0.05f)] public float maxScale = 1.25f;
        public float yOffset = 0f;

        [Header("Regras de Terreno")]
        public float minHeight = -2f;
        public float maxHeight = 60f;
        [Range(0f, 90f)] public float maxSlopeDeg = 35f;
        public bool alignToSlope = false;
        public SpawnRotationMode rotationMode = SpawnRotationMode.RandomY;
    }

    [Serializable]
    public class TerrainTextureLayer
    {
        [Tooltip("Nome da camada (ex: Terra, Grama, Rocha, Neve).")]
        public string layerName = "Camada";

        public bool enabled = true;

        [Tooltip("Textura principal (Albedo / Diffuse). Se vazio, usa a cor de fallback.")]
        public Texture2D albedoTexture;

        [Tooltip("Normal Map opcional para relevo detalhado da textura.")]
        public Texture2D normalMap;

        [Tooltip("Cor de fallback caso não haja textura ou tintura no modo simples.")]
        public Color fallbackColor = new Color(0.32f, 0.50f, 0.28f, 1f);

        [Tooltip("Tamanho em metros de repetição (tiling) da textura no terreno.")]
        public Vector2 tileSize = new Vector2(8f, 8f);

        [Header("Mistura por Altura & Inclinação")]
        [Tooltip("Altura em metros onde esta textura começa a aparecer.")]
        public float startHeight = 0f;

        [Tooltip("Suavidade da transição (em metros) para a camada anterior.")]
        [Min(0.1f)] public float blendRange = 3.5f;

        [Tooltip("Inclinação mínima (graus) para esta textura aparecer (útil para rocha em penhascos).")]
        [Range(0f, 90f)] public float minSlopeDeg = 0f;

        [Tooltip("Inclinação máxima (graus) para esta textura aparecer.")]
        [Range(0f, 90f)] public float maxSlopeDeg = 90f;

        [Header("Propriedades PBR")]
        [Range(0f, 1f)] public float smoothness = 0.12f;
        [Range(0f, 1f)] public float metallic = 0f;
    }

    [CreateAssetMenu(fileName = "ODM_TerrainConfig", menuName = "ODM Starter/Procedural Terrain Config", order = 4)]
    public class ProceduralTerrainConfig : ScriptableObject
    {
        // ============================================================
        // SEED & CHUNKS
        // ============================================================
        [Header("Seed & Chunks")]
        public int seed = 4219;
        [Min(16f)] public float chunkSize = 48f;
        [Tooltip("Resolução da malha no modo VertexColors / SingleTexture.")]
        [Range(8, 48)] public int chunkResolution = 20;
        [Tooltip("Resolução do Heightmap no modo MultiTextureLayers (ajustado para 2^n + 1).")]
        [Range(17, 129)] public int heightmapResolution = 33;
        [Range(1, 5)] public int viewDistanceChunks = 2;

        [Header("Zona Plana Inicial (Spawn)")]
        [Min(0f)] public float spawnFlatRadius = 10f;
        [Min(1f)] public float spawnClearFadeDistance = 16f;

        // ============================================================
        // NOISE & RELEVO
        // ============================================================
        [Header("Noise & Relevo")]
        [Range(0.001f, 0.08f)] public float noiseScale = 0.018f;
        [Range(1f, 80f)] public float heightMultiplier = 16f;
        [Range(-20f, 20f)] public float heightOffset = 0f;
        [Range(1, 8)] public int octaves = 4;
        [Range(0.1f, 0.9f)] public float persistence = 0.5f;
        [Range(1.2f, 3.5f)] public float lacunarity = 2.0f;
        [Tooltip("Mistura com Ridged Noise (0 = colinas suaves, 1 = montanhas afiadas).")]
        [Range(0f, 1f)] public float ridgedBlend = 0.15f;
        [Tooltip("Curva de modelagem da altura (eixo X = ruído 0..1, eixo Y = multiplicador).")]
        public AnimationCurve heightCurve = AnimationCurve.Linear(0f, 0f, 1f, 1f);
        public bool clampFloorEnabled = true;
        public float clampFloorHeight = -1.5f;
        [Tooltip("Limites verticais do TerrainData (modo MultiTextureLayers).")]
        public float minWorldHeight = -4f;
        public float maxWorldHeight = 56f;

        // ============================================================
        // TEXTURAS DO TERRENO
        // ============================================================
        [Header("Texturas do Terreno")]
        public TerrainTextureMode textureMode = TerrainTextureMode.MultiTextureLayers;
        [Tooltip("Material customizado opcional (sobrescreve o shader automático se preenchido).")]
        public Material customTerrainMaterial;

        [Header("Modo Textura Única (SingleTexture)")]
        public Texture2D singleBaseTexture;
        public Texture2D singleNormalMap;
        public Vector2 singleTiling = new Vector2(10f, 10f);
        public Color singleTint = Color.white;
        [Range(0f, 1f)] public float singleSmoothness = 0.15f;
        [Range(0f, 1f)] public float singleMetallic = 0f;

        [Header("Modo Multi-Camadas (Unity TerrainLayer + Splatmap)")]
        [Range(16, 128)] public int alphamapResolution = 64;
        public TerrainTextureLayer[] textureLayers = Array.Empty<TerrainTextureLayer>();

        [Header("Modo Cores por Altura (VertexColors)")]
        public Color vertexColorLow = new Color(0.56f, 0.51f, 0.41f);
        public Color vertexColorGrass = new Color(0.31f, 0.49f, 0.27f);
        public Color vertexColorHighGrass = new Color(0.25f, 0.41f, 0.24f);
        public Color vertexColorRock = new Color(0.45f, 0.47f, 0.49f);
        public Color vertexColorSnow = new Color(0.84f, 0.87f, 0.90f);

        // ============================================================
        // ÁRVORES
        // ============================================================
        [Header("Árvores (Prefabs & Frequência)")]
        public bool enableTrees = true;
        [Range(0f, 3f)] public float treeFrequency = 1.0f;
        [Range(0, 48)] public int maxTreesPerChunk = 12;
        [Range(0f, 1f)] public float treeGlobalChance = 0.9f;
        [Range(0f, 20f)] public float minTreeSpacing = 4f;
        public SpawnablePrefabEntry[] treePrefabs = Array.Empty<SpawnablePrefabEntry>();

        // ============================================================
        // CASAS
        // ============================================================
        [Header("Casas (Prefabs & Frequência)")]
        public bool enableHouses = true;
        [Range(0f, 3f)] public float houseFrequency = 1.0f;
        [Range(0, 12)] public int maxHousesPerChunk = 2;
        [Range(0f, 1f)] public float houseGlobalChance = 0.55f;
        [Range(0f, 40f)] public float minHouseSpacing = 12f;
        public SpawnablePrefabEntry[] housePrefabs = Array.Empty<SpawnablePrefabEntry>();

        // ============================================================
        // PEDRAS
        // ============================================================
        [Header("Pedras (Prefabs & Frequência)")]
        public bool enableRocks = true;
        [Range(0f, 3f)] public float rockFrequency = 1.0f;
        [Range(0, 32)] public int maxRocksPerChunk = 8;
        [Range(0f, 1f)] public float rockGlobalChance = 0.8f;
        [Range(0f, 20f)] public float minRockSpacing = 3.5f;
        public SpawnablePrefabEntry[] rockPrefabs = Array.Empty<SpawnablePrefabEntry>();

        // ============================================================
        // GRAMAS & VEGETAÇÃO
        // ============================================================
        [Header("Gramas & Vegetação (Prefabs & Frequência)")]
        public bool enableGrass = true;
        [Range(0f, 3f)] public float grassFrequency = 1.0f;
        [Range(0, 80)] public int maxGrassPerChunk = 24;
        [Range(0f, 1f)] public float grassGlobalChance = 0.88f;
        [Range(0f, 10f)] public float minGrassSpacing = 1.4f;
        public SpawnablePrefabEntry[] grassPrefabs = Array.Empty<SpawnablePrefabEntry>();

        // ============================================================
        // OUTROS OBJETOS / PROPS EXTRAS
        // ============================================================
        [Header("Outros Objetos / Props Extras")]
        public bool enableProps = true;
        [Range(0f, 3f)] public float propFrequency = 1.0f;
        [Range(0, 32)] public int maxPropsPerChunk = 5;
        [Range(0f, 1f)] public float propGlobalChance = 0.65f;
        [Range(0f, 20f)] public float minPropSpacing = 3f;
        public SpawnablePrefabEntry[] propPrefabs = Array.Empty<SpawnablePrefabEntry>();

        // ============================================================
        // OPÇÕES GERAIS
        // ============================================================
        [Header("Opções Gerais do Terreno")]
        public bool castShadows = true;
        [Tooltip("Nome da Layer física aplicada ao terreno (ex: Default ou Ground).")]
        public string terrainPhysicsLayer = "Default";

        public void EnsureDefaultCurve()
        {
            if (heightCurve == null || heightCurve.length == 0)
                heightCurve = AnimationCurve.Linear(0f, 0f, 1f, 1f);
        }

        public static TerrainTextureLayer[] CreateDefaultTextureLayers(
            Texture2D dirtTex = null,
            Texture2D grassTex = null,
            Texture2D rockTex = null,
            Texture2D snowTex = null)
        {
            return new[]
            {
                new TerrainTextureLayer
                {
                    layerName = "Terra / Areia",
                    enabled = true,
                    albedoTexture = dirtTex,
                    fallbackColor = new Color(0.56f, 0.49f, 0.37f, 1f),
                    tileSize = new Vector2(8f, 8f),
                    startHeight = -4f,
                    blendRange = 2.5f,
                    minSlopeDeg = 0f,
                    maxSlopeDeg = 90f,
                    smoothness = 0.08f
                },
                new TerrainTextureLayer
                {
                    layerName = "Grama",
                    enabled = true,
                    albedoTexture = grassTex,
                    fallbackColor = new Color(0.28f, 0.47f, 0.24f, 1f),
                    tileSize = new Vector2(7f, 7f),
                    startHeight = 0.2f,
                    blendRange = 3.0f,
                    minSlopeDeg = 0f,
                    maxSlopeDeg = 32f,
                    smoothness = 0.12f
                },
                new TerrainTextureLayer
                {
                    layerName = "Rocha / Encosta",
                    enabled = true,
                    albedoTexture = rockTex,
                    fallbackColor = new Color(0.42f, 0.44f, 0.46f, 1f),
                    tileSize = new Vector2(10f, 10f),
                    startHeight = 9.5f,
                    blendRange = 4.0f,
                    minSlopeDeg = 0f,
                    maxSlopeDeg = 90f,
                    smoothness = 0.18f
                },
                new TerrainTextureLayer
                {
                    layerName = "Neve / Topo",
                    enabled = true,
                    albedoTexture = snowTex,
                    fallbackColor = new Color(0.86f, 0.89f, 0.92f, 1f),
                    tileSize = new Vector2(9f, 9f),
                    startHeight = 17.5f,
                    blendRange = 3.5f,
                    minSlopeDeg = 0f,
                    maxSlopeDeg = 42f,
                    smoothness = 0.35f
                }
            };
        }
    }
}
`,
  },

  {
    id: 'InfiniteTerrainManager',
    fileName: 'InfiniteTerrainManager.cs',
    path: 'Assets/ODMStarter/ProceduralTerrain/Scripts/InfiniteTerrainManager.cs',
    category: 'Terrain',
    status: 'new',
    summary:
      'Gerenciador de chunks infinitos com 3 modos de renderização (Unity Terrain + TerrainLayer multi-textura, Textura Única ou Cores por Altura), spawn ponderado com espaçamento/inclinação/escala para árvores, casas, pedras e props, e preview direto no Editor.',
    highlights: [
      'Gera e remove chunks infinitamente ao redor do jogador (com costuras limpas entre Terrain vizinhos)',
      'Respeita frequência, chance, altura mínima/máxima, inclinação e espaçamento de cada prefab',
      'Funciona tanto em Play Mode quanto via botão de Preview no Editor',
    ],
    generate: () => `using System.Collections.Generic;
using UnityEngine;

namespace ODMStarter.ProceduralTerrain
{
    public class InfiniteTerrainManager : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private ProceduralTerrainConfig config;
        [SerializeField] private Transform targetPlayer;
        [SerializeField] private Material vertexColorMaterialFallback;

        private readonly Dictionary<Vector2Int, GameObject> loadedChunks = new Dictionary<Vector2Int, GameObject>();
        private readonly Dictionary<Vector2Int, Terrain> loadedTerrains = new Dictionary<Vector2Int, Terrain>();
        private readonly List<Object> runtimeAssetsToCleanup = new List<Object>();
        private readonly List<TerrainLayer> activeTerrainLayers = new List<TerrainLayer>();
        private readonly List<TerrainTextureLayer> activeLayerConfigs = new List<TerrainTextureLayer>();

        private Material runtimeSingleTextureMat;
        private Vector2Int lastCenterChunk = new Vector2Int(int.MinValue, int.MinValue);

        public ProceduralTerrainConfig Config => config;
        public int LoadedChunkCount => loadedChunks.Count;

        public void Setup(ProceduralTerrainConfig terrainConfig, Transform player, Material fallbackMaterial)
        {
            config = terrainConfig;
            targetPlayer = player;
            vertexColorMaterialFallback = fallbackMaterial;
        }

        private void Start()
        {
            if (targetPlayer == null)
            {
                var cam = Camera.main;
                if (cam != null && cam.transform.parent != null)
                    targetPlayer = cam.transform.parent;
            }
            RebuildWorld();
        }

        private void Update()
        {
            if (config == null || targetPlayer == null) return;

            Vector2Int current = GetChunkCoord(targetPlayer.position);
            if (current != lastCenterChunk)
            {
                lastCenterChunk = current;
                StreamChunksAround(current);
            }
        }

        private void OnDestroy()
        {
            ClearRuntimeAssets();
        }

        public void ClearWorld()
        {
            foreach (var kv in loadedChunks)
            {
                DestroySafe(kv.Value);
            }
            loadedChunks.Clear();
            loadedTerrains.Clear();

            // Also remove orphaned editor preview children created directly under this manager.
            for (int i = transform.childCount - 1; i >= 0; i--)
            {
                GameObject child = transform.GetChild(i).gameObject;
                if (child.name.StartsWith("TerrainChunk_"))
                    DestroySafe(child);
            }

            ClearRuntimeAssets();
            lastCenterChunk = new Vector2Int(int.MinValue, int.MinValue);
        }

        public void RebuildWorld()
        {
            ClearWorld();
            if (config == null) return;

            config.EnsureDefaultCurve();
            PrepareMaterialsAndLayers();

            Vector3 centerPos = targetPlayer != null ? targetPlayer.position : Vector3.zero;
            lastCenterChunk = GetChunkCoord(centerPos);
            StreamChunksAround(lastCenterChunk);
        }

        public void RandomizeSeedAndRebuild()
        {
            if (config == null) return;
            config.seed = Random.Range(100, 999999);
            RebuildWorld();
        }

        public float GetHeightAt(float worldX, float worldZ)
        {
            if (config == null) return 0f;

            float fbm = NoiseGenerator.SampleFbm(
                worldX,
                worldZ,
                config.seed,
                config.noiseScale,
                config.octaves,
                config.persistence,
                config.lacunarity);

            float n = fbm;
            if (config.ridgedBlend > 0.001f)
            {
                float ridged = NoiseGenerator.SampleRidgedFbm(
                    worldX,
                    worldZ,
                    config.seed,
                    config.noiseScale,
                    config.octaves,
                    config.persistence,
                    config.lacunarity);
                n = Mathf.Lerp(fbm, ridged, config.ridgedBlend);
            }

            if (config.heightCurve != null && config.heightCurve.length > 0)
                n = config.heightCurve.Evaluate(Mathf.Clamp01(n));

            float distFromOrigin = Mathf.Sqrt(worldX * worldX + worldZ * worldZ);
            float flatten = 1f;
            if (config.spawnFlatRadius > 0.1f)
            {
                float fade = Mathf.Max(1f, config.spawnClearFadeDistance);
                flatten = Mathf.Clamp01((distFromOrigin - config.spawnFlatRadius) / fade);
            }

            float rawHeight = ((n - 0.36f) * config.heightMultiplier * 1.5f * flatten) + config.heightOffset;
            if (config.clampFloorEnabled)
                rawHeight = Mathf.Max(config.clampFloorHeight, rawHeight);

            return rawHeight;
        }

        public float GetSlopeDeg(float wx, float wz)
        {
            float eps = 1.5f;
            float hL = GetHeightAt(wx - eps, wz);
            float hR = GetHeightAt(wx + eps, wz);
            float hD = GetHeightAt(wx, wz - eps);
            float hU = GetHeightAt(wx, wz + eps);
            Vector3 normal = new Vector3(hL - hR, 2f * eps, hD - hU).normalized;
            return Vector3.Angle(normal, Vector3.up);
        }

        public Vector3 GetNormalAt(float wx, float wz)
        {
            float eps = 1.5f;
            float hL = GetHeightAt(wx - eps, wz);
            float hR = GetHeightAt(wx + eps, wz);
            float hD = GetHeightAt(wx, wz - eps);
            float hU = GetHeightAt(wx, wz + eps);
            return new Vector3(hL - hR, 2f * eps, hD - hU).normalized;
        }

        private Vector2Int GetChunkCoord(Vector3 worldPos)
        {
            float cs = Mathf.Max(16f, config.chunkSize);
            return new Vector2Int(
                Mathf.FloorToInt(worldPos.x / cs),
                Mathf.FloorToInt(worldPos.z / cs));
        }

        private void PrepareMaterialsAndLayers()
        {
            activeTerrainLayers.Clear();
            activeLayerConfigs.Clear();
            runtimeSingleTextureMat = null;

            if (config.textureMode == TerrainTextureMode.SingleTexture)
            {
                if (config.customTerrainMaterial != null)
                {
                    runtimeSingleTextureMat = config.customTerrainMaterial;
                }
                else
                {
                    Shader shader = Shader.Find("Universal Render Pipeline/Lit");
                    if (shader == null) shader = Shader.Find("Standard");
                    Material mat = new Material(shader);
                    mat.name = "ODM_RuntimeSingleTerrainMat";
                    if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", config.singleTint);
                    if (mat.HasProperty("_Color")) mat.SetColor("_Color", config.singleTint);

                    if (config.singleBaseTexture != null)
                    {
                        if (mat.HasProperty("_BaseMap")) mat.SetTexture("_BaseMap", config.singleBaseTexture);
                        if (mat.HasProperty("_MainTex")) mat.SetTexture("_MainTex", config.singleBaseTexture);
                    }
                    if (config.singleNormalMap != null && mat.HasProperty("_BumpMap"))
                    {
                        mat.SetTexture("_BumpMap", config.singleNormalMap);
                        mat.EnableKeyword("_NORMALMAP");
                    }
                    if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", config.singleSmoothness);
                    if (mat.HasProperty("_Glossiness")) mat.SetFloat("_Glossiness", config.singleSmoothness);
                    if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", config.singleMetallic);
                    runtimeAssetsToCleanup.Add(mat);
                    runtimeSingleTextureMat = mat;
                }
            }
            else if (config.textureMode == TerrainTextureMode.MultiTextureLayers)
            {
                if (config.textureLayers != null)
                {
                    for (int i = 0; i < config.textureLayers.Length; i++)
                    {
                        TerrainTextureLayer cfgLayer = config.textureLayers[i];
                        if (cfgLayer == null || !cfgLayer.enabled) continue;

                        TerrainLayer tl = new TerrainLayer();
                        tl.name = string.IsNullOrWhiteSpace(cfgLayer.layerName) ? $"Layer_{i}" : cfgLayer.layerName;

                        if (cfgLayer.albedoTexture != null)
                        {
                            tl.diffuseTexture = cfgLayer.albedoTexture;
                        }
                        else
                        {
                            Texture2D swatch = CreateSolidSwatchTexture(cfgLayer.fallbackColor);
                            runtimeAssetsToCleanup.Add(swatch);
                            tl.diffuseTexture = swatch;
                        }

                        if (cfgLayer.normalMap != null)
                            tl.normalMapTexture = cfgLayer.normalMap;

                        tl.tileSize = new Vector2(
                            Mathf.Max(0.5f, cfgLayer.tileSize.x),
                            Mathf.Max(0.5f, cfgLayer.tileSize.y));
                        tl.smoothness = cfgLayer.smoothness;
                        tl.metallic = cfgLayer.metallic;

                        runtimeAssetsToCleanup.Add(tl);
                        activeTerrainLayers.Add(tl);
                        activeLayerConfigs.Add(cfgLayer);
                    }
                }

                // Fallback layer if all layers were disabled or list is empty.
                if (activeTerrainLayers.Count == 0)
                {
                    TerrainTextureLayer fallbackCfg = new TerrainTextureLayer
                    {
                        layerName = "DefaultGrass",
                        enabled = true,
                        fallbackColor = config.vertexColorGrass,
                        tileSize = new Vector2(8f, 8f),
                        startHeight = -10f,
                        blendRange = 1f
                    };
                    TerrainLayer tl = new TerrainLayer();
                    Texture2D swatch = CreateSolidSwatchTexture(fallbackCfg.fallbackColor);
                    runtimeAssetsToCleanup.Add(swatch);
                    runtimeAssetsToCleanup.Add(tl);
                    tl.diffuseTexture = swatch;
                    tl.tileSize = fallbackCfg.tileSize;
                    activeTerrainLayers.Add(tl);
                    activeLayerConfigs.Add(fallbackCfg);
                }
            }
        }

        private Texture2D CreateSolidSwatchTexture(Color c)
        {
            Texture2D tex = new Texture2D(4, 4, TextureFormat.RGBA32, true);
            Color[] pixels = new Color[16];
            for (int i = 0; i < pixels.Length; i++) pixels[i] = c;
            tex.SetPixels(pixels);
            tex.Apply();
            return tex;
        }

        private void StreamChunksAround(Vector2Int center)
        {
            int vd = Mathf.Clamp(config.viewDistanceChunks, 1, 5);
            HashSet<Vector2Int> needed = new HashSet<Vector2Int>();
            bool changed = false;

            for (int dz = -vd; dz <= vd; dz++)
            {
                for (int dx = -vd; dx <= vd; dx++)
                {
                    Vector2Int coord = new Vector2Int(center.x + dx, center.y + dz);
                    needed.Add(coord);
                    if (!loadedChunks.ContainsKey(coord))
                    {
                        loadedChunks[coord] = CreateChunk(coord);
                        changed = true;
                    }
                }
            }

            List<Vector2Int> toRemove = new List<Vector2Int>();
            foreach (var kv in loadedChunks)
            {
                if (!needed.Contains(kv.Key))
                    toRemove.Add(kv.Key);
            }

            foreach (var coord in toRemove)
            {
                if (loadedTerrains.ContainsKey(coord))
                    loadedTerrains.Remove(coord);
                DestroySafe(loadedChunks[coord]);
                loadedChunks.Remove(coord);
                changed = true;
            }

            if (changed && config.textureMode == TerrainTextureMode.MultiTextureLayers)
                UpdateTerrainNeighbors();
        }

        private void UpdateTerrainNeighbors()
        {
            foreach (var kv in loadedTerrains)
            {
                Vector2Int c = kv.Key;
                Terrain t = kv.Value;
                if (t == null) continue;

                loadedTerrains.TryGetValue(new Vector2Int(c.x - 1, c.y), out Terrain left);
                loadedTerrains.TryGetValue(new Vector2Int(c.x, c.y + 1), out Terrain top);
                loadedTerrains.TryGetValue(new Vector2Int(c.x + 1, c.y), out Terrain right);
                loadedTerrains.TryGetValue(new Vector2Int(c.x, c.y - 1), out Terrain bottom);
                t.SetNeighbors(left, top, right, bottom);
            }
        }

        private GameObject CreateChunk(Vector2Int coord)
        {
            float cs = Mathf.Max(16f, config.chunkSize);
            float originX = coord.x * cs;
            float originZ = coord.y * cs;
            int layerIdx = LayerMask.NameToLayer(config.terrainPhysicsLayer);

            GameObject chunkGO = config.textureMode == TerrainTextureMode.MultiTextureLayers
                ? CreateUnityTerrainChunk(coord, originX, originZ, cs)
                : CreateMeshChunk(coord, originX, originZ, cs);

            if (layerIdx >= 0) chunkGO.layer = layerIdx;

            List<Vector2> occupiedPoints = new List<Vector2>();
            SpawnAllCategories(chunkGO.transform, coord, originX, originZ, cs, occupiedPoints);
            return chunkGO;
        }

        private GameObject CreateUnityTerrainChunk(Vector2Int coord, float originX, float originZ, float cs)
        {
            int hmRes = GetNearestPow2Plus1(config.heightmapResolution);
            float minH = config.minWorldHeight;
            float maxH = Mathf.Max(minH + 4f, config.maxWorldHeight);
            float spanY = maxH - minH;

            TerrainData td = new TerrainData();
            td.heightmapResolution = hmRes;
            td.size = new Vector3(cs, spanY, cs);
            td.terrainLayers = activeTerrainLayers.ToArray();

            float[,] heights = new float[hmRes, hmRes];
            for (int z = 0; z < hmRes; z++)
            {
                float lz = (z / (float)(hmRes - 1)) * cs;
                for (int x = 0; x < hmRes; x++)
                {
                    float lx = (x / (float)(hmRes - 1)) * cs;
                    float h = GetHeightAt(originX + lx, originZ + lz);
                    heights[z, x] = Mathf.Clamp01((h - minH) / spanY);
                }
            }
            td.SetHeights(0, 0, heights);

            // Paint Splat/Alphamap based on height & slope of each configured TerrainTextureLayer.
            int alphaRes = GetNearestPow2(config.alphamapResolution, 16, 128);
            int layerCount = activeLayerConfigs.Count;
            td.alphamapResolution = alphaRes;
            float[,,] alphas = new float[alphaRes, alphaRes, layerCount];
            float[] weights = new float[layerCount];

            for (int z = 0; z < alphaRes; z++)
            {
                float lz = (z / (float)Mathf.Max(1, alphaRes - 1)) * cs;
                for (int x = 0; x < alphaRes; x++)
                {
                    float lx = (x / (float)Mathf.Max(1, alphaRes - 1)) * cs;
                    float wx = originX + lx;
                    float wz = originZ + lz;
                    float h = GetHeightAt(wx, wz);
                    float slope = GetSlopeDeg(wx, wz);

                    float total = 0f;
                    for (int l = 0; l < layerCount; l++)
                    {
                        TerrainTextureLayer cfgLayer = activeLayerConfigs[l];
                        float w = 0f;

                        // Slope gate
                        bool slopeOk = slope >= cfgLayer.minSlopeDeg && slope <= cfgLayer.maxSlopeDeg;
                        if (slopeOk)
                        {
                            float blend = Mathf.Max(0.1f, cfgLayer.blendRange);
                            if (l == 0)
                            {
                                w = 1f;
                            }
                            else
                            {
                                w = Mathf.Clamp01((h - (cfgLayer.startHeight - blend)) / blend);
                            }

                            // Prioritize steeper rock layers when slope matches strongly.
                            if (cfgLayer.minSlopeDeg > 1f)
                                w = Mathf.Max(w, Mathf.Clamp01((slope - cfgLayer.minSlopeDeg) / 10f));
                        }

                        // Fade out lower layers as higher valid layers dominate.
                        if (w > 0f && l > 0)
                        {
                            for (int prev = 0; prev < l; prev++)
                                weights[prev] *= (1f - w * 0.92f);
                        }

                        weights[l] = w;
                    }

                    for (int l = 0; l < layerCount; l++) total += weights[l];
                    if (total <= 0.0001f)
                    {
                        alphas[z, x, 0] = 1f;
                    }
                    else
                    {
                        for (int l = 0; l < layerCount; l++)
                            alphas[z, x, l] = weights[l] / total;
                    }
                }
            }
            td.SetAlphamaps(0, 0, alphas);

            runtimeAssetsToCleanup.Add(td);

            GameObject chunkGO = Terrain.CreateTerrainGameObject(td);
            chunkGO.name = $"TerrainChunk_{coord.x}_{coord.y}";
            chunkGO.transform.SetParent(transform, false);
            chunkGO.transform.position = new Vector3(originX, minH, originZ);

            Terrain terrain = chunkGO.GetComponent<Terrain>();
            terrain.shadowCastingMode = config.castShadows
                ? UnityEngine.Rendering.ShadowCastingMode.On
                : UnityEngine.Rendering.ShadowCastingMode.Off;
            terrain.drawTreesAndFoliage = false;

            if (config.customTerrainMaterial != null)
            {
                terrain.materialTemplate = config.customTerrainMaterial;
            }
            else
            {
                Shader urpTerrain = Shader.Find("Universal Render Pipeline/Terrain/Lit");
                if (urpTerrain != null)
                {
                    Material mat = new Material(urpTerrain);
                    runtimeAssetsToCleanup.Add(mat);
                    terrain.materialTemplate = mat;
                }
            }

            loadedTerrains[coord] = terrain;
            return chunkGO;
        }

        private GameObject CreateMeshChunk(Vector2Int coord, float originX, float originZ, float cs)
        {
            int res = Mathf.Clamp(config.chunkResolution, 8, 48);
            GameObject chunkGO = new GameObject($"TerrainChunk_{coord.x}_{coord.y}");
            chunkGO.transform.SetParent(transform, false);
            chunkGO.transform.position = new Vector3(originX, 0f, originZ);

            MeshFilter mf = chunkGO.AddComponent<MeshFilter>();
            MeshRenderer mr = chunkGO.AddComponent<MeshRenderer>();
            MeshCollider mc = chunkGO.AddComponent<MeshCollider>();
            mr.shadowCastingMode = config.castShadows
                ? UnityEngine.Rendering.ShadowCastingMode.On
                : UnityEngine.Rendering.ShadowCastingMode.Off;

            if (config.textureMode == TerrainTextureMode.SingleTexture)
            {
                if (runtimeSingleTextureMat != null) mr.sharedMaterial = runtimeSingleTextureMat;
            }
            else
            {
                mr.sharedMaterial = config.customTerrainMaterial != null
                    ? config.customTerrainMaterial
                    : vertexColorMaterialFallback;
            }

            Mesh mesh = BuildChunkMesh(originX, originZ, cs, res);
            runtimeAssetsToCleanup.Add(mesh);
            mf.sharedMesh = mesh;
            mc.sharedMesh = mesh;
            return chunkGO;
        }

        private Mesh BuildChunkMesh(float originX, float originZ, float cs, int res)
        {
            int vCount = (res + 1) * (res + 1);
            Vector3[] verts = new Vector3[vCount];
            Color[] colors = new Color[vCount];
            Vector2[] uvs = new Vector2[vCount];
            int[] tris = new int[res * res * 6];

            Vector2 tile = new Vector2(
                Mathf.Max(0.5f, config.singleTiling.x),
                Mathf.Max(0.5f, config.singleTiling.y));

            int idx = 0;
            float step = cs / res;
            for (int z = 0; z <= res; z++)
            {
                for (int x = 0; x <= res; x++)
                {
                    float lx = x * step;
                    float lz = z * step;
                    float wx = originX + lx;
                    float wz = originZ + lz;
                    float h = GetHeightAt(wx, wz);

                    verts[idx] = new Vector3(lx, h, lz);
                    uvs[idx] = config.textureMode == TerrainTextureMode.SingleTexture
                        ? new Vector2(wx / tile.x, wz / tile.y)
                        : new Vector2(x / (float)res, z / (float)res);

                    if (h < -0.25f) colors[idx] = config.vertexColorLow;
                    else if (h < 4f) colors[idx] = config.vertexColorGrass;
                    else if (h < 11f) colors[idx] = config.vertexColorHighGrass;
                    else if (h < 18f) colors[idx] = config.vertexColorRock;
                    else colors[idx] = config.vertexColorSnow;
                    idx++;
                }
            }

            int ti = 0;
            for (int z = 0; z < res; z++)
            {
                for (int x = 0; x < res; x++)
                {
                    int bl = z * (res + 1) + x;
                    int br = bl + 1;
                    int tl = bl + res + 1;
                    int tr = tl + 1;

                    tris[ti++] = bl;
                    tris[ti++] = tl;
                    tris[ti++] = br;
                    tris[ti++] = br;
                    tris[ti++] = tl;
                    tris[ti++] = tr;
                }
            }

            Mesh mesh = new Mesh();
            mesh.name = $"ChunkMesh_{originX}_{originZ}";
            mesh.vertices = verts;
            mesh.colors = colors;
            mesh.uv = uvs;
            mesh.triangles = tris;
            mesh.RecalculateNormals();
            return mesh;
        }

        private void SpawnAllCategories(
            Transform parent,
            Vector2Int coord,
            float originX,
            float originZ,
            float cs,
            List<Vector2> occupiedPoints)
        {
            if (config.enableHouses)
            {
                SpawnCategory(
                    parent, coord, originX, originZ, cs, occupiedPoints,
                    config.housePrefabs, config.maxHousesPerChunk, config.houseFrequency,
                    config.houseGlobalChance, config.minHouseSpacing, 8f, 101);
            }

            if (config.enableTrees)
            {
                SpawnCategory(
                    parent, coord, originX, originZ, cs, occupiedPoints,
                    config.treePrefabs, config.maxTreesPerChunk, config.treeFrequency,
                    config.treeGlobalChance, config.minTreeSpacing, 3f, 503);
            }

            if (config.enableRocks)
            {
                SpawnCategory(
                    parent, coord, originX, originZ, cs, occupiedPoints,
                    config.rockPrefabs, config.maxRocksPerChunk, config.rockFrequency,
                    config.rockGlobalChance, config.minRockSpacing, 3.5f, 709);
            }

            if (config.enableGrass)
            {
                List<Vector2> grassOccupied = new List<Vector2>();
                SpawnCategory(
                    parent, coord, originX, originZ, cs, grassOccupied,
                    config.grassPrefabs, config.maxGrassPerChunk, config.grassFrequency,
                    config.grassGlobalChance, config.minGrassSpacing, 1.5f, 827);
            }

            if (config.enableProps)
            {
                SpawnCategory(
                    parent, coord, originX, originZ, cs, occupiedPoints,
                    config.propPrefabs, config.maxPropsPerChunk, config.propFrequency,
                    config.propGlobalChance, config.minPropSpacing, 3.5f, 941);
            }
        }

        private void SpawnCategory(
            Transform parent,
            Vector2Int coord,
            float originX,
            float originZ,
            float cs,
            List<Vector2> occupiedPoints,
            SpawnablePrefabEntry[] entries,
            int maxCount,
            float frequencyMultiplier,
            float globalChance,
            float minSpacing,
            float edgeMargin,
            int seedSalt)
        {
            if (entries == null || entries.Length == 0 || maxCount <= 0 || frequencyMultiplier <= 0.001f)
                return;

            float totalWeight = 0f;
            for (int e = 0; e < entries.Length; e++)
            {
                var item = entries[e];
                if (item != null && item.enabled && item.prefab != null && item.frequencyWeight > 0f)
                    totalWeight += item.frequencyWeight;
            }
            if (totalWeight <= 0.0001f) return;

            int targetCount = Mathf.RoundToInt(maxCount * frequencyMultiplier);
            float margin = Mathf.Clamp(edgeMargin, 1f, cs * 0.4f);
            float clearRadiusSq = (config.spawnFlatRadius * 0.85f) * (config.spawnFlatRadius * 0.85f);
            float minSpaceSq = minSpacing * minSpacing;

            for (int i = 0; i < targetCount; i++)
            {
                if (NoiseGenerator.Hash01(coord.x * 19 + i * 7, coord.y * 37 + i * 3, config.seed + seedSalt) > globalChance)
                    continue;

                float rx = NoiseGenerator.Hash01(coord.x * 31 + i * 5, coord.y * 17 + i * 11, config.seed + seedSalt + 101);
                float rz = NoiseGenerator.Hash01(coord.x * 13 + i * 9, coord.y * 29 + i * 3, config.seed + seedSalt + 211);
                float pickRoll = NoiseGenerator.Hash01(coord.x * 43 + i, coord.y * 59 + i * 2, config.seed + seedSalt + 307);
                float chanceRoll = NoiseGenerator.Hash01(coord.x * 61 + i * 2, coord.y * 47 + i, config.seed + seedSalt + 409);
                float scaleRoll = NoiseGenerator.Hash01(coord.x * 71 + i, coord.y * 83 + i * 5, config.seed + seedSalt + 521);

                SpawnablePrefabEntry chosen = PickWeightedEntry(entries, totalWeight, pickRoll);
                if (chosen == null || chanceRoll > chosen.spawnChance) continue;

                float wx = originX + Mathf.Lerp(margin, cs - margin, rx);
                float wz = originZ + Mathf.Lerp(margin, cs - margin, rz);
                if (wx * wx + wz * wz < clearRadiusSq) continue;

                if (minSpaceSq > 0.01f && IsTooClose(occupiedPoints, wx, wz, minSpaceSq))
                    continue;

                float wy = GetHeightAt(wx, wz);
                if (wy < chosen.minHeight || wy > chosen.maxHeight) continue;

                float slope = GetSlopeDeg(wx, wz);
                if (slope > chosen.maxSlopeDeg) continue;

                Quaternion rot = Quaternion.identity;
                if (chosen.rotationMode == SpawnRotationMode.RandomY)
                    rot = Quaternion.Euler(0f, rx * 360f, 0f);
                else if (chosen.rotationMode == SpawnRotationMode.Snap90)
                    rot = Quaternion.Euler(0f, Mathf.Floor(rx * 4f) * 90f, 0f);

                if (chosen.alignToSlope)
                {
                    Vector3 normal = GetNormalAt(wx, wz);
                    rot = Quaternion.FromToRotation(Vector3.up, normal) * rot;
                }

                Vector3 pos = new Vector3(wx, wy + chosen.yOffset, wz);
                GameObject instance = Instantiate(chosen.prefab, pos, rot, parent);
                float sMin = Mathf.Max(0.05f, chosen.minScale);
                float sMax = Mathf.Max(sMin, chosen.maxScale);
                float sc = Mathf.Lerp(sMin, sMax, scaleRoll);
                instance.transform.localScale *= sc;

                occupiedPoints.Add(new Vector2(wx, wz));
            }
        }

        private SpawnablePrefabEntry PickWeightedEntry(SpawnablePrefabEntry[] entries, float totalWeight, float roll01)
        {
            float target = roll01 * totalWeight;
            float acc = 0f;
            SpawnablePrefabEntry lastValid = null;

            for (int i = 0; i < entries.Length; i++)
            {
                var item = entries[i];
                if (item == null || !item.enabled || item.prefab == null || item.frequencyWeight <= 0f)
                    continue;
                lastValid = item;
                acc += item.frequencyWeight;
                if (target <= acc)
                    return item;
            }
            return lastValid;
        }

        private bool IsTooClose(List<Vector2> pts, float wx, float wz, float minSpaceSq)
        {
            for (int i = 0; i < pts.Count; i++)
            {
                float dx = pts[i].x - wx;
                float dz = pts[i].y - wz;
                if ((dx * dx + dz * dz) < minSpaceSq)
                    return true;
            }
            return false;
        }

        private int GetNearestPow2Plus1(int value)
        {
            if (value <= 17) return 17;
            if (value <= 33) return 33;
            if (value <= 65) return 65;
            return 129;
        }

        private int GetNearestPow2(int value, int min, int max)
        {
            int clamped = Mathf.Clamp(value, min, max);
            if (clamped <= 16) return 16;
            if (clamped <= 32) return 32;
            if (clamped <= 64) return 64;
            return 128;
        }

        private void ClearRuntimeAssets()
        {
            for (int i = 0; i < runtimeAssetsToCleanup.Count; i++)
            {
                if (runtimeAssetsToCleanup[i] != null)
                    DestroySafe(runtimeAssetsToCleanup[i]);
            }
            runtimeAssetsToCleanup.Clear();
            activeTerrainLayers.Clear();
            activeLayerConfigs.Clear();
            runtimeSingleTextureMat = null;
        }

        private static void DestroySafe(Object obj)
        {
            if (obj == null) return;
            if (Application.isPlaying) Destroy(obj);
            else DestroyImmediate(obj);
        }
    }
}
`,
  },

  {
    id: 'ProceduralTerrainConfigEditor',
    fileName: 'ProceduralTerrainConfigEditor.cs',
    path: 'Assets/ODMStarter/ProceduralTerrain/Editor/ProceduralTerrainConfigEditor.cs',
    category: 'Terrain',
    status: 'new',
    summary:
      'Inspector customizado completo em Português para ODM_TerrainConfig: inclui caixa seletora e área de arrastar múltiplos Prefabs do projeto em TODAS as abas (Árvores, Casas, Pedras, Gramas e Props), preview em miniatura, frequência individual, texturas e ações rápidas.',
    highlights: [
      'Arraste 1 ou vários prefabs do seu projeto direto na caixa de cada aba (ou escolha pelo seletor)',
      'Botões de trocar, ativar/desativar, remover e editar frequência/escala/altura/inclinação por modelo',
      'Nova aba dedicada para Gramas & Vegetação com múltiplos tipos',
    ],
    generate: () => `#if UNITY_EDITOR
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;

namespace ODMStarter.ProceduralTerrain.Editor
{
    [CustomEditor(typeof(ProceduralTerrainConfig))]
    public class ProceduralTerrainConfigEditor : UnityEditor.Editor
    {
        private bool showChunks = true;
        private bool showNoise = true;
        private bool showTextures = true;
        private bool showTrees = true;
        private bool showHouses = true;
        private bool showRocks = true;
        private bool showGrass = true;
        private bool showProps = false;
        private bool showGeneral = false;

        private readonly HashSet<string> expandedEntries = new HashSet<string>();

        public override void OnInspectorGUI()
        {
            serializedObject.Update();
            ProceduralTerrainConfig cfg = (ProceduralTerrainConfig)target;

            DrawBanner(
                "Configuração do Terreno Procedural",
                "Escolha ou arraste 1 ou vários Prefabs do SEU projeto em cada aba (árvores, casas, pedras, gramas e props), configure frequências, noise, seed e texturas.");

            // 1. Seed & Chunks
            showChunks = EditorGUILayout.BeginFoldoutHeaderGroup(showChunks, "1. Seed, Chunks & Zona Inicial");
            if (showChunks)
            {
                EditorGUI.indentLevel++;
                DrawProp("seed", "Seed do Mundo");
                DrawProp("chunkSize", "Tamanho do Chunk (m)");
                if (cfg.textureMode == TerrainTextureMode.MultiTextureLayers)
                    DrawProp("heightmapResolution", "Resolução Heightmap (2ⁿ+1)");
                else
                    DrawProp("chunkResolution", "Resolução da Malha");
                DrawProp("viewDistanceChunks", "Distância de Visão (Chunks)");
                DrawProp("spawnFlatRadius", "Raio Plano Inicial (Spawn)");
                DrawProp("spawnClearFadeDistance", "Transição do Spawn (m)");
                EditorGUI.indentLevel--;
                EditorGUILayout.Space(4);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 2. Noise & Relevo
            showNoise = EditorGUILayout.BeginFoldoutHeaderGroup(showNoise, "2. Noise & Relevo");
            if (showNoise)
            {
                EditorGUI.indentLevel++;
                DrawProp("noiseScale", "Escala do Noise");
                DrawProp("heightMultiplier", "Altura do Relevo (m)");
                DrawProp("heightOffset", "Deslocamento Vertical");
                DrawProp("octaves", "Oitavas (Detalhe)");
                DrawProp("persistence", "Persistência");
                DrawProp("lacunarity", "Lacunaridade");
                DrawProp("ridgedBlend", "Mistura Montanhosa (Ridged)");
                DrawProp("heightCurve", "Curva de Altura");
                DrawProp("clampFloorEnabled", "Limitar Piso Mínimo");
                if (cfg.clampFloorEnabled)
                    DrawProp("clampFloorHeight", "Altura Mínima do Piso");
                if (cfg.textureMode == TerrainTextureMode.MultiTextureLayers)
                {
                    DrawProp("minWorldHeight", "Altura Mín. TerrainData");
                    DrawProp("maxWorldHeight", "Altura Máx. TerrainData");
                }
                EditorGUI.indentLevel--;
                EditorGUILayout.Space(4);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 3. Texturas do Terreno
            showTextures = EditorGUILayout.BeginFoldoutHeaderGroup(showTextures, "3. Texturas do Terreno");
            if (showTextures)
            {
                EditorGUI.indentLevel++;
                DrawProp("textureMode", "Modo de Textura");
                DrawProp("customTerrainMaterial", "Material Customizado (Opcional)");

                EditorGUILayout.Space(4);
                if (cfg.textureMode == TerrainTextureMode.MultiTextureLayers)
                {
                    EditorGUILayout.HelpBox(
                        "Arraste suas texturas (Albedo + Normal Map opcional) em cada camada abaixo. " +
                        "O terreno mistura automaticamente por Altura e Inclinação.",
                        MessageType.Info);
                    DrawProp("alphamapResolution", "Resolução da Mistura (Splatmap)");
                    DrawProp("textureLayers", "Camadas de Textura (Biomas)");
                }
                else if (cfg.textureMode == TerrainTextureMode.SingleTexture)
                {
                    DrawProp("singleBaseTexture", "Textura Base (Albedo)");
                    DrawProp("singleNormalMap", "Normal Map (Opcional)");
                    DrawProp("singleTiling", "Repetição / Tiling (m)");
                    DrawProp("singleTint", "Cor / Tintura");
                    DrawProp("singleSmoothness", "Suavidade (Smoothness)");
                    DrawProp("singleMetallic", "Metálico (Metallic)");
                }
                else
                {
                    DrawProp("vertexColorLow", "Cor Baixa / Areia");
                    DrawProp("vertexColorGrass", "Cor Grama");
                    DrawProp("vertexColorHighGrass", "Cor Grama Alta");
                    DrawProp("vertexColorRock", "Cor Rocha");
                    DrawProp("vertexColorSnow", "Cor Neve / Topo");
                }
                EditorGUI.indentLevel--;
                EditorGUILayout.Space(4);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 4. Árvores
            showTrees = EditorGUILayout.BeginFoldoutHeaderGroup(showTrees, "4. Árvores (Prefabs & Frequência)");
            if (showTrees)
            {
                DrawCategoryBlock(
                    "enableTrees", "treeFrequency", "maxTreesPerChunk",
                    "treeGlobalChance", "minTreeSpacing", "treePrefabs",
                    "árvore", 0.85f, 1.45f, -0.5f, 24f, 32f, false, SpawnRotationMode.RandomY);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 5. Casas
            showHouses = EditorGUILayout.BeginFoldoutHeaderGroup(showHouses, "5. Casas (Prefabs & Frequência)");
            if (showHouses)
            {
                DrawCategoryBlock(
                    "enableHouses", "houseFrequency", "maxHousesPerChunk",
                    "houseGlobalChance", "minHouseSpacing", "housePrefabs",
                    "casa", 0.9f, 1.15f, -1f, 25f, 18f, false, SpawnRotationMode.Snap90);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 6. Pedras
            showRocks = EditorGUILayout.BeginFoldoutHeaderGroup(showRocks, "6. Pedras (Prefabs & Frequência)");
            if (showRocks)
            {
                DrawCategoryBlock(
                    "enableRocks", "rockFrequency", "maxRocksPerChunk",
                    "rockGlobalChance", "minRockSpacing", "rockPrefabs",
                    "pedra", 0.7f, 1.6f, -2f, 50f, 55f, true, SpawnRotationMode.RandomY);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 7. Gramas & Vegetação
            showGrass = EditorGUILayout.BeginFoldoutHeaderGroup(showGrass, "7. Gramas & Vegetação (Prefabs & Frequência)");
            if (showGrass)
            {
                DrawCategoryBlock(
                    "enableGrass", "grassFrequency", "maxGrassPerChunk",
                    "grassGlobalChance", "minGrassSpacing", "grassPrefabs",
                    "grama/planta", 0.75f, 1.35f, -0.5f, 18f, 42f, true, SpawnRotationMode.RandomY);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 8. Outros Props
            showProps = EditorGUILayout.BeginFoldoutHeaderGroup(showProps, "8. Outros Objetos / Props Extras");
            if (showProps)
            {
                DrawCategoryBlock(
                    "enableProps", "propFrequency", "maxPropsPerChunk",
                    "propGlobalChance", "minPropSpacing", "propPrefabs",
                    "objeto", 0.9f, 1.2f, -2f, 40f, 35f, false, SpawnRotationMode.RandomY);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 9. Geral
            showGeneral = EditorGUILayout.BeginFoldoutHeaderGroup(showGeneral, "9. Opções Gerais");
            if (showGeneral)
            {
                EditorGUI.indentLevel++;
                DrawProp("castShadows", "Projetar Sombras");
                DrawProp("terrainPhysicsLayer", "Layer Física do Terreno");
                EditorGUI.indentLevel--;
                EditorGUILayout.Space(4);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            serializedObject.ApplyModifiedProperties();

            // Action Buttons
            EditorGUILayout.Space(10);
            DrawSceneActions(cfg);
        }

        private void DrawCategoryBlock(
            string enableName,
            string freqName,
            string maxName,
            string chanceName,
            string spacingName,
            string listName,
            string categoryNoun,
            float defaultMinScale,
            float defaultMaxScale,
            float defaultMinH,
            float defaultMaxH,
            float defaultMaxSlope,
            bool defaultAlignToSlope,
            SpawnRotationMode defaultRot)
        {
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);

            SerializedProperty enableProp = serializedObject.FindProperty(enableName);
            EditorGUILayout.PropertyField(enableProp, new GUIContent("Ativar Categoria"));

            if (enableProp.boolValue)
            {
                DrawProp(freqName, "Multiplicador de Frequência");
                DrawProp(maxName, "Máximo por Chunk");
                DrawProp(chanceName, "Chance Global de Spawn");
                DrawProp(spacingName, "Espaçamento Mínimo (m)");

                EditorGUILayout.Space(6);
                SerializedProperty listProp = serializedObject.FindProperty(listName);

                // ---- CAIXINHA PARA ESCOLHER OU ARRASTAR 1 OU VÁRIOS PREFABS DO PROJETO ----
                DrawProjectPrefabPickerBox(
                    listProp,
                    categoryNoun,
                    defaultMinScale,
                    defaultMaxScale,
                    defaultMinH,
                    defaultMaxH,
                    defaultMaxSlope,
                    defaultAlignToSlope,
                    defaultRot);

                EditorGUILayout.Space(4);
                EditorGUILayout.LabelField($"Prefabs ativos nesta aba ({listProp.arraySize})", EditorStyles.boldLabel);

                if (listProp.arraySize == 0)
                {
                    EditorGUILayout.HelpBox(
                        $"Nenhum prefab de {categoryNoun} adicionado ainda. Escolha ou arraste um ou mais modelos do seu projeto na caixa acima!",
                        MessageType.None);
                }

                for (int i = 0; i < listProp.arraySize; i++)
                {
                    SerializedProperty entry = listProp.GetArrayElementAtIndex(i);
                    bool removed = DrawPrefabEntryCard(listProp, entry, listName, i);
                    if (removed) break;
                }
            }

            EditorGUILayout.EndVertical();
            EditorGUILayout.Space(5);
        }

        private void DrawProjectPrefabPickerBox(
            SerializedProperty listProp,
            string categoryNoun,
            float defaultMinScale,
            float defaultMaxScale,
            float defaultMinH,
            float defaultMaxH,
            float defaultMaxSlope,
            bool defaultAlignToSlope,
            SpawnRotationMode defaultRot)
        {
            EditorGUILayout.BeginVertical(EditorStyles.textArea);
            EditorGUILayout.LabelField($"Adicionar Prefab(s) do seu Projeto ({categoryNoun})", EditorStyles.boldLabel);

            // 1. Direct Project Prefab Picker (click circle icon or drag 1 prefab here)
            EditorGUI.BeginChangeCheck();
            GameObject picked = (GameObject)EditorGUILayout.ObjectField(
                new GUIContent("Escolher Prefab", $"Clique na bolinha para escolher qualquer Prefab de {categoryNoun} do seu projeto."),
                null,
                typeof(GameObject),
                false);
            if (EditorGUI.EndChangeCheck() && picked != null)
            {
                AddPrefabEntry(
                    listProp, picked, defaultMinScale, defaultMaxScale,
                    defaultMinH, defaultMaxH, defaultMaxSlope, defaultAlignToSlope, defaultRot);
            }

            // 2. Multi-Prefab Drag & Drop Zone
            Rect dropRect = GUILayoutUtility.GetRect(0f, 38f, GUILayout.ExpandWidth(true));
            GUI.Box(
                dropRect,
                "Arraste 1 ou VÁRIOS Prefabs do Project aqui para adicionar todos de uma vez",
                EditorStyles.helpBox);

            Event evt = Event.current;
            if (dropRect.Contains(evt.mousePosition))
            {
                if (evt.type == EventType.DragUpdated || evt.type == EventType.DragPerform)
                {
                    bool hasGameObject = false;
                    for (int i = 0; i < DragAndDrop.objectReferences.Length; i++)
                    {
                        if (DragAndDrop.objectReferences[i] is GameObject)
                        {
                            hasGameObject = true;
                            break;
                        }
                    }

                    if (hasGameObject)
                    {
                        DragAndDrop.visualMode = DragAndDropVisualMode.Copy;
                        if (evt.type == EventType.DragPerform)
                        {
                            DragAndDrop.AcceptDrag();
                            for (int i = 0; i < DragAndDrop.objectReferences.Length; i++)
                            {
                                if (DragAndDrop.objectReferences[i] is GameObject dropped)
                                {
                                    AddPrefabEntry(
                                        listProp, dropped, defaultMinScale, defaultMaxScale,
                                        defaultMinH, defaultMaxH, defaultMaxSlope, defaultAlignToSlope, defaultRot);
                                }
                            }
                        }
                        evt.Use();
                    }
                }
            }

            // 3. Quick helper buttons
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("+ Slot Vazio", GUILayout.Height(22)))
            {
                AddPrefabEntry(
                    listProp, null, defaultMinScale, defaultMaxScale,
                    defaultMinH, defaultMaxH, defaultMaxSlope, defaultAlignToSlope, defaultRot);
            }
            if (listProp.arraySize > 0 && GUILayout.Button("Limpar Lista (Usar só meus)", GUILayout.Height(22)))
            {
                if (EditorUtility.DisplayDialog(
                    "Limpar Prefabs",
                    $"Remover todos os {listProp.arraySize} prefabs desta aba ({categoryNoun}) para adicionar apenas os seus?",
                    "Sim, limpar",
                    "Cancelar"))
                {
                    listProp.ClearArray();
                }
            }
            EditorGUILayout.EndHorizontal();

            EditorGUILayout.EndVertical();
        }

        private void AddPrefabEntry(
            SerializedProperty listProp,
            GameObject prefab,
            float minScale,
            float maxScale,
            float minH,
            float maxH,
            float maxSlope,
            bool alignToSlope,
            SpawnRotationMode rot)
        {
            int idx = listProp.arraySize;
            listProp.InsertArrayElementAtIndex(idx);
            SerializedProperty entry = listProp.GetArrayElementAtIndex(idx);
            entry.FindPropertyRelative("label").stringValue = prefab != null ? prefab.name : $"Novo Prefab {idx + 1}";
            entry.FindPropertyRelative("enabled").boolValue = true;
            entry.FindPropertyRelative("prefab").objectReferenceValue = prefab;
            entry.FindPropertyRelative("frequencyWeight").floatValue = 60f;
            entry.FindPropertyRelative("spawnChance").floatValue = 0.85f;
            entry.FindPropertyRelative("minScale").floatValue = minScale;
            entry.FindPropertyRelative("maxScale").floatValue = maxScale;
            entry.FindPropertyRelative("yOffset").floatValue = 0f;
            entry.FindPropertyRelative("minHeight").floatValue = minH;
            entry.FindPropertyRelative("maxHeight").floatValue = maxH;
            entry.FindPropertyRelative("maxSlopeDeg").floatValue = maxSlope;
            entry.FindPropertyRelative("alignToSlope").boolValue = alignToSlope;
            entry.FindPropertyRelative("rotationMode").enumValueIndex = (int)rot;
        }

        private bool DrawPrefabEntryCard(SerializedProperty listProp, SerializedProperty entry, string listName, int index)
        {
            SerializedProperty enabledProp = entry.FindPropertyRelative("enabled");
            SerializedProperty prefabProp = entry.FindPropertyRelative("prefab");
            SerializedProperty labelProp = entry.FindPropertyRelative("label");
            SerializedProperty weightProp = entry.FindPropertyRelative("frequencyWeight");
            SerializedProperty chanceProp = entry.FindPropertyRelative("spawnChance");
            SerializedProperty minScaleProp = entry.FindPropertyRelative("minScale");
            SerializedProperty maxScaleProp = entry.FindPropertyRelative("maxScale");

            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.BeginHorizontal();

            // Thumbnail preview
            GameObject prefabGO = prefabProp.objectReferenceValue as GameObject;
            Texture2D thumb = null;
            if (prefabGO != null)
            {
                thumb = AssetPreview.GetAssetPreview(prefabGO);
                if (thumb == null) thumb = AssetPreview.GetMiniThumbnail(prefabGO);
            }
            Rect thumbRect = GUILayoutUtility.GetRect(36f, 36f, GUILayout.Width(36f), GUILayout.Height(36f));
            if (thumb != null) GUI.DrawTexture(thumbRect, thumb, ScaleMode.ScaleToFit);
            else GUI.Box(thumbRect, "?");

            EditorGUILayout.BeginVertical();
            // Header row: enable + prefab picker + delete
            EditorGUILayout.BeginHorizontal();
            enabledProp.boolValue = EditorGUILayout.Toggle(enabledProp.boolValue, GUILayout.Width(18f));
            EditorGUI.BeginChangeCheck();
            GameObject newPrefab = (GameObject)EditorGUILayout.ObjectField(prefabGO, typeof(GameObject), false);
            if (EditorGUI.EndChangeCheck())
            {
                prefabProp.objectReferenceValue = newPrefab;
                if (newPrefab != null) labelProp.stringValue = newPrefab.name;
            }
            if (GUILayout.Button("×", GUILayout.Width(24f), GUILayout.Height(18f)))
            {
                listProp.DeleteArrayElementAtIndex(index);
                EditorGUILayout.EndHorizontal();
                EditorGUILayout.EndVertical();
                EditorGUILayout.EndHorizontal();
                EditorGUILayout.EndVertical();
                return true;
            }
            EditorGUILayout.EndHorizontal();

            // Frequency & Chance sliders
            EditorGUILayout.Slider(weightProp, 0f, 100f, new GUIContent("Frequência (Peso)"));
            EditorGUILayout.Slider(chanceProp, 0f, 1f, new GUIContent("Chance Individual"));

            // Scale min/max row
            EditorGUILayout.BeginHorizontal();
            EditorGUILayout.LabelField("Escala Mín/Máx", GUILayout.Width(100f));
            minScaleProp.floatValue = Mathf.Max(0.05f, EditorGUILayout.FloatField(minScaleProp.floatValue));
            EditorGUILayout.LabelField("a", GUILayout.Width(12f));
            maxScaleProp.floatValue = Mathf.Max(minScaleProp.floatValue, EditorGUILayout.FloatField(maxScaleProp.floatValue));
            EditorGUILayout.EndHorizontal();

            // Collapsible advanced rules
            string key = $"{listName}_{index}";
            bool isExpanded = expandedEntries.Contains(key);
            bool nextExpanded = EditorGUILayout.Foldout(isExpanded, "Regras avançadas (altura, inclinação, rotação)", true);
            if (nextExpanded != isExpanded)
            {
                if (nextExpanded) expandedEntries.Add(key);
                else expandedEntries.Remove(key);
            }

            if (nextExpanded)
            {
                EditorGUI.indentLevel++;
                EditorGUILayout.PropertyField(labelProp, new GUIContent("Nome/Rótulo"));
                EditorGUILayout.PropertyField(entry.FindPropertyRelative("yOffset"), new GUIContent("Deslocamento Y (m)"));
                EditorGUILayout.PropertyField(entry.FindPropertyRelative("minHeight"), new GUIContent("Altura Mínima"));
                EditorGUILayout.PropertyField(entry.FindPropertyRelative("maxHeight"), new GUIContent("Altura Máxima"));
                EditorGUILayout.PropertyField(entry.FindPropertyRelative("maxSlopeDeg"), new GUIContent("Inclinação Máx (°)"));
                EditorGUILayout.PropertyField(entry.FindPropertyRelative("alignToSlope"), new GUIContent("Alinhar ao Relevo"));
                EditorGUILayout.PropertyField(entry.FindPropertyRelative("rotationMode"), new GUIContent("Modo de Rotação"));
                EditorGUI.indentLevel--;
            }

            EditorGUILayout.EndVertical();
            EditorGUILayout.EndHorizontal();
            EditorGUILayout.EndVertical();
            return false;
        }

        private void DrawProp(string name, string label)
        {
            SerializedProperty prop = serializedObject.FindProperty(name);
            if (prop != null)
                EditorGUILayout.PropertyField(prop, new GUIContent(label), true);
        }

        public static void DrawBanner(string title, string subtitle)
        {
            GUIStyle box = new GUIStyle(EditorStyles.helpBox);
            box.padding = new RectOffset(10, 10, 8, 8);
            EditorGUILayout.BeginVertical(box);
            GUIStyle titleStyle = new GUIStyle(EditorStyles.boldLabel) { fontSize = 13 };
            EditorGUILayout.LabelField(title, titleStyle);
            EditorGUILayout.LabelField(subtitle, EditorStyles.wordWrappedMiniLabel);
            EditorGUILayout.EndVertical();
            EditorGUILayout.Space(4);
        }

        public static void DrawSceneActions(ProceduralTerrainConfig cfg)
        {
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Ações Rápidas na Cena", EditorStyles.boldLabel);

            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Regenerar Terreno na Cena", GUILayout.Height(30)))
            {
                InfiniteTerrainManager mgr = Object.FindFirstObjectByType<InfiniteTerrainManager>();
                if (mgr != null) mgr.RebuildWorld();
                else EditorUtility.DisplayDialog("Aviso", "Nenhum InfiniteTerrainManager encontrado na cena.", "OK");
            }
            if (GUILayout.Button("Seed Aleatória", GUILayout.Height(30), GUILayout.Width(130)))
            {
                Undo.RecordObject(cfg, "Randomize Terrain Seed");
                cfg.seed = Random.Range(100, 999999);
                EditorUtility.SetDirty(cfg);
                InfiniteTerrainManager mgr = Object.FindFirstObjectByType<InfiniteTerrainManager>();
                if (mgr != null) mgr.RebuildWorld();
            }
            EditorGUILayout.EndHorizontal();

            if (GUILayout.Button("Limpar Chunks da Cena", GUILayout.Height(24)))
            {
                InfiniteTerrainManager mgr = Object.FindFirstObjectByType<InfiniteTerrainManager>();
                if (mgr != null) mgr.ClearWorld();
            }
            EditorGUILayout.EndVertical();
        }
    }
}
#endif
`,
  },

  {
    id: 'InfiniteTerrainManagerEditor',
    fileName: 'InfiniteTerrainManagerEditor.cs',
    path: 'Assets/ODMStarter/ProceduralTerrain/Editor/InfiniteTerrainManagerEditor.cs',
    category: 'Terrain',
    status: 'new',
    summary:
      'Inspector customizado para InfiniteTerrainManager: permite editar todas as configurações de árvores, casas, pedras, frequências e texturas diretamente ao selecionar o objeto na Hierarchy.',
    highlights: [
      'Mostra o status ao vivo (chunks, seed, modo de textura e contagem de prefabs)',
      'Embute o editor completo do ODM_TerrainConfig direto dentro do Inspector da cena',
    ],
    generate: () => `#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;

namespace ODMStarter.ProceduralTerrain.Editor
{
    [CustomEditor(typeof(InfiniteTerrainManager))]
    public class InfiniteTerrainManagerEditor : UnityEditor.Editor
    {
        private bool showInlineConfig = true;
        private UnityEditor.Editor cachedConfigEditor;

        private void OnDisable()
        {
            if (cachedConfigEditor != null)
            {
                DestroyImmediate(cachedConfigEditor);
                cachedConfigEditor = null;
            }
        }

        public override void OnInspectorGUI()
        {
            serializedObject.Update();
            InfiniteTerrainManager manager = (InfiniteTerrainManager)target;

            ProceduralTerrainConfigEditor.DrawBanner(
                "Infinite Terrain Manager",
                "Edite abaixo todas as configurações do terreno, prefabs (árvores/casas/pedras) e texturas direto na cena.");

            DrawDefaultInspector();
            serializedObject.ApplyModifiedProperties();

            ProceduralTerrainConfig cfg = manager.Config;
            if (cfg == null)
            {
                EditorGUILayout.HelpBox(
                    "Atribua um ODM_TerrainConfig acima ou rode Tools > ODM > 5. Setup Infinite Procedural Terrain & ESC Menu.",
                    MessageType.Warning);
                return;
            }

            EditorGUILayout.Space(6);
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Resumo Atual", EditorStyles.boldLabel);
            EditorGUILayout.LabelField($"Seed: {cfg.seed}  |  Modo Textura: {cfg.textureMode}  |  Chunks carregados: {manager.LoadedChunkCount}");
            EditorGUILayout.LabelField(
                $"Prefabs -> Árvores: {CountValid(cfg.treePrefabs)}  |  Casas: {CountValid(cfg.housePrefabs)}  |  Pedras: {CountValid(cfg.rockPrefabs)}  |  Gramas: {CountValid(cfg.grassPrefabs)}  |  Props: {CountValid(cfg.propPrefabs)}");

            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Regenerar (Preview)", GUILayout.Height(28)))
                manager.RebuildWorld();
            if (GUILayout.Button("Seed Aleatória", GUILayout.Height(28)))
            {
                Undo.RecordObject(cfg, "Randomize Terrain Seed");
                cfg.seed = Random.Range(100, 999999);
                EditorUtility.SetDirty(cfg);
                manager.RebuildWorld();
            }
            if (GUILayout.Button("Limpar", GUILayout.Height(28), GUILayout.Width(72)))
                manager.ClearWorld();
            EditorGUILayout.EndHorizontal();

            if (GUILayout.Button("Selecionar Asset ODM_TerrainConfig", GUILayout.Height(22)))
                Selection.activeObject = cfg;
            EditorGUILayout.EndVertical();

            EditorGUILayout.Space(6);
            showInlineConfig = EditorGUILayout.Foldout(showInlineConfig, "Editar Todas as Configurações (Árvores, Casas, Pedras & Texturas)", true, EditorStyles.foldoutHeader);
            if (showInlineConfig)
            {
                EditorGUILayout.BeginVertical(EditorStyles.helpBox);
                CreateCachedEditor(cfg, typeof(ProceduralTerrainConfigEditor), ref cachedConfigEditor);
                if (cachedConfigEditor != null)
                    cachedConfigEditor.OnInspectorGUI();
                EditorGUILayout.EndVertical();
            }
        }

        private static int CountValid(SpawnablePrefabEntry[] entries)
        {
            if (entries == null) return 0;
            int count = 0;
            for (int i = 0; i < entries.Length; i++)
            {
                if (entries[i] != null && entries[i].enabled && entries[i].prefab != null)
                    count++;
            }
            return count;
        }
    }
}
#endif
`,
  },

  {
    id: 'PauseMenuController',
    fileName: 'PauseMenuController.cs',
    path: 'Assets/ODMStarter/ProceduralTerrain/Scripts/PauseMenuController.cs',
    category: 'Terrain',
    status: 'new',
    summary:
      'Menu de pausa acessado com ESC: pausa o jogo (Time.timeScale = 0) e permite ajustar Seed, Altura, Escala do Noise, Distância de Chunks, Volume Geral, Regenerar Terreno e Reiniciar Cena.',
    highlights: [
      'Acesso instantâneo via tecla ESC com liberação automática do cursor',
      'Regenera o terreno infinito em tempo real ao alterar seed ou noise',
    ],
    generate: () => `using ODMStarter;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace ODMStarter.ProceduralTerrain
{
    public class PauseMenuController : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private GameObject menuPanel;
        [SerializeField] private InfiniteTerrainManager terrainManager;

        [Header("Tabs")]
        [SerializeField] private GameObject configTabPanel;
        [SerializeField] private GameObject controlsTabPanel;
        [SerializeField] private Image configTabBg;
        [SerializeField] private Image controlsTabBg;

        [Header("Terrain Controls")]
        [SerializeField] private InputField seedInput;
        [SerializeField] private Slider heightSlider;
        [SerializeField] private Slider scaleSlider;
        [SerializeField] private Slider viewDistanceSlider;
        [SerializeField] private Slider volumeSlider;
        [SerializeField] private Text statusText;

        private bool isOpen;
        private readonly Color tabActiveColor = new Color(0.14f, 0.20f, 0.30f, 1f);
        private readonly Color tabInactiveColor = new Color(0.08f, 0.10f, 0.15f, 1f);

        public void Setup(
            GameObject panel,
            InfiniteTerrainManager manager,
            InputField seed,
            Slider height,
            Slider scale,
            Slider viewDist,
            Slider volume,
            Text status)
        {
            menuPanel = panel;
            terrainManager = manager;
            seedInput = seed;
            heightSlider = height;
            scaleSlider = scale;
            viewDistanceSlider = viewDist;
            volumeSlider = volume;
            statusText = status;
        }

        public void SetupTabs(GameObject configPanel, GameObject controlsPanel, Image configBg, Image controlsBg)
        {
            configTabPanel = configPanel;
            controlsTabPanel = controlsPanel;
            configTabBg = configBg;
            controlsTabBg = controlsBg;
            ShowConfigTab();
        }

        public void ShowConfigTab()
        {
            if (configTabPanel != null) configTabPanel.SetActive(true);
            if (controlsTabPanel != null) controlsTabPanel.SetActive(false);
            if (configTabBg != null) configTabBg.color = tabActiveColor;
            if (controlsTabBg != null) controlsTabBg.color = tabInactiveColor;
        }

        public void ShowControlsTab()
        {
            if (configTabPanel != null) configTabPanel.SetActive(false);
            if (controlsTabPanel != null) controlsTabPanel.SetActive(true);
            if (configTabBg != null) configTabBg.color = tabInactiveColor;
            if (controlsTabBg != null) controlsTabBg.color = tabActiveColor;
        }

        private void Awake()
        {
            isOpen = false;
            ODMMenuBridge.IsPauseMenuOpen = false;
            ODMMenuBridge.RegisterManagedUI();
            if (terrainManager == null) terrainManager = FindFirstObjectByType<InfiniteTerrainManager>();
            if (menuPanel != null) menuPanel.SetActive(false);
        }

        private void Start()
        {
            SyncControlsFromConfig();
        }

        private void Update()
        {
            if (Input.GetKeyDown(KeyCode.Escape))
            {
                if (ODMMenuBridge.WasEscapeConsumedThisFrame ||
                    ODMMenuBridge.IsStartMenuOpen)
                {
                    return;
                }
                ODMMenuBridge.ConsumeEscapeThisFrame();
                ToggleMenu();
            }
        }

        private void LateUpdate()
        {
            ODMMenuBridge.TickCursorRelock();
        }

        public void ToggleMenu()
        {
            if (isOpen) ResumeGame();
            else OpenMenu();
        }

        public void OpenMenu()
        {
            if (ODMMenuBridge.IsStartMenuOpen)
                return;
            isOpen = true;
            SyncControlsFromConfig();
            ShowConfigTab();
            if (menuPanel != null) menuPanel.SetActive(true);
            ODMMenuBridge.IsPauseMenuOpen = true;
            ODMMenuBridge.ApplyMenuState();
        }

        public void ResumeGame()
        {
            isOpen = false;
            if (menuPanel != null) menuPanel.SetActive(false);
            ODMMenuBridge.IsPauseMenuOpen = false;
            ODMMenuBridge.ApplyGameplayState();
        }

        public void RandomizeSeedAndRebuild()
        {
            if (seedInput != null)
                seedInput.text = Random.Range(100, 99999).ToString();
            ApplyAndRebuildTerrain();
        }

        public void ApplyAndRebuildTerrain()
        {
            if (volumeSlider != null)
                AudioListener.volume = Mathf.Clamp01(volumeSlider.value);

            if (terrainManager != null && terrainManager.Config != null)
            {
                var cfg = terrainManager.Config;
                if (seedInput != null && int.TryParse(seedInput.text, out int parsedSeed))
                    cfg.seed = parsedSeed;
                if (heightSlider != null)
                    cfg.heightMultiplier = heightSlider.value;
                if (scaleSlider != null)
                    cfg.noiseScale = scaleSlider.value;
                if (viewDistanceSlider != null)
                    cfg.viewDistanceChunks = Mathf.RoundToInt(viewDistanceSlider.value);

                terrainManager.RebuildWorld();

                if (statusText != null)
                    statusText.text = $"Terreno regenerado · Seed {cfg.seed} · Altura {cfg.heightMultiplier:0}m";
            }
        }

        public void RestartScene()
        {
            ODMMenuBridge.ResetAllStates();
            SceneManager.LoadScene(SceneManager.GetActiveScene().buildIndex);
        }

        private void SyncControlsFromConfig()
        {
            if (volumeSlider != null) volumeSlider.value = AudioListener.volume;
            if (terrainManager == null || terrainManager.Config == null) return;
            var cfg = terrainManager.Config;
            if (seedInput != null) seedInput.text = cfg.seed.ToString();
            if (heightSlider != null) heightSlider.value = cfg.heightMultiplier;
            if (scaleSlider != null) scaleSlider.value = cfg.noiseScale;
            if (viewDistanceSlider != null) viewDistanceSlider.value = cfg.viewDistanceChunks;
        }
    }
}
`,
  },

  {
    id: 'ODMProceduralSetupBuilder',
    fileName: 'ODMProceduralSetupBuilder.cs',
    path: 'Assets/ODMStarter/ProceduralTerrain/Editor/ODMProceduralSetupBuilder.cs',
    category: 'Terrain',
    status: 'new',
    summary:
      'Ferramenta de 1 clique (Tools > ODM > 5. Setup Infinite Procedural Terrain & ESC Menu) que cria o ODM_TerrainConfig com 4 texturas de bioma starter (Terra, Grama, Rocha, Neve), prefabs de Casa/Árvore/Rocha já registrados com frequência, InfiniteTerrainManager e o menu de pausa (ESC).',
    highlights: [
      'Gera automaticamente 4 texturas PNG starter (Terra, Grama, Rocha, Neve) prontas para trocar',
      'Já preenche Árvores, Casas e Pedras com SpawnablePrefabEntry pronto para editar no Inspector',
    ],
    generate: () => `#if UNITY_EDITOR
using System.IO;
using UnityEditor;
using UnityEditor.Events;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace ODMStarter.ProceduralTerrain.Editor
{
    public static class ODMProceduralSetupBuilder
    {
        private const string RootDir = "Assets/ODMStarter/ProceduralTerrain";
        private const string PrefabsDir = RootDir + "/Prefabs";
        private const string TexturesDir = RootDir + "/Textures";
        private const string MaterialsDir = "Assets/ODMStarter/Materials";

        [MenuItem("Tools/ODM/3. Setup Infinite Procedural Terrain & ESC Menu", priority = 30)]
        public static void SetupProceduralTerrain() => SetupProceduralTerrainInternal(true);

        public static void SetupProceduralTerrainInternal(bool showDialog)
        {
            EnsureFolders();

            // 1. Create starter placeholder prefabs (replace freely in Inspector!).
            GameObject housePrefab = CreateOrLoadHousePrefab();
            GameObject treePrefab = CreateOrLoadTreePrefab();
            GameObject rockPrefab = CreateOrLoadRockPrefab();

            // 2. Create starter seamless terrain textures (replace freely in Inspector!).
            Texture2D dirtTex = CreateOrLoadStarterTexture("ODM_Dirt_Albedo", new Color(0.55f, 0.45f, 0.33f), new Color(0.42f, 0.33f, 0.23f), 11);
            Texture2D grassTex = CreateOrLoadStarterTexture("ODM_Grass_Albedo", new Color(0.28f, 0.48f, 0.23f), new Color(0.20f, 0.36f, 0.17f), 29);
            Texture2D rockTex = CreateOrLoadStarterTexture("ODM_Rock_Albedo", new Color(0.44f, 0.46f, 0.49f), new Color(0.30f, 0.32f, 0.35f), 47);
            Texture2D snowTex = CreateOrLoadStarterTexture("ODM_Snow_Albedo", new Color(0.89f, 0.92f, 0.95f), new Color(0.75f, 0.80f, 0.86f), 71);

            // 3. Create/Load ProceduralTerrainConfig ScriptableObject.
            string cfgPath = RootDir + "/ODM_TerrainConfig.asset";
            ProceduralTerrainConfig cfg = AssetDatabase.LoadAssetAtPath<ProceduralTerrainConfig>(cfgPath);
            if (cfg == null)
            {
                cfg = ScriptableObject.CreateInstance<ProceduralTerrainConfig>();
                PopulateDefaultConfig(cfg, housePrefab, treePrefab, rockPrefab, dirtTex, grassTex, rockTex, snowTex);
                AssetDatabase.CreateAsset(cfg, cfgPath);
            }
            else
            {
                // Non-destructive backfill if user upgraded from an older config.
                if (cfg.textureLayers == null || cfg.textureLayers.Length == 0)
                    cfg.textureLayers = ProceduralTerrainConfig.CreateDefaultTextureLayers(dirtTex, grassTex, rockTex, snowTex);
                if (cfg.singleBaseTexture == null)
                    cfg.singleBaseTexture = grassTex;
                if (cfg.housePrefabs == null || cfg.housePrefabs.Length == 0)
                    cfg.housePrefabs = new[] { CreateHouseEntry(housePrefab) };
                if (cfg.treePrefabs == null || cfg.treePrefabs.Length == 0)
                    cfg.treePrefabs = new[] { CreateTreeEntry(treePrefab) };
                if (cfg.rockPrefabs == null || cfg.rockPrefabs.Length == 0)
                    cfg.rockPrefabs = new[] { CreateRockEntry(rockPrefab) };
                EditorUtility.SetDirty(cfg);
            }

            // 4. Locate player (optional fallback).
            GameObject player = GameObject.Find("ODM_Player");
            if (player == null && Camera.main != null && Camera.main.transform.parent != null)
                player = Camera.main.transform.parent.gameObject;

            // 5. Create/Update InfiniteTerrainManager in scene.
            InfiniteTerrainManager manager = Object.FindFirstObjectByType<InfiniteTerrainManager>();
            if (manager == null)
            {
                GameObject mgrGO = new GameObject("InfiniteTerrainManager");
                manager = mgrGO.AddComponent<InfiniteTerrainManager>();
                Undo.RegisterCreatedObjectUndo(mgrGO, "Create InfiniteTerrainManager");
            }

            Material terrainMat = GetOrCreateVertexColorMaterial();
            manager.Setup(cfg, player != null ? player.transform : null, terrainMat);
            EditorUtility.SetDirty(manager);

            // 6. Ensure EventSystem and build ESC Pause Menu Canvas.
            EnsureEventSystem();
            BuildPauseMenuCanvas(manager);

            EditorSceneManager.MarkSceneDirty(manager.gameObject.scene);
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            if (showDialog)
            {
                Selection.activeGameObject = manager.gameObject;
                EditorUtility.DisplayDialog(
                    "Terreno Infinito + Inspector Configurados",
                    "InfiniteTerrainManager, 4 texturas de bioma (Terra, Grama, Rocha, Neve), prefabs de Casa/Árvore/Pedra com frequência configurável e o Menu de Pausa (ESC) estão prontos!\\n\\nSelecione InfiniteTerrainManager ou ODM_TerrainConfig para trocar prefabs, frequências e texturas.",
                    "OK");
            }
        }

        private static void PopulateDefaultConfig(
            ProceduralTerrainConfig cfg,
            GameObject housePrefab,
            GameObject treePrefab,
            GameObject rockPrefab,
            Texture2D dirtTex,
            Texture2D grassTex,
            Texture2D rockTex,
            Texture2D snowTex)
        {
            cfg.textureMode = TerrainTextureMode.MultiTextureLayers;
            cfg.singleBaseTexture = grassTex;
            cfg.textureLayers = ProceduralTerrainConfig.CreateDefaultTextureLayers(dirtTex, grassTex, rockTex, snowTex);
            cfg.housePrefabs = new[] { CreateHouseEntry(housePrefab) };
            cfg.treePrefabs = new[] { CreateTreeEntry(treePrefab) };
            cfg.rockPrefabs = new[] { CreateRockEntry(rockPrefab) };
            cfg.propPrefabs = System.Array.Empty<SpawnablePrefabEntry>();
        }

        private static SpawnablePrefabEntry CreateHouseEntry(GameObject prefab)
        {
            return new SpawnablePrefabEntry
            {
                label = "Casa Placeholder",
                enabled = true,
                prefab = prefab,
                frequencyWeight = 60f,
                spawnChance = 0.85f,
                minScale = 0.9f,
                maxScale = 1.15f,
                minHeight = -1f,
                maxHeight = 25f,
                maxSlopeDeg = 18f,
                rotationMode = SpawnRotationMode.Snap90
            };
        }

        private static SpawnablePrefabEntry CreateTreeEntry(GameObject prefab)
        {
            return new SpawnablePrefabEntry
            {
                label = "Árvore Placeholder",
                enabled = true,
                prefab = prefab,
                frequencyWeight = 80f,
                spawnChance = 0.9f,
                minScale = 0.85f,
                maxScale = 1.45f,
                minHeight = -0.5f,
                maxHeight = 22f,
                maxSlopeDeg = 32f,
                rotationMode = SpawnRotationMode.RandomY
            };
        }

        private static SpawnablePrefabEntry CreateRockEntry(GameObject prefab)
        {
            return new SpawnablePrefabEntry
            {
                label = "Pedra Placeholder",
                enabled = true,
                prefab = prefab,
                frequencyWeight = 70f,
                spawnChance = 0.85f,
                minScale = 0.7f,
                maxScale = 1.6f,
                minHeight = -2f,
                maxHeight = 50f,
                maxSlopeDeg = 55f,
                alignToSlope = true,
                rotationMode = SpawnRotationMode.RandomY
            };
        }

        private static Texture2D CreateOrLoadStarterTexture(string name, Color colorA, Color colorB, int seed)
        {
            string path = $"{TexturesDir}/{name}.png";
            Texture2D existing = AssetDatabase.LoadAssetAtPath<Texture2D>(path);
            if (existing != null) return existing;

            int size = 128;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, true);
            Color[] pixels = new Color[size * size];

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float u = x / (float)size;
                    float v = y / (float)size;
                    float n1 = Mathf.PerlinNoise((u * 6f) + seed, (v * 6f) + seed * 0.7f);
                    float n2 = Mathf.PerlinNoise((u * 14f) + seed * 1.9f, (v * 14f) + seed * 1.3f);
                    float grain = NoiseGenerator.Hash01(x, y, seed) * 0.18f;
                    float t = Mathf.Clamp01(n1 * 0.55f + n2 * 0.30f + grain);
                    pixels[y * size + x] = Color.Lerp(colorB, colorA, t);
                }
            }

            tex.SetPixels(pixels);
            tex.Apply();
            File.WriteAllBytes(path, tex.EncodeToPNG());
            Object.DestroyImmediate(tex);

            AssetDatabase.ImportAsset(path, ImportAssetOptions.ForceUpdate);
            TextureImporter importer = AssetImporter.GetAtPath(path) as TextureImporter;
            if (importer != null)
            {
                importer.wrapMode = TextureWrapMode.Repeat;
                importer.filterMode = FilterMode.Bilinear;
                importer.SaveAndReimport();
            }
            return AssetDatabase.LoadAssetAtPath<Texture2D>(path);
        }

        private static GameObject CreateOrLoadHousePrefab()
        {
            string path = PrefabsDir + "/ODM_House_Placeholder.prefab";
            GameObject existing = AssetDatabase.LoadAssetAtPath<GameObject>(path);
            if (existing != null) return existing;

            GameObject root = new GameObject("ODM_House_Placeholder");
            GameObject walls = GameObject.CreatePrimitive(PrimitiveType.Cube);
            walls.name = "Walls";
            walls.transform.SetParent(root.transform, false);
            walls.transform.localPosition = new Vector3(0f, 2.2f, 0f);
            walls.transform.localScale = new Vector3(6.5f, 4.4f, 6f);
            walls.GetComponent<Renderer>().sharedMaterial = GetOrCreateMaterial("ODM_HouseWall", new Color(0.84f, 0.80f, 0.74f));

            GameObject roof = GameObject.CreatePrimitive(PrimitiveType.Cube);
            roof.name = "Roof";
            roof.transform.SetParent(root.transform, false);
            roof.transform.localPosition = new Vector3(0f, 4.8f, 0f);
            roof.transform.localScale = new Vector3(7.2f, 1.1f, 6.8f);
            roof.GetComponent<Renderer>().sharedMaterial = GetOrCreateMaterial("ODM_HouseRoof", new Color(0.62f, 0.23f, 0.19f));

            GameObject saved = PrefabUtility.SaveAsPrefabAsset(root, path);
            Object.DestroyImmediate(root);
            return saved;
        }

        private static GameObject CreateOrLoadTreePrefab()
        {
            string path = PrefabsDir + "/ODM_Tree_Placeholder.prefab";
            GameObject existing = AssetDatabase.LoadAssetAtPath<GameObject>(path);
            if (existing != null) return existing;

            GameObject root = new GameObject("ODM_Tree_Placeholder");
            GameObject trunk = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            trunk.name = "Trunk";
            trunk.transform.SetParent(root.transform, false);
            trunk.transform.localPosition = new Vector3(0f, 1.8f, 0f);
            trunk.transform.localScale = new Vector3(0.6f, 1.8f, 0.6f);
            trunk.GetComponent<Renderer>().sharedMaterial = GetOrCreateMaterial("ODM_TreeTrunk", new Color(0.36f, 0.24f, 0.16f));

            GameObject crown = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            crown.name = "Crown";
            crown.transform.SetParent(root.transform, false);
            crown.transform.localPosition = new Vector3(0f, 4.8f, 0f);
            crown.transform.localScale = new Vector3(3.4f, 4.2f, 3.4f);
            crown.GetComponent<Renderer>().sharedMaterial = GetOrCreateMaterial("ODM_TreeLeaf", new Color(0.18f, 0.42f, 0.26f));

            GameObject saved = PrefabUtility.SaveAsPrefabAsset(root, path);
            Object.DestroyImmediate(root);
            return saved;
        }

        private static GameObject CreateOrLoadRockPrefab()
        {
            string path = PrefabsDir + "/ODM_Rock_Placeholder.prefab";
            GameObject existing = AssetDatabase.LoadAssetAtPath<GameObject>(path);
            if (existing != null) return existing;

            GameObject rock = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            rock.name = "ODM_Rock_Placeholder";
            rock.transform.localScale = new Vector3(2.4f, 1.5f, 2.0f);
            rock.GetComponent<Renderer>().sharedMaterial = GetOrCreateMaterial("ODM_Rock", new Color(0.42f, 0.46f, 0.50f));

            GameObject saved = PrefabUtility.SaveAsPrefabAsset(rock, path);
            Object.DestroyImmediate(rock);
            return saved;
        }

        private static void BuildPauseMenuCanvas(InfiniteTerrainManager manager)
        {
            GameObject old = GameObject.Find("PauseMenu_Canvas");
            if (old != null) Object.DestroyImmediate(old);

            GameObject canvasGO = new GameObject("PauseMenu_Canvas", typeof(RectTransform), typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster));
            Canvas canvas = canvasGO.GetComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 30;
            CanvasScaler scaler = canvasGO.GetComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920, 1080);

            GameObject menuPanel = new GameObject("PauseMenuPanel", typeof(RectTransform), typeof(Image));
            menuPanel.transform.SetParent(canvasGO.transform, false);
            RectTransform mpRT = menuPanel.GetComponent<RectTransform>();
            mpRT.anchorMin = Vector2.zero;
            mpRT.anchorMax = Vector2.one;
            mpRT.offsetMin = Vector2.zero;
            mpRT.offsetMax = Vector2.zero;
            menuPanel.GetComponent<Image>().color = new Color(0.04f, 0.05f, 0.08f, 0.86f);

            GameObject box = new GameObject("MenuBox", typeof(RectTransform), typeof(Image));
            box.transform.SetParent(menuPanel.transform, false);
            RectTransform boxRT = box.GetComponent<RectTransform>();
            boxRT.sizeDelta = new Vector2(700f, 580f);
            box.GetComponent<Image>().color = new Color(0.06f, 0.08f, 0.12f, 1f);

            CreateText(box.transform, "Title", new Vector2(0f, 248f), new Vector2(600f, 38f), "Menu de Configurações (ESC)", 24, TextAnchor.MiddleCenter, Color.white);

            // Tabs: Configurações | Controles
            Button configTabBtn = CreateButton(box.transform, "ConfigTabBtn", new Vector2(-155f, 198f), new Vector2(290f, 38f), new Color(0.14f, 0.20f, 0.30f, 1f), "Configurações & Terreno", Color.white);
            Button controlsTabBtn = CreateButton(box.transform, "ControlsTabBtn", new Vector2(155f, 198f), new Vector2(290f, 38f), new Color(0.08f, 0.10f, 0.15f, 1f), "Controles", Color.white);

            // Tab 1: Config & Terrain
            GameObject configPanel = new GameObject("ConfigTabPanel", typeof(RectTransform));
            configPanel.transform.SetParent(box.transform, false);
            RectTransform cfgRT = configPanel.GetComponent<RectTransform>();
            cfgRT.sizeDelta = new Vector2(660f, 340f);
            cfgRT.anchoredPosition = new Vector2(0f, -6f);

            CreateText(configPanel.transform, "SeedLabel", new Vector2(-150f, 130f), new Vector2(180f, 26f), "Seed:", 16, TextAnchor.MiddleLeft, Color.white);
            InputField seedInput = CreateInputField(configPanel.transform, "SeedInput", new Vector2(60f, 130f), new Vector2(220f, 36f), "4219");

            Slider heightSlider = CreateSliderRow(configPanel.transform, "Altura do Relevo", 74f, 2f, 45f, 16f);
            Slider scaleSlider = CreateSliderRow(configPanel.transform, "Escala do Noise", 20f, 0.004f, 0.06f, 0.018f);
            Slider viewSlider = CreateSliderRow(configPanel.transform, "Distância (Chunks)", -34f, 1f, 4f, 2f);
            viewSlider.wholeNumbers = true;
            Slider volSlider = CreateSliderRow(configPanel.transform, "Volume Geral", -88f, 0f, 1f, 1f);

            Text status = CreateText(configPanel.transform, "Status", new Vector2(0f, -130f), new Vector2(540f, 24f), "Ajuste e clique em Regenerar", 14, TextAnchor.MiddleCenter, new Color(0.38f, 0.85f, 0.56f, 1f));

            Button randBtn = CreateButton(configPanel.transform, "RandomSeedBtn", new Vector2(-150f, -166f), new Vector2(260f, 40f), new Color(0.14f, 0.18f, 0.26f, 1f), "Seed Aleatória", Color.white);
            Button regenBtn = CreateButton(configPanel.transform, "RegenerateBtn", new Vector2(150f, -166f), new Vector2(260f, 40f), new Color(0.06f, 0.73f, 0.51f, 1f), "Regenerar Terreno", new Color(0.05f, 0.06f, 0.08f, 1f));

            // Tab 2: Controls reference (shows what every key does)
            GameObject controlsPanel = new GameObject("ControlsTabPanel", typeof(RectTransform));
            controlsPanel.transform.SetParent(box.transform, false);
            RectTransform ctrlRT = controlsPanel.GetComponent<RectTransform>();
            ctrlRT.sizeDelta = new Vector2(660f, 360f);
            ctrlRT.anchoredPosition = new Vector2(0f, -14f);

            string leftCol =
                "MOVIMENTO & CÂMERA\\n" +
                "WASD — Mover personagem\\n" +
                "Shift — Correr / Gás Boost no ar\\n" +
                "Espaço — Pular / Wall-Kick / Dash no ar\\n" +
                "C / Ctrl — Agachar\\n" +
                "V — Alternar 1ª / 3ª pessoa\\n" +
                "Scroll — Zoom da câmera\\n" +
                "Mouse — Girar câmera";

            string rightCol =
                "EQUIPAMENTO ODM & MENU\\n" +
                "Q — Gancho esquerdo\\n" +
                "E — Gancho direito\\n" +
                "R — Gancho duplo simultâneo\\n" +
                "Shift (no ar) — Impulso de gás\\n" +
                "ESC — Pausar / Configurar terreno";

            CreateText(controlsPanel.transform, "ControlsLeft", new Vector2(-162f, 4f), new Vector2(305f, 336f), leftCol, 14, TextAnchor.UpperLeft, new Color(0.88f, 0.92f, 0.97f, 1f));
            CreateText(controlsPanel.transform, "ControlsRight", new Vector2(162f, 4f), new Vector2(305f, 336f), rightCol, 14, TextAnchor.UpperLeft, new Color(0.88f, 0.92f, 0.97f, 1f));
            controlsPanel.SetActive(false);

            // Footer buttons
            Button restartBtn = CreateButton(box.transform, "RestartBtn", new Vector2(-150f, -242f), new Vector2(260f, 42f), new Color(0.18f, 0.22f, 0.30f, 1f), "Reiniciar Cena", Color.white);
            Button resumeBtn = CreateButton(box.transform, "ResumeBtn", new Vector2(150f, -242f), new Vector2(260f, 42f), new Color(0.96f, 0.62f, 0.04f, 1f), "Continuar (ESC)", new Color(0.05f, 0.06f, 0.08f, 1f));

            PauseMenuController ctrl = canvasGO.AddComponent<PauseMenuController>();
            ctrl.Setup(menuPanel, manager, seedInput, heightSlider, scaleSlider, viewSlider, volSlider, status);
            ctrl.SetupTabs(configPanel, controlsPanel, configTabBtn.GetComponent<Image>(), controlsTabBtn.GetComponent<Image>());

            UnityEventTools.AddPersistentListener(configTabBtn.onClick, ctrl.ShowConfigTab);
            UnityEventTools.AddPersistentListener(controlsTabBtn.onClick, ctrl.ShowControlsTab);
            UnityEventTools.AddPersistentListener(randBtn.onClick, ctrl.RandomizeSeedAndRebuild);
            UnityEventTools.AddPersistentListener(regenBtn.onClick, ctrl.ApplyAndRebuildTerrain);
            UnityEventTools.AddPersistentListener(restartBtn.onClick, ctrl.RestartScene);
            UnityEventTools.AddPersistentListener(resumeBtn.onClick, ctrl.ResumeGame);

            menuPanel.SetActive(false);
        }

        private static Slider CreateSliderRow(Transform parent, string label, float y, float min, float max, float val)
        {
            CreateText(parent, $"{label}_Lbl", new Vector2(-150f, y), new Vector2(200f, 26f), label, 15, TextAnchor.MiddleLeft, Color.white);
            GameObject go = new GameObject($"{label}_Slider", typeof(RectTransform), typeof(Slider));
            go.transform.SetParent(parent, false);
            RectTransform rt = go.GetComponent<RectTransform>();
            rt.anchoredPosition = new Vector2(85f, y);
            rt.sizeDelta = new Vector2(240f, 22f);

            GameObject bg = new GameObject("Background", typeof(RectTransform), typeof(Image));
            bg.transform.SetParent(go.transform, false);
            RectTransform bgRT = bg.GetComponent<RectTransform>();
            bgRT.anchorMin = new Vector2(0f, 0.35f);
            bgRT.anchorMax = new Vector2(1f, 0.65f);
            bgRT.offsetMin = bgRT.offsetMax = Vector2.zero;
            bg.GetComponent<Image>().color = new Color(0.18f, 0.22f, 0.30f, 1f);

            GameObject handle = new GameObject("Handle", typeof(RectTransform), typeof(Image));
            handle.transform.SetParent(go.transform, false);
            handle.GetComponent<RectTransform>().sizeDelta = new Vector2(16f, 22f);
            handle.GetComponent<Image>().color = new Color(0.96f, 0.62f, 0.04f, 1f);

            Slider slider = go.GetComponent<Slider>();
            slider.handleRect = handle.GetComponent<RectTransform>();
            slider.minValue = min;
            slider.maxValue = max;
            slider.value = val;
            return slider;
        }

        private static InputField CreateInputField(Transform parent, string name, Vector2 pos, Vector2 size, string initialText)
        {
            GameObject go = new GameObject(name, typeof(RectTransform), typeof(Image), typeof(InputField));
            go.transform.SetParent(parent, false);
            RectTransform rt = go.GetComponent<RectTransform>();
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            go.GetComponent<Image>().color = new Color(0.04f, 0.05f, 0.08f, 1f);

            Text text = CreateText(go.transform, "Text", Vector2.zero, size - new Vector2(16f, 4f), initialText, 16, TextAnchor.MiddleLeft, Color.white);
            InputField field = go.GetComponent<InputField>();
            field.textComponent = text;
            field.text = initialText;
            return field;
        }

        private static Button CreateButton(Transform parent, string name, Vector2 pos, Vector2 size, Color bgColor, string text, Color textColor)
        {
            GameObject go = new GameObject(name, typeof(RectTransform), typeof(Image), typeof(Button));
            go.transform.SetParent(parent, false);
            RectTransform rt = go.GetComponent<RectTransform>();
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            go.GetComponent<Image>().color = bgColor;
            CreateText(go.transform, "Label", Vector2.zero, size, text, 15, TextAnchor.MiddleCenter, textColor);
            return go.GetComponent<Button>();
        }

        private static Text CreateText(Transform parent, string name, Vector2 pos, Vector2 size, string content, int fontSize, TextAnchor align, Color color)
        {
            GameObject go = new GameObject(name, typeof(RectTransform), typeof(Text));
            go.transform.SetParent(parent, false);
            RectTransform rt = go.GetComponent<RectTransform>();
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            Text text = go.GetComponent<Text>();
            text.text = content;
            text.fontSize = fontSize;
            text.alignment = align;
            text.color = color;
            text.font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            return text;
        }

        private static void EnsureEventSystem()
        {
            if (Object.FindFirstObjectByType<EventSystem>() != null) return;
            GameObject es = new GameObject("EventSystem", typeof(EventSystem), typeof(StandaloneInputModule));
            Undo.RegisterCreatedObjectUndo(es, "Create EventSystem");
        }

        private static Material GetOrCreateVertexColorMaterial()
        {
            string path = $"{MaterialsDir}/ODM_TerrainVertexColor.mat";
            Material existing = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (existing != null) return existing;
            Shader shader = Shader.Find("Universal Render Pipeline/Particles/Simple Lit");
            if (shader == null) shader = Shader.Find("Sprites/Default");
            Material mat = new Material(shader);
            AssetDatabase.CreateAsset(mat, path);
            return mat;
        }

        private static Material GetOrCreateMaterial(string name, Color color)
        {
            string path = $"{MaterialsDir}/{name}.mat";
            Material existing = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (existing != null) return existing;
            Shader shader = Shader.Find("Universal Render Pipeline/Lit");
            if (shader == null) shader = Shader.Find("Standard");
            Material mat = new Material(shader) { color = color };
            AssetDatabase.CreateAsset(mat, path);
            return mat;
        }

        private static void EnsureFolders()
        {
            if (!AssetDatabase.IsValidFolder("Assets/ODMStarter")) AssetDatabase.CreateFolder("Assets", "ODMStarter");
            if (!AssetDatabase.IsValidFolder(RootDir)) AssetDatabase.CreateFolder("Assets/ODMStarter", "ProceduralTerrain");
            if (!AssetDatabase.IsValidFolder(PrefabsDir)) AssetDatabase.CreateFolder(RootDir, "Prefabs");
            if (!AssetDatabase.IsValidFolder(TexturesDir)) AssetDatabase.CreateFolder(RootDir, "Textures");
            if (!AssetDatabase.IsValidFolder(MaterialsDir)) AssetDatabase.CreateFolder("Assets/ODMStarter", "Materials");
        }
    }
}
#endif
`,
  },

  {
    id: 'README_TERRAIN',
    fileName: 'README_TERRAIN.txt',
    path: 'Assets/ODMStarter/ProceduralTerrain/README_TERRAIN.txt',
    category: 'Terrain',
    status: 'new',
    summary:
      'Guia rápido em Português para configurar terreno infinito procedural, prefabs com frequência individual, texturas por camada (Albedo + Normal Map) e o menu de pausa (ESC).',
    highlights: [
      'Configuração em 1 clique via Tools > ODM > 5. Setup Infinite Procedural Terrain & ESC Menu',
      'Edite tudo direto no Inspector do InfiniteTerrainManager ou no ODM_TerrainConfig.asset',
    ],
    generate: () => `TERRENO INFINITO PROCEDURAL (NOISE + SEED + TEXTURAS + PREFABS) — UNITY 6
Pasta: Assets/ODMStarter/ProceduralTerrain/

COMO CONFIGURAR EM 1 CLIQUE NA UNITY
1. Coloque o ODM_Player na cena (via Tools > ODM > 1. Create Configured Player Prefab).
2. No menu superior: Tools > ODM > 5. Setup Infinite Procedural Terrain & ESC Menu.
3. Pronto! O script cria automaticamente:
   - ODM_TerrainConfig.asset (com todas as seções organizadas no Inspector).
   - 4 texturas starter PNG (Terra, Grama, Rocha, Neve) em Textures/.
   - Prefabs placeholder: ODM_House_Placeholder, ODM_Tree_Placeholder, ODM_Rock_Placeholder.
   - InfiniteTerrainManager (com Inspector completo embutido + botão Regenerar/Preview).
   - PauseMenu_Canvas (acessado pela tecla ESC durante o jogo).

COMO SELECIONAR PREFABS E FREQUÊNCIA (ÁRVORES, CASAS, PEDRAS, GRAMAS E PROPS)
1. Selecione InfiniteTerrainManager na Hierarchy (ou ODM_TerrainConfig.asset no Project).
2. Abra qualquer aba:
   - 4. Árvores (Prefabs & Frequência)
   - 5. Casas (Prefabs & Frequência)
   - 6. Pedras (Prefabs & Frequência)
   - 7. Gramas & Vegetação (Prefabs & Frequência)
   - 8. Outros Objetos / Props Extras
3. Em cada aba você encontra a caixa "Adicionar Prefab(s) do seu Projeto":
   - Clique na bolinha do campo "Escolher Prefab" para escolher QUALQUER prefab do seu projeto.
   - Ou arraste 1 ou VÁRIOS prefabs de uma vez na área de arrastar!
   - Use "Limpar Lista (Usar só meus)" para remover os placeholders e ficar só com seus modelos.
4. Em cada cartão de prefab você pode ajustar:
   - Ativar/desativar, trocar o modelo, remover (×)
   - Frequência (Peso), Chance Individual, Escala Mín/Máx
   - Regras avançadas (Y Offset, Altura Mín/Máx, Inclinação Máx, Alinhar ao Relevo e Rotação).

COMO ADICIONAR TEXTURAS DO TERRENO
Na seção "3. Texturas do Terreno", escolha o Modo de Textura:
- MultiTextureLayers (Padrão): usa Unity TerrainLayer + Splatmap automático.
  Arraste Albedo Texture e Normal Map (opcional) para cada camada (Terra, Grama, Rocha, Neve)
  e ajuste Tile Size, Start Height, Blend Range, Min/Max Slope, Smoothness e Metallic!
- SingleTexture: aplica uma textura única (Albedo + Normal + Tiling) na malha leve.
- VertexColors: cores por altura (ultra leve, sem texturas).

Clique em "Regenerar Terreno na Cena" no próprio Inspector para ver o Preview na hora!

CONTROLES DO MENU ESC
- ESC        : Pausar o jogo e abrir/fechar o menu
- Seed       : Digite qualquer número ou clique em "Seed Aleatória"
- Sliders    : Ajuste Altura do Relevo, Escala do Noise, Distância de Chunks e Volume Geral
- Regenerar  : Recria o terreno imediatamente ao redor do jogador
`,
  },
  {
    id: 'ProceduralTextureFactory',
    fileName: 'ProceduralTextureFactory.cs',
    path: 'Assets/ODMStarter/ProceduralTerrain/Scripts/ProceduralTextureFactory.cs',
    category: 'Terrain',
    status: 'new',
    summary:
      'Gera texturas procedurais baseadas em ruído Perlin fBm (grama, terra, pedra, casca de árvore e folhas) com mapa de relevo (normal map) em cache para URP e Built-in.',
    highlights: [
      'Preservado fora do módulo Survival para enriquecer o terreno procedural',
      'Cache estático compartilhado entre materiais do terreno e props',
    ],
    generate: () => `using System.Collections.Generic;
using UnityEngine;

namespace ODMStarter.ProceduralTerrain
{
    public enum ProceduralSurfaceKind
    {
        GrassGround,
        Dirt,
        Stone,
        WoodBark,
        Leaves,
    }

    public static class ProceduralTextureFactory
    {
        private static readonly Dictionary<ProceduralSurfaceKind, Material> MaterialCache =
            new Dictionary<ProceduralSurfaceKind, Material>();

        public static Material GetMaterial(ProceduralSurfaceKind kind)
        {
            if (MaterialCache.TryGetValue(kind, out Material existing) && existing != null)
                return existing;

            Shader shader = Shader.Find("Universal Render Pipeline/Lit");
            if (shader == null) shader = Shader.Find("Standard");
            Material mat = new Material(shader) { name = "ProcMat_" + kind };

            const int size = 128;
            Texture2D albedo = new Texture2D(size, size, TextureFormat.RGBA32, true);
            albedo.wrapMode = TextureWrapMode.Repeat;
            albedo.filterMode = FilterMode.Bilinear;

            float[] heights = new float[size * size];
            Color[] pixels = new Color[size * size];

            for (int y = 0; y < size; y++)
            {
                float v = (float)y / size;
                for (int x = 0; x < size; x++)
                {
                    float u = (float)x / size;
                    SampleSurface(kind, u, v, out Color col, out float h);
                    int i = y * size + x;
                    pixels[i] = col;
                    heights[i] = Mathf.Clamp01(h);
                }
            }

            albedo.SetPixels(pixels);
            albedo.Apply(true);

            Texture2D normal = BuildNormalMap(heights, size, 2.2f);
            if (mat.HasProperty("_BaseMap")) mat.SetTexture("_BaseMap", albedo);
            if (mat.HasProperty("_MainTex")) mat.SetTexture("_MainTex", albedo);
            if (mat.HasProperty("_BumpMap"))
            {
                mat.SetTexture("_BumpMap", normal);
                mat.EnableKeyword("_NORMALMAP");
            }
            if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", 0.14f);
            if (mat.HasProperty("_Glossiness")) mat.SetFloat("_Glossiness", 0.14f);

            MaterialCache[kind] = mat;
            return mat;
        }

        private static float Fbm(float x, float y, int octaves, float seed)
        {
            float sum = 0f, amp = 0.5f, freq = 1f, norm = 0f;
            for (int i = 0; i < octaves; i++)
            {
                sum += Mathf.PerlinNoise(x * freq + seed + i * 17.3f, y * freq + seed * 0.7f + i * 31.7f) * amp;
                norm += amp;
                amp *= 0.5f;
                freq *= 2.02f;
            }
            return norm > 0f ? sum / norm : 0f;
        }

        private static void SampleSurface(ProceduralSurfaceKind kind, float u, float v, out Color col, out float h)
        {
            switch (kind)
            {
                case ProceduralSurfaceKind.Dirt:
                {
                    float n = Fbm(u * 6f, v * 6f, 4, 11f);
                    col = new Color(0.32f + n * 0.22f, 0.21f + n * 0.16f, 0.12f + n * 0.09f);
                    h = 0.25f + n * 0.65f;
                    break;
                }
                case ProceduralSurfaceKind.Stone:
                {
                    float n = Fbm(u * 6f, v * 6f, 4, 57f);
                    float b = Mathf.Clamp01(0.36f + n * 0.32f);
                    col = new Color(b, b + 0.02f, b + 0.05f);
                    h = 0.2f + n * 0.6f;
                    break;
                }
                case ProceduralSurfaceKind.WoodBark:
                {
                    float ridge = Fbm(u * 16f, v * 3f, 4, 97f);
                    float groove = Mathf.Sin(u * Mathf.PI * 14f + ridge * 3.5f) * 0.5f + 0.5f;
                    col = new Color(0.24f + groove * 0.18f, 0.15f + groove * 0.12f, 0.09f + groove * 0.06f);
                    h = 0.15f + groove * 0.55f + ridge * 0.3f;
                    break;
                }
                case ProceduralSurfaceKind.Leaves:
                {
                    float n = Fbm(u * 10f, v * 10f, 4, 151f);
                    col = new Color(0.12f + n * 0.18f, 0.30f + n * 0.30f, 0.14f + n * 0.15f);
                    h = 0.2f + n * 0.75f;
                    break;
                }
                default:
                {
                    float n = Fbm(u * 8f, v * 8f, 4, 173f);
                    col = new Color(0.22f + n * 0.18f, 0.38f + n * 0.25f, 0.18f + n * 0.12f);
                    h = 0.25f + n * 0.65f;
                    break;
                }
            }
        }

        private static Texture2D BuildNormalMap(float[] heights, int size, float strength)
        {
            Texture2D normal = new Texture2D(size, size, TextureFormat.RGBA32, true, true);
            normal.wrapMode = TextureWrapMode.Repeat;
            Color[] cols = new Color[size * size];
            for (int y = 0; y < size; y++)
            {
                int ym = (y - 1 + size) % size;
                int yp = (y + 1) % size;
                for (int x = 0; x < size; x++)
                {
                    int xm = (x - 1 + size) % size;
                    int xp = (x + 1) % size;
                    float dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
                    float dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
                    Vector3 n = new Vector3(-dx, -dy, 1f).normalized;
                    cols[y * size + x] = new Color(n.x * 0.5f + 0.5f, n.y * 0.5f + 0.5f, n.z * 0.5f + 0.5f, 1f);
                }
            }
            normal.SetPixels(cols);
            normal.Apply(true);
            return normal;
        }
    }
}
`,
  },
];
