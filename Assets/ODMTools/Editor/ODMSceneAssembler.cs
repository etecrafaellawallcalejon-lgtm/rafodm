#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.SceneManagement;

namespace ODMTools.Editor
{
    public enum VillageLayoutPreset
    {
        Shiganshina_District,
        Training_Plaza,
        Compact_Outpost
    }

    public enum LightingMoodPreset
    {
        Clear_Afternoon,
        Golden_Hour,
        Overcast_Battle
    }

    public class SceneAssemblyPlacement
    {
        public string prefabName;
        public string role; // Building, Landmark, Wall, Prop
        public GameObject prefab;
        public Vector3 position;
        public float yawDegrees;
    }

    public class SceneAssemblyPlan
    {
        public VillageLayoutPreset layoutPreset;
        public LightingMoodPreset lightingPreset;
        public string selectedCharacterName = "Eren";
        public float arenaRadius = 110f;
        public float streetWidth = 14f;
        public float plazaRadius = 20f;
        public Vector3 playerSpawnPosition = new Vector3(0f, 0.1f, -12f);
        public List<SceneAssemblyPlacement> placements = new List<SceneAssemblyPlacement>();
        public int buildingCount;
        public int wallCount;
        public int propCount;
        public List<string> warnings = new List<string>();
    }

    /// <summary>
    /// Montador completo de cena jogável para Unity 6 usando exclusivamente os assets reais
    /// (Eren/Mikasa/Levi/Erwin c/ ODM, construções multi-submesh e Great_Wall_01).
    /// Garante aterramento exato (sem construções flutuando/enterradas), ruas abertas,
    /// superfícies Hookable e confirmação antes de substituir grupos existentes.
    /// </summary>
    public static class ODMSceneAssembler
    {
        public const string VillageGroupName = "Environment_Village";
        public const string GroundName = "Village_Ground";

        public static SceneAssemblyPlan BuildAssemblyPlan(
            ODMProjectProfile profile,
            VillageLayoutPreset layoutPreset,
            LightingMoodPreset lightingPreset,
            string selectedCharacterName)
        {
            SceneAssemblyPlan plan = new SceneAssemblyPlan
            {
                layoutPreset = layoutPreset,
                lightingPreset = lightingPreset,
                selectedCharacterName = string.IsNullOrEmpty(selectedCharacterName) ? "Eren" : selectedCharacterName
            };

            Dictionary<string, GameObject> envPrefabs = LoadGeneratedEnvironmentPrefabs(profile);
            if (envPrefabs.Count == 0)
            {
                plan.warnings.Add(
                    "Nenhum prefab ambiental encontrado em " + profile.environmentPrefabsFolder +
                    ". Use 'Visual Asset Integration' ou deixe o Scene Assembly gerá-los automaticamente.");
                return plan;
            }

            switch (layoutPreset)
            {
                case VillageLayoutPreset.Shiganshina_District:
                    plan.arenaRadius = 115f;
                    plan.streetWidth = 14f;
                    plan.plazaRadius = 20f;
                    PopulateDistrictLayout(plan, envPrefabs);
                    break;
                case VillageLayoutPreset.Training_Plaza:
                    plan.arenaRadius = 85f;
                    plan.streetWidth = 16f;
                    plan.plazaRadius = 26f;
                    PopulateTrainingPlazaLayout(plan, envPrefabs);
                    break;
                case VillageLayoutPreset.Compact_Outpost:
                    plan.arenaRadius = 65f;
                    plan.streetWidth = 12f;
                    plan.plazaRadius = 16f;
                    PopulateCompactOutpostLayout(plan, envPrefabs);
                    break;
            }

            // Adiciona muralhas Great_Wall_01 no perímetro se o prefab real existir
            if (TryFindPrefab(envPrefabs, "Great_Wall_01", out GameObject wallPrefab))
            {
                float dist = plan.arenaRadius + 18f;
                Vector3[] wallPositions =
                {
                    new Vector3(0f, 0f, dist),
                    new Vector3(0f, 0f, -dist),
                    new Vector3(dist, 0f, 0f),
                    new Vector3(-dist, 0f, 0f)
                };
                float[] wallYaws = { 90f, 270f, 0f, 180f };

                for (int i = 0; i < wallPositions.Length; i++)
                {
                    plan.placements.Add(new SceneAssemblyPlacement
                    {
                        prefabName = wallPrefab.name,
                        role = "Wall",
                        prefab = wallPrefab,
                        position = wallPositions[i],
                        yawDegrees = wallYaws[i]
                    });
                    plan.wallCount++;
                }
            }
            else
            {
                plan.warnings.Add("Prefab 'Env_Great_Wall_01' não encontrado — muralha perimetral não adicionada.");
            }

            plan.playerSpawnPosition = new Vector3(0f, 0.1f, -Mathf.Min(12f, plan.plazaRadius * 0.6f));
            return plan;
        }

        private static void PopulateDistrictLayout(SceneAssemblyPlan plan, Dictionary<string, GameObject> envPrefabs)
        {
            string[] villagePool = { "dom", "bakery", "smith", "warehouse", "barrack", "ironworks", "marketpace", "sawmill", "quarry" };
            int[] ringOffsetsX = { -32, -58, 32, 58 };
            int[] ringOffsetsZ = { -32, -58, 32, 58 };
            int idx = 0;

            foreach (int x in ringOffsetsX)
            {
                foreach (int z in ringOffsetsZ)
                {
                    // Mantém corredores abertos (ruas X=0 e Z=0 + praça central)
                    if (Mathf.Abs(x) < plan.streetWidth && Mathf.Abs(z) < plan.arenaRadius) continue;
                    if (Mathf.Abs(z) < plan.streetWidth && Mathf.Abs(x) < plan.arenaRadius) continue;
                    if (new Vector2(x, z).magnitude < plan.plazaRadius) continue;

                    string key = villagePool[idx % villagePool.Length];
                    idx++;
                    if (!TryFindPrefab(envPrefabs, key, out GameObject p)) continue;

                    float yaw = Mathf.Abs(x) > Mathf.Abs(z) ? (x > 0 ? -90f : 90f) : (z > 0 ? 180f : 0f);
                    plan.placements.Add(new SceneAssemblyPlacement
                    {
                        prefabName = p.name,
                        role = "Building",
                        prefab = p,
                        position = new Vector3(x, 0f, z),
                        yawDegrees = yaw
                    });
                    plan.buildingCount++;
                }
            }

            // Marco visual (Windmill) fora da praça central
            if (TryFindPrefab(envPrefabs, "windmill", out GameObject windmill))
            {
                plan.placements.Add(new SceneAssemblyPlacement
                {
                    prefabName = windmill.name,
                    role = "Landmark",
                    prefab = windmill,
                    position = new Vector3(26f, 0f, 76f),
                    yawDegrees = 200f
                });
                plan.buildingCount++;
            }

            // Elemento decorativo opcional (fan / detale.006)
            if (TryFindPrefab(envPrefabs, "detale.006", out GameObject detale))
            {
                plan.placements.Add(new SceneAssemblyPlacement
                {
                    prefabName = detale.name,
                    role = "Prop",
                    prefab = detale,
                    position = new Vector3(-24f, 0f, 24f),
                    yawDegrees = 45f
                });
                plan.propCount++;
            }
        }

        private static void PopulateTrainingPlazaLayout(SceneAssemblyPlan plan, Dictionary<string, GameObject> envPrefabs)
        {
            string[] ringKeys = { "barrack", "warehouse", "dom", "smith", "barrack", "warehouse", "bakery", "dom" };
            float radius = 44f;
            for (int i = 0; i < ringKeys.Length; i++)
            {
                if (!TryFindPrefab(envPrefabs, ringKeys[i], out GameObject p)) continue;
                float angleDeg = i * (360f / ringKeys.Length);
                float rad = angleDeg * Mathf.Deg2Rad;
                Vector3 pos = new Vector3(Mathf.Cos(rad) * radius, 0f, Mathf.Sin(rad) * radius);
                plan.placements.Add(new SceneAssemblyPlacement
                {
                    prefabName = p.name,
                    role = "Building",
                    prefab = p,
                    position = pos,
                    yawDegrees = -angleDeg - 90f
                });
                plan.buildingCount++;
            }
        }

        private static void PopulateCompactOutpostLayout(SceneAssemblyPlan plan, Dictionary<string, GameObject> envPrefabs)
        {
            string[] keys = { "barrack", "warehouse", "dom", "smith", "bakery", "marketpace" };
            Vector3[] positions =
            {
                new Vector3(-24f, 0f, 22f),
                new Vector3(24f, 0f, 22f),
                new Vector3(-26f, 0f, -18f),
                new Vector3(26f, 0f, -18f),
                new Vector3(-42f, 0f, 4f),
                new Vector3(42f, 0f, 4f)
            };
            for (int i = 0; i < keys.Length; i++)
            {
                if (!TryFindPrefab(envPrefabs, keys[i], out GameObject p)) continue;
                plan.placements.Add(new SceneAssemblyPlacement
                {
                    prefabName = p.name,
                    role = "Building",
                    prefab = p,
                    position = positions[i],
                    yawDegrees = positions[i].x < 0 ? 90f : -90f
                });
                plan.buildingCount++;
            }
        }

        /// <summary>
        /// Monta efetivamente a vila, personagem, iluminação, câmera e organização na cena ativa.
        /// Pede confirmação antes de substituir grupos existentes.
        /// </summary>
        public static bool ExecuteSceneAssembly(
            ODMProjectProfile profile,
            SceneAssemblyPlan plan,
            VisualIntegrationPlan visualPlan,
            bool ensureGroundPlane,
            bool configureLighting,
            bool spawnPlayer,
            out List<string> log)
        {
            log = new List<string>();
            if (profile == null || plan == null) return false;

            Scene scene = SceneManager.GetActiveScene();
            if (!scene.IsValid())
            {
                log.Add("ERRO: Nenhuma cena ativa válida.");
                return false;
            }

            // Confirmação antes de operação destrutiva em grupo existente
            GameObject existingVillage = FindRootObject(scene, VillageGroupName);
            if (existingVillage != null)
            {
                bool confirmed = EditorUtility.DisplayDialog(
                    "Substituir Vila Existente?",
                    $"Já existe um grupo '{VillageGroupName}' na cena '{scene.name}'.\n\n" +
                    "Deseja removê-lo e gerar uma nova montagem da vila?",
                    "Substituir",
                    "Cancelar");
                if (!confirmed)
                {
                    log.Add("Operação cancelada pelo usuário.");
                    return false;
                }
                Undo.DestroyObjectImmediate(existingVillage);
            }

            int hookableLayer = ODMAssetCatalog.EnsureLayerExists(profile.hookableLayerName);

            // 1. Garante piso/terreno para aterramento e colisão
            if (ensureGroundPlane)
            {
                EnsureGroundSurface(scene, plan.arenaRadius + 160f, profile, log);
            }
            Physics.SyncTransforms();

            // 2. Cria grupo da vila e instancia prefabs reais sem flutuar/enterrar
            GameObject villageRoot = new GameObject(VillageGroupName);
            Undo.RegisterCreatedObjectUndo(villageRoot, "Create Village Assembly");

            int placedCount = 0;
            int hookableCount = 0;
            List<Bounds> occupiedBounds = new List<Bounds>();

            try
            {
                for (int i = 0; i < plan.placements.Count; i++)
                {
                    SceneAssemblyPlacement pl = plan.placements[i];
                    if (pl.prefab == null) continue;

                    EditorUtility.DisplayProgressBar(
                        "Scene Assembly",
                        $"Posicionando ({i + 1}/{plan.placements.Count}): {pl.prefabName}",
                        (float)i / Mathf.Max(1, plan.placements.Count));

                    GameObject instance = (GameObject)PrefabUtility.InstantiatePrefab(pl.prefab, villageRoot.transform);
                    if (instance == null)
                        instance = UnityEngine.Object.Instantiate(pl.prefab, villageRoot.transform);

                    instance.transform.position = pl.position;
                    instance.transform.rotation = Quaternion.Euler(0f, pl.yawDegrees, 0f);

                    // Snap exato no chão (Terrain ou Collider existente)
                    float groundY = SampleGroundHeight(pl.position);
                    SnapObjectBottomToY(instance, groundY);

                    // Evita sobreposição acidental entre construções
                    if (pl.role == "Building" && TryCalculateBounds(instance, out Bounds b))
                    {
                        b.Expand(new Vector3(-1f, 0f, -1f));
                        if (occupiedBounds.Any(other => other.Intersects(b)))
                        {
                            log.Add($"[PULADO] Sobreposição evitada em '{pl.prefabName}' ({pl.position}).");
                            UnityEngine.Object.DestroyImmediate(instance);
                            continue;
                        }
                        occupiedBounds.Add(b);
                    }

                    if (hookableLayer >= 0 && (pl.role == "Building" || pl.role == "Wall" || pl.role == "Landmark"))
                    {
                        SetLayerRecursive(instance, hookableLayer);
                        hookableCount++;
                    }

                    placedCount++;
                }
            }
            finally
            {
                EditorUtility.ClearProgressBar();
            }

            log.Add($"Vila montada: {placedCount} estrutura(s) posicionada(s), {hookableCount} marcada(s) como Hookable.");

            // 3. Iluminação e aparência
            if (configureLighting)
            {
                ConfigureSceneLightingAndLook(scene, plan.lightingPreset, plan.arenaRadius, log);
            }

            // 4. Personagem principal jogável + Câmera
            if (spawnPlayer)
            {
                PlaceOrUpdatePlayableCharacter(scene, profile, plan, visualPlan, log);
            }

            // 5. Organiza hierarquia da cena
            ODMEnvironmentAutomation.OrganizeActiveSceneHierarchy(out List<string> orgLog);
            log.AddRange(orgLog);

            EditorSceneManager.MarkSceneDirty(scene);
            return true;
        }

        public static void ConfigureSceneLightingAndLook(
            Scene scene,
            LightingMoodPreset mood,
            float arenaRadius,
            List<string> log)
        {
            GameObject lightingRoot = FindRootObject(scene, "Lighting");
            if (lightingRoot == null)
            {
                lightingRoot = new GameObject("Lighting");
                Undo.RegisterCreatedObjectUndo(lightingRoot, "Create Lighting Group");
            }

            // Directional Light
            Light sun = UnityEngine.Object.FindObjectsByType<Light>(FindObjectsSortMode.None)
                .FirstOrDefault(l => l.type == LightType.Directional);
            if (sun == null)
            {
                GameObject sunGO = new GameObject("Directional Light (Sun)");
                sunGO.transform.SetParent(lightingRoot.transform, false);
                sun = sunGO.AddComponent<Light>();
                sun.type = LightType.Directional;
            }

            Color sunColor;
            float sunIntensity;
            Vector3 sunEuler;
            Color skyColor;
            Color equatorColor;
            Color groundColor;
            Color fogColor;
            float fogDensity;

            switch (mood)
            {
                case LightingMoodPreset.Golden_Hour:
                    sunColor = new Color(1.0f, 0.78f, 0.56f);
                    sunIntensity = 1.35f;
                    sunEuler = new Vector3(18f, -38f, 0f);
                    skyColor = new Color(0.58f, 0.48f, 0.44f);
                    equatorColor = new Color(0.76f, 0.56f, 0.42f);
                    groundColor = new Color(0.24f, 0.20f, 0.16f);
                    fogColor = new Color(0.84f, 0.68f, 0.54f);
                    fogDensity = 0.0028f;
                    break;
                case LightingMoodPreset.Overcast_Battle:
                    sunColor = new Color(0.82f, 0.87f, 0.94f);
                    sunIntensity = 0.95f;
                    sunEuler = new Vector3(52f, -24f, 0f);
                    skyColor = new Color(0.45f, 0.50f, 0.56f);
                    equatorColor = new Color(0.40f, 0.43f, 0.47f);
                    groundColor = new Color(0.18f, 0.19f, 0.20f);
                    fogColor = new Color(0.56f, 0.60f, 0.64f);
                    fogDensity = 0.0042f;
                    break;
                default: // Clear_Afternoon
                    sunColor = new Color(1.0f, 0.95f, 0.86f);
                    sunIntensity = 1.25f;
                    sunEuler = new Vector3(44f, -34f, 0f);
                    skyColor = new Color(0.48f, 0.66f, 0.88f);
                    equatorColor = new Color(0.68f, 0.72f, 0.75f);
                    groundColor = new Color(0.25f, 0.23f, 0.19f);
                    fogColor = new Color(0.74f, 0.81f, 0.89f);
                    fogDensity = 0.0018f;
                    break;
            }

            sun.color = sunColor;
            sun.intensity = sunIntensity;
            sun.shadows = LightShadows.Soft;
            sun.shadowStrength = 0.85f;
            sun.shadowBias = 0.03f;
            sun.shadowNormalBias = 0.35f;
            sun.transform.rotation = Quaternion.Euler(sunEuler);

            // Ambiente + Névoa
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = skyColor;
            RenderSettings.ambientEquatorColor = equatorColor;
            RenderSettings.ambientGroundColor = groundColor;
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogColor = fogColor;
            RenderSettings.fogDensity = fogDensity;

            // Reflection Probe cobrindo a vila
            ReflectionProbe probe = lightingRoot.GetComponentInChildren<ReflectionProbe>();
            if (probe == null)
            {
                GameObject probeGO = new GameObject("Village_ReflectionProbe");
                probeGO.transform.SetParent(lightingRoot.transform, false);
                probe = probeGO.AddComponent<ReflectionProbe>();
            }
            probe.transform.position = new Vector3(0f, 18f, 0f);
            probe.size = new Vector3(arenaRadius * 2.2f, 90f, arenaRadius * 2.2f);
            probe.mode = ReflectionProbeMode.Realtime;
            probe.refreshMode = ReflectionProbeRefreshMode.OnAwake;
            probe.resolution = 256;

            // Pós-processamento opcional via reflexão (não exige pacote URP/HDRP para compilar!)
            TryEnableCameraPostProcessing(log);
            TryCreateGlobalVolume(lightingRoot.transform, log);

            // Qualidade de sombras para escala ODM
            QualitySettings.shadowDistance = Mathf.Max(QualitySettings.shadowDistance, 140f);
            log.Add($"Iluminação '{mood}' configurada (Directional Light, Ambient Trilight, Fog, ReflectionProbe e sombras).");
        }

        private static void TryEnableCameraPostProcessing(List<string> log)
        {
            Camera mainCam = Camera.main;
            if (mainCam == null) return;
            mainCam.allowHDR = true;
            mainCam.farClipPlane = Mathf.Max(mainCam.farClipPlane, 1500f);

            Type urpDataType = ODMAssetCatalog.FindComponentType("UniversalAdditionalCameraData", "UnityEngine.Rendering.Universal");
            if (urpDataType != null)
            {
                Component data = mainCam.GetComponent(urpDataType);
                if (data == null) data = mainCam.gameObject.AddComponent(urpDataType);
                SerializedObject so = new SerializedObject(data);
                SerializedProperty pp = so.FindProperty("m_RenderPostProcessing");
                if (pp != null)
                {
                    pp.boolValue = true;
                    so.ApplyModifiedProperties();
                    log.Add("Post-Processing ativado na MainCamera (URP).");
                }
            }
        }

        private static void TryCreateGlobalVolume(Transform lightingRoot, List<string> log)
        {
            Type volumeType = ODMAssetCatalog.FindComponentType("Volume", "UnityEngine.Rendering");
            if (volumeType == null) return;

            if (UnityEngine.Object.FindFirstObjectByType(volumeType) != null) return;

            GameObject volGO = new GameObject("Global Volume");
            volGO.transform.SetParent(lightingRoot, false);
            Component vol = volGO.AddComponent(volumeType);
            SerializedObject so = new SerializedObject(vol);
            SerializedProperty isGlobal = so.FindProperty("m_IsGlobal");
            if (isGlobal != null) isGlobal.boolValue = true;
            so.ApplyModifiedProperties();
            log.Add("Global Volume criado (adicione um VolumeProfile para Bloom/ACES/AO no Inspector).");
        }

        private static void PlaceOrUpdatePlayableCharacter(
            Scene scene,
            ODMProjectProfile profile,
            SceneAssemblyPlan plan,
            VisualIntegrationPlan visualPlan,
            List<string> log)
        {
            string prefabPath = $"{profile.characterPrefabsFolder}/ODM_{plan.selectedCharacterName}.prefab";
            GameObject playerPrefab = AssetDatabase.LoadAssetAtPath<GameObject>(prefabPath);

            if (playerPrefab == null && visualPlan != null)
            {
                VisualCharacterPlanItem charPlan = visualPlan.characters
                    .FirstOrDefault(c => string.Equals(c.characterName, plan.selectedCharacterName, StringComparison.OrdinalIgnoreCase));
                if (charPlan != null)
                {
                    playerPrefab = ODMVisualIntegrationEngine.BuildStandaloneCharacterFromPlan(profile, charPlan, out List<string> cLog);
                    log.AddRange(cLog);
                }
            }

            if (playerPrefab == null)
            {
                log.Add($"[AVISO] Prefab do personagem '{plan.selectedCharacterName}' não encontrado em {prefabPath}.");
                return;
            }

            // Evita duplicar Player existente na cena
            GameObject existingPlayer = scene.GetRootGameObjects()
                .FirstOrDefault(go => go.CompareTag(profile.playerTag) || go.name.StartsWith("ODM_", StringComparison.Ordinal));

            if (existingPlayer != null)
            {
                existingPlayer.transform.position = new Vector3(
                    plan.playerSpawnPosition.x,
                    SampleGroundHeight(plan.playerSpawnPosition) + 0.05f,
                    plan.playerSpawnPosition.z);
                existingPlayer.transform.rotation = Quaternion.identity;
                log.Add($"Player existente reposicionado no início da avenida central: {existingPlayer.transform.position}");
                return;
            }

            GameObject instance = (GameObject)PrefabUtility.InstantiatePrefab(playerPrefab);
            if (instance == null) instance = UnityEngine.Object.Instantiate(playerPrefab);
            Undo.RegisterCreatedObjectUndo(instance, "Spawn ODM Player");

            float groundY = SampleGroundHeight(plan.playerSpawnPosition);
            instance.transform.position = new Vector3(plan.playerSpawnPosition.x, groundY + 0.05f, plan.playerSpawnPosition.z);
            instance.transform.rotation = Quaternion.identity;
            Selection.activeGameObject = instance;
            log.Add($"Personagem '{instance.name}' posicionado na praça central ({instance.transform.position}).");
        }

        private static void EnsureGroundSurface(Scene scene, float size, ODMProjectProfile profile, List<string> log)
        {
            if (Terrain.activeTerrain != null) return;
            if (FindRootObject(scene, GroundName) != null) return;

            // Verifica se já existe algum collider grande no nível Y=0
            Collider[] existingCols = UnityEngine.Object.FindObjectsByType<Collider>(FindObjectsSortMode.None);
            if (existingCols.Any(c => c.bounds.size.x > 60f && c.bounds.size.z > 60f && c.bounds.min.y < 1f))
                return;

            GameObject ground = GameObject.CreatePrimitive(PrimitiveType.Plane);
            ground.name = GroundName;
            ground.transform.position = Vector3.zero;
            ground.transform.localScale = new Vector3(size / 10f, 1f, size / 10f);

            MeshRenderer mr = ground.GetComponent<MeshRenderer>();
            Material groundMat = AssetDatabase.LoadAssetAtPath<Material>($"{profile.materialsFolder}/Environment/Mat_plaster.mat")
                              ?? AssetDatabase.LoadAssetAtPath<Material>($"{profile.materialsFolder}/Environment/Mat_bricks.mat");
            if (groundMat != null && mr != null)
                mr.sharedMaterial = groundMat;

            Undo.RegisterCreatedObjectUndo(ground, "Create Ground Surface");
            log.Add($"Piso base '{GroundName}' criado ({size:F0}x{size:F0}m) para aterramento e colisão.");
        }

        private static float SampleGroundHeight(Vector3 pos)
        {
            if (Terrain.activeTerrain != null)
                return Terrain.activeTerrain.SampleHeight(pos) + Terrain.activeTerrain.transform.position.y;

            if (Physics.Raycast(pos + Vector3.up * 80f, Vector3.down, out RaycastHit hit, 160f, ~0, QueryTriggerInteraction.Ignore))
                return hit.point.y;

            return 0f;
        }

        private static void SnapObjectBottomToY(GameObject go, float targetY)
        {
            if (!TryCalculateBounds(go, out Bounds b)) return;
            float deltaY = targetY - b.min.y;
            go.transform.position += new Vector3(0f, deltaY, 0f);
        }

        private static bool TryCalculateBounds(GameObject go, out Bounds bounds)
        {
            bounds = new Bounds();
            bool hasAny = false;
            foreach (Renderer r in go.GetComponentsInChildren<Renderer>(true))
            {
                if (r is LineRenderer || r is TrailRenderer || r is ParticleSystemRenderer) continue;
                if (!hasAny) { bounds = r.bounds; hasAny = true; }
                else bounds.Encapsulate(r.bounds);
            }
            return hasAny;
        }

        private static void SetLayerRecursive(GameObject go, int layer)
        {
            foreach (Transform t in go.GetComponentsInChildren<Transform>(true))
                t.gameObject.layer = layer;
        }

        private static GameObject FindRootObject(Scene scene, string name)
        {
            return scene.GetRootGameObjects()
                .FirstOrDefault(g => string.Equals(g.name, name, StringComparison.OrdinalIgnoreCase));
        }

        private static Dictionary<string, GameObject> LoadGeneratedEnvironmentPrefabs(ODMProjectProfile profile)
        {
            Dictionary<string, GameObject> dict = new Dictionary<string, GameObject>(StringComparer.OrdinalIgnoreCase);
            if (!AssetDatabase.IsValidFolder(profile.environmentPrefabsFolder))
                return dict;

            string[] guids = AssetDatabase.FindAssets("t:Prefab", new[] { profile.environmentPrefabsFolder });
            foreach (string guid in guids)
            {
                string path = AssetDatabase.GUIDToAssetPath(guid);
                GameObject go = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                if (go != null && !dict.ContainsKey(go.name))
                    dict[go.name] = go;
            }
            return dict;
        }

        private static bool TryFindPrefab(Dictionary<string, GameObject> dict, string keyword, out GameObject prefab)
        {
            foreach (var kv in dict)
            {
                if (kv.Key.IndexOf(keyword, StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    prefab = kv.Value;
                    return true;
                }
            }
            prefab = null;
            return false;
        }
    }
}
#endif
