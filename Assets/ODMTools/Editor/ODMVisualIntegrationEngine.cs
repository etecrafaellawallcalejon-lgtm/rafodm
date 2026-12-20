#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace ODMTools.Editor
{
    public class VisualMeshPlanItem
    {
        public Mesh mesh;
        public string assetPath;
        public string meshName;
        public string category;
        public int vertexCount;
        public int subMeshCount;
        public Vector3 rawSize;
        public bool hasNormals;
        public bool hasUV;
        public bool isCentimeterScale;
        public float recommendedScale = 1f;
        public Vector3 recommendedEuler = Vector3.zero;
        public bool addCollider = true;
        public bool isHookable = true;
        public bool addDistanceCullLod;
        public string[] plannedMaterialKeys = Array.Empty<string>();
        public string warningNote = "";
    }

    public class VisualCharacterPlanItem
    {
        public string characterName; // eren, mikasa, levi, erwin
        public string textureVariantSuffix;
        public GameObject sourcePrefab;
        public int rendererCount;
        public int odmPartCount;
        public int bladePartCount;
        public bool hasLeftTip;
        public bool hasRightTip;
        public bool hasCamFollow;
        public bool hasMixamoRig;
        public List<string> odmPartNames = new List<string>();
        public string statusNote = "";
    }

    public class VisualIntegrationPlan
    {
        public DateTime generatedAt;
        public RenderPipelineMode pipeline;
        public List<MaterialTextureSet> textureSets = new List<MaterialTextureSet>();
        public List<VisualMeshPlanItem> environmentMeshes = new List<VisualMeshPlanItem>();
        public List<VisualMeshPlanItem> odmAndCharacterMeshes = new List<VisualMeshPlanItem>();
        public List<VisualCharacterPlanItem> characters = new List<VisualCharacterPlanItem>();
        public List<string> missingAssetWarnings = new List<string>();
    }

    /// <summary>
    /// Motor real de integração visual: analisa submeshes, dimensões de texturas, escala real (cm vs m),
    /// equipamentos ODM e os 4 personagens presentes em player.prefab (eren, mikasa, levi, erwin).
    /// Gera um plano de pré-visualização antes de gravar qualquer arquivo.
    /// </summary>
    public static class ODMVisualIntegrationEngine
    {
        private static readonly string[] KnownCharacterContainerNames = { "eren", "mikasa", "levi", "erwin" };

        private static readonly string[] KnownODMKeywords =
        {
            "26_odm base",
            "26_odm gas tank",
            "26_odm handles",
            "24_odm holders",
            "24_odm base",
            "24_odm nut",
            "5_+odm blade",
            "26_blade left",
            "26_blade right",
            "24_blade left",
            "24_blade right"
        };

        public static VisualIntegrationPlan BuildPreviewPlan(ODMProjectProfile profile, ODMAssetSnapshot snapshot)
        {
            if (snapshot == null)
                snapshot = ODMAssetCatalog.ScanProject();

            VisualIntegrationPlan plan = new VisualIntegrationPlan
            {
                generatedAt = DateTime.UtcNow,
                pipeline = ODMMaterialAutomation.ResolvePipeline(profile),
                textureSets = ODMMaterialAutomation.DiscoverTextureSets(snapshot)
            };

            // 1. Analisa todos os meshes ambientais e de personagem/ODM
            foreach (MeshEntry entry in snapshot.meshes)
            {
                if (entry.mesh == null) continue;
                if (entry.category == "Combined") continue;

                Mesh m = entry.mesh;
                Vector3 rawSize = m.bounds.size;
                float maxDim = Mathf.Max(rawSize.x, Mathf.Max(rawSize.y, rawSize.z));
                bool isCm = maxDim > 0.0001f && maxDim < 0.5f;

                EnvironmentPrefabRule rule = FindRule(profile, entry.meshName);
                float recScale = 1f;
                Vector3 recEuler = Vector3.zero;
                string[] matKeys = Array.Empty<string>();
                string warning = "";

                if (rule != null)
                {
                    recEuler = rule.eulerOffset;
                    if (isCm && profile.autoScaleCentimeterBuildings && rule.targetRealSizeMeters > 0.1f)
                    {
                        float refAxis = Mathf.Max(rawSize.x, Mathf.Max(rawSize.y, rawSize.z));
                        recScale = rule.targetRealSizeMeters / Mathf.Max(0.0001f, refAxis);
                    }
                    else
                    {
                        recScale = Mathf.Max(0.01f, rule.uniformScale);
                    }
                    matKeys = BuildSubmeshKeys(m.subMeshCount, rule.submeshMaterialKeys, entry.meshName);
                }
                else if (entry.category == "Building" || entry.category == "Wall" || entry.category == "Prop")
                {
                    if (isCm)
                        warning = "Escala em centímetros detectada (<0.5m) sem regra dedicada.";
                    matKeys = BuildSubmeshKeys(m.subMeshCount, null, entry.meshName);
                }

                if (!m.HasVertexAttribute(UnityEngine.Rendering.VertexAttribute.Normal))
                    warning += (warning.Length > 0 ? " | " : "") + "Sem normais";
                if (!m.HasVertexAttribute(UnityEngine.Rendering.VertexAttribute.TexCoord0))
                    warning += (warning.Length > 0 ? " | " : "") + "Sem UV0";

                VisualMeshPlanItem item = new VisualMeshPlanItem
                {
                    mesh = m,
                    assetPath = entry.assetPath,
                    meshName = entry.meshName,
                    category = entry.category,
                    vertexCount = m.vertexCount,
                    subMeshCount = m.subMeshCount,
                    rawSize = rawSize,
                    hasNormals = m.HasVertexAttribute(UnityEngine.Rendering.VertexAttribute.Normal),
                    hasUV = m.HasVertexAttribute(UnityEngine.Rendering.VertexAttribute.TexCoord0),
                    isCentimeterScale = isCm,
                    recommendedScale = recScale * (profile != null ? profile.environmentGlobalScale : 1f),
                    recommendedEuler = recEuler,
                    addCollider = rule != null ? rule.addMeshCollider : (entry.category == "Building" || entry.category == "Wall"),
                    isHookable = rule != null ? rule.isHookable : (entry.category == "Building" || entry.category == "Wall"),
                    addDistanceCullLod = rule != null && rule.addDistanceCullLodGroup,
                    plannedMaterialKeys = matKeys,
                    warningNote = warning
                };

                if (entry.category == "Building" || entry.category == "Wall" || entry.category == "Prop")
                {
                    if (!string.Equals(entry.meshName, "Cube", StringComparison.OrdinalIgnoreCase) &&
                        !entry.meshName.StartsWith("Cube_", StringComparison.OrdinalIgnoreCase))
                        plan.environmentMeshes.Add(item);
                }
                else if (entry.category == "Character" || entry.category == "ODM")
                {
                    plan.odmAndCharacterMeshes.Add(item);
                }
            }

            // 2. Descobre os 4 personagens reais dentro de player.prefab (eren, mikasa, levi, erwin)
            DiscoverCharactersInPlayerPrefab(plan);

            // 3. Reporta explicitamente meshes de Titãs/assets ausentes (ex.: .meta órfãos)
            foreach (string meta in snapshot.orphanedMetaPaths)
            {
                if (meta.IndexOf("Titan", StringComparison.OrdinalIgnoreCase) >= 0)
                    plan.missingAssetWarnings.Add($"Mesh de Titã ausente (apenas .meta encontrado): {meta}");
                else
                    plan.missingAssetWarnings.Add($".meta sem asset correspondente: {meta}");
            }

            foreach (PrefabEntry p in snapshot.prefabs)
            {
                if (p.category == "Titan" && p.rendererCount > 0)
                {
                    SkinnedMeshRenderer smr = p.prefab != null ? p.prefab.GetComponentInChildren<SkinnedMeshRenderer>(true) : null;
                    if (smr != null && smr.sharedMesh == null)
                        plan.missingAssetWarnings.Add($"Prefab '{p.prefabName}' está com SkinnedMeshRenderer sem mesh ({p.assetPath}).");
                }
            }

            foreach (string lfs in snapshot.lfsPointerPaths)
                plan.missingAssetWarnings.Add($"Ponteiro Git LFS não baixado: {lfs}");

            return plan;
        }

        private static void DiscoverCharactersInPlayerPrefab(VisualIntegrationPlan plan)
        {
            string[] guids = AssetDatabase.FindAssets("player t:Prefab", new[] { "Assets" });
            GameObject playerPrefab = null;
            foreach (string guid in guids)
            {
                string path = AssetDatabase.GUIDToAssetPath(guid);
                if (path.Contains("/ODM_Generated/")) continue;
                GameObject go = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                if (go != null && string.Equals(go.name, "player", StringComparison.OrdinalIgnoreCase))
                {
                    playerPrefab = go;
                    break;
                }
            }

            if (playerPrefab == null)
            {
                plan.missingAssetWarnings.Add("Prefab fonte 'player.prefab' não encontrado em Assets/.");
                return;
            }

            Transform[] all = playerPrefab.GetComponentsInChildren<Transform>(true);
            HashSet<string> foundNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            for (int i = 0; i < KnownCharacterContainerNames.Length; i++)
            {
                string cName = KnownCharacterContainerNames[i];
                Transform root = all.FirstOrDefault(t =>
                    string.Equals(t.name, cName, StringComparison.OrdinalIgnoreCase) &&
                    t.GetComponentsInChildren<Renderer>(true).Length > 0);

                if (root == null || !foundNames.Add(cName)) continue;

                Renderer[] renderers = root.GetComponentsInChildren<Renderer>(true);
                Transform[] sub = root.GetComponentsInChildren<Transform>(true);

                List<string> odmParts = new List<string>();
                int blades = 0;
                foreach (Renderer r in renderers)
                {
                    string rn = r.gameObject.name.ToLowerInvariant();
                    if (KnownODMKeywords.Any(k => rn.Contains(k)))
                    {
                        odmParts.Add(r.gameObject.name);
                        if (rn.Contains("blade")) blades++;
                    }
                }

                string variantSuffix = cName == "eren" ? "" : (cName == "mikasa" ? "_0" : (cName == "levi" ? "_1" : ""));

                plan.characters.Add(new VisualCharacterPlanItem
                {
                    characterName = char.ToUpperInvariant(cName[0]) + cName.Substring(1),
                    textureVariantSuffix = variantSuffix,
                    sourcePrefab = playerPrefab,
                    rendererCount = renderers.Length,
                    odmPartCount = odmParts.Count,
                    bladePartCount = blades,
                    hasLeftTip = sub.Any(t => t.name.Equals("l_tip", StringComparison.OrdinalIgnoreCase)),
                    hasRightTip = sub.Any(t => t.name.Equals("r_tip", StringComparison.OrdinalIgnoreCase)),
                    hasCamFollow = sub.Any(t => t.name.Equals("camFollow", StringComparison.OrdinalIgnoreCase)),
                    hasMixamoRig = sub.Any(t => t.name.StartsWith("mixamorig:Hips", StringComparison.OrdinalIgnoreCase)),
                    odmPartNames = odmParts,
                    statusNote = odmParts.Count > 0
                        ? $"ODM real detectado ({odmParts.Count} peças, {blades} lâminas/suportes)"
                        : "Nenhuma peça ODM encontrada na sub-hierarquia"
                });
            }

            if (plan.characters.Count == 0)
            {
                plan.missingAssetWarnings.Add("Os containers 'eren', 'mikasa', 'levi' ou 'erwin' não foram encontrados dentro de player.prefab.");
            }
        }

        public static List<GameObject> BuildEnvironmentPrefabsFromPlan(
            ODMProjectProfile profile,
            VisualIntegrationPlan plan,
            out List<string> log)
        {
            log = new List<string>();
            List<GameObject> created = new List<GameObject>();
            if (profile == null || plan == null) return created;

            ODMAssetCatalog.EnsureFolderPath(profile.environmentPrefabsFolder);
            int hookableLayer = ODMAssetCatalog.EnsureLayerExists(profile.hookableLayerName);

            try
            {
                for (int i = 0; i < plan.environmentMeshes.Count; i++)
                {
                    VisualMeshPlanItem item = plan.environmentMeshes[i];
                    if (item.mesh == null) continue;

                    EditorUtility.DisplayProgressBar(
                        "Visual Asset Integration",
                        $"Montando prefab multi-submesh ({i + 1}/{plan.environmentMeshes.Count}): {item.meshName}",
                        (float)i / Mathf.Max(1, plan.environmentMeshes.Count));

                    string folder = $"{profile.environmentPrefabsFolder}/{item.category}";
                    ODMAssetCatalog.EnsureFolderPath(folder);

                    GameObject root = new GameObject("Env_" + Sanitize(item.meshName));
                    GameObject visual = new GameObject("Mesh_" + Sanitize(item.meshName));
                    visual.transform.SetParent(root.transform, false);
                    visual.transform.localRotation = Quaternion.Euler(item.recommendedEuler);
                    visual.transform.localScale = Vector3.one * Mathf.Max(0.01f, item.recommendedScale);

                    MeshFilter mf = visual.AddComponent<MeshFilter>();
                    mf.sharedMesh = item.mesh;

                    MeshRenderer mr = visual.AddComponent<MeshRenderer>();
                    Material[] mats = BuildSubmeshMaterialArray(item.mesh.subMeshCount, item.plannedMaterialKeys, profile, out int missingMats);
                    mr.sharedMaterials = mats;
                    if (missingMats > 0)
                        log.Add($"[AVISO] {item.meshName}: {missingMats}/{item.mesh.subMeshCount} submeshes sem material gerado ainda.");

                    // Alinha base vertical da construção com Y=0 do prefab raiz
                    AlignBottomToZero(root.transform, visual.transform, mr);

                    if (item.addCollider)
                    {
                        MeshCollider mc = visual.AddComponent<MeshCollider>();
                        mc.sharedMesh = item.mesh;
                        mc.convex = false;
                    }

                    if (item.isHookable && hookableLayer >= 0)
                    {
                        root.layer = hookableLayer;
                        visual.layer = hookableLayer;
                    }

                    if (profile.markBuildingsStatic)
                    {
                        StaticEditorFlags flags = StaticEditorFlags.BatchingStatic | StaticEditorFlags.ContributeGI |
                                                  StaticEditorFlags.OccludeeStatic | StaticEditorFlags.OccluderStatic;
                        GameObjectUtility.SetStaticEditorFlags(root, flags);
                        GameObjectUtility.SetStaticEditorFlags(visual, flags);
                    }

                    // Adiciona LODGroup apenas para culling por distância (sem inventar meshes low-poly falsos)
                    if (item.addDistanceCullLod)
                    {
                        LODGroup lod = root.AddComponent<LODGroup>();
                        LOD[] lods = new[]
                        {
                            new LOD(0.015f, new Renderer[] { mr })
                        };
                        lod.SetLODs(lods);
                        lod.RecalculateBounds();
                    }

                    string savePath = $"{folder}/Env_{Sanitize(item.meshName)}.prefab";
                    GameObject saved = PrefabUtility.SaveAsPrefabAsset(root, savePath);
                    UnityEngine.Object.DestroyImmediate(root);

                    if (saved != null)
                    {
                        created.Add(saved);
                        log.Add($"[OK] {savePath} | subMeshes={item.subMeshCount} | scale={item.recommendedScale:F2} | euler={item.recommendedEuler}");
                    }
                }
            }
            finally
            {
                EditorUtility.ClearProgressBar();
            }

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            return created;
        }

        /// <summary>
        /// Extrai e configura um personagem real específico (Eren, Mikasa, Levi ou Erwin)
        /// de dentro de player.prefab, mantendo o ODM Gear real, resetando a posição raiz
        /// e conectando todos os scripts existentes sem duplicar componentes.
        /// </summary>
        public static GameObject BuildStandaloneCharacterFromPlan(
            ODMProjectProfile profile,
            VisualCharacterPlanItem charPlan,
            out List<string> log)
        {
            CharacterBindingConfig cfg = profile != null && charPlan != null
                ? profile.GetCharacterConfig(charPlan.characterName)
                : null;
            return BuildStandaloneCharacterFromConfig(profile, cfg, charPlan, out log);
        }

        public static GameObject BuildStandaloneCharacterFromConfig(
            ODMProjectProfile profile,
            CharacterBindingConfig charConfig,
            VisualCharacterPlanItem charPlan,
            out List<string> log)
        {
            log = new List<string>();
            if (profile == null)
            {
                log.Add("ODMProjectProfile nulo.");
                return null;
            }

            if (charConfig == null && charPlan != null)
                charConfig = profile.GetCharacterConfig(charPlan.characterName);

            GameObject sourcePrefab = charConfig != null && charConfig.sourcePrefab != null
                ? charConfig.sourcePrefab
                : (charPlan != null ? charPlan.sourcePrefab : null);

            if (sourcePrefab == null)
            {
                string[] guids = AssetDatabase.FindAssets("player t:Prefab", new[] { "Assets" });
                foreach (string guid in guids)
                {
                    string path = AssetDatabase.GUIDToAssetPath(guid);
                    if (path.Contains("/ODM_Generated/")) continue;
                    GameObject candidate = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                    if (candidate != null && string.Equals(candidate.name, "player", StringComparison.OrdinalIgnoreCase))
                    {
                        sourcePrefab = candidate;
                        break;
                    }
                }
            }

            if (sourcePrefab == null)
            {
                log.Add("ERRO: player.prefab não encontrado. Arraste o prefab fonte em 'Source Prefab'.");
                return null;
            }

            string charName = charConfig != null && !string.IsNullOrWhiteSpace(charConfig.characterName)
                ? charConfig.characterName.Trim()
                : (charPlan != null ? charPlan.characterName : "Eren");
            float targetHeight = charConfig != null && charConfig.targetHeightMeters > 0.3f
                ? charConfig.targetHeightMeters
                : profile.characterTargetHeight;

            if (charConfig != null)
                ODMMaterialAutomation.AutoPopulateCharacterTextures(charConfig, null, overwriteExisting: false);

            ODMAssetCatalog.EnsureFolderPath(profile.characterPrefabsFolder);
            ODMAssetCatalog.EnsureTagExists(profile.playerTag);
            int playerLayer = ODMAssetCatalog.EnsureLayerExists(profile.playerLayerName);
            int hookableLayer = ODMAssetCatalog.EnsureLayerExists(profile.hookableLayerName);

            LineRenderer cablePrefab = ODMCharacterPrefabTool.EnsureCablePrefab(profile, log);

            GameObject tempSource = (GameObject)PrefabUtility.InstantiatePrefab(sourcePrefab);
            if (tempSource == null) tempSource = UnityEngine.Object.Instantiate(sourcePrefab);
            PrefabUtility.UnpackPrefabInstance(tempSource, PrefabUnpackMode.Completely, InteractionMode.AutomatedAction);

            // Isola o personagem desejado (ex.: eren, mikasa, levi, erwin) mantendo suas peças de ODM e âncoras
            Transform targetChar = tempSource.GetComponentsInChildren<Transform>(true)
                .FirstOrDefault(t =>
                    string.Equals(t.name, charName, StringComparison.OrdinalIgnoreCase) &&
                    t.GetComponentsInChildren<Renderer>(true).Length > 0);

            if (targetChar == null)
            {
                UnityEngine.Object.DestroyImmediate(tempSource);
                log.Add($"ERRO: Container '{charName}' não encontrado dentro de player.prefab.");
                return null;
            }

            GameObject root = new GameObject($"ODM_{charName}");
            root.tag = profile.playerTag;
            if (playerLayer >= 0) root.layer = playerLayer;
            root.transform.position = Vector3.zero;
            root.transform.rotation = Quaternion.identity;

            // Move o container real do personagem para a nova raiz limpa (sem (-222, 2.68, -152))
            targetChar.SetParent(root.transform, false);
            targetChar.localPosition = Vector3.zero;
            targetChar.localRotation = Quaternion.identity;
            targetChar.gameObject.SetActive(true);
            targetChar.gameObject.name = "CharacterModel_" + charName;

            UnityEngine.Object.DestroyImmediate(tempSource);

            if (profile.removeMissingScriptsOnConfigure)
            {
                int removed = ODMCharacterPrefabTool.RemoveMissingScriptsRecursive(targetChar.gameObject);
                if (removed > 0) log.Add($"Removidos {removed} Missing Scripts do modelo {charName}.");
            }

            // Remove físicas internas duplicadas e componentes Legacy Animation que brigam com o Mecanim Animator
            foreach (CharacterController dupCC in targetChar.GetComponentsInChildren<CharacterController>(true))
                UnityEngine.Object.DestroyImmediate(dupCC);
            foreach (Rigidbody dupRb in targetChar.GetComponentsInChildren<Rigidbody>(true))
                UnityEngine.Object.DestroyImmediate(dupRb);
            int removedLegacyAnims = 0;
            foreach (Animation legacyAnim in targetChar.GetComponentsInChildren<Animation>(true))
            {
                UnityEngine.Object.DestroyImmediate(legacyAnim);
                removedLegacyAnims++;
            }
            if (removedLegacyAnims > 0)
                log.Add($"Removido(s) {removedLegacyAnims} componente(s) Legacy Animation conflitante(s) em {charName}.");

            // Aplica materiais PBR humanos reais (com RepeatWrapping e Double-Sided conforme CharacterBindingConfig)
            int assigned;
            if (charConfig != null)
            {
                assigned = ODMMaterialAutomation.AutoAssignMaterialsFromCharacterConfig(
                    targetChar.gameObject, profile, charConfig, onlyMissing: false);
            }
            else
            {
                string suffix = charPlan != null ? charPlan.textureVariantSuffix : "";
                assigned = ODMMaterialAutomation.AutoAssignMaterialsToHierarchy(
                    targetChar.gameObject, profile, suffix, onlyMissing: false);
            }
            AssetDatabase.SaveAssets();
            log.Add($"Materiais PBR humanos aplicados em {charName} (personagem + ODM): {assigned} renderer(s).");

            // Evita culling acidental dos membros animados
            foreach (SkinnedMeshRenderer smr in targetChar.GetComponentsInChildren<SkinnedMeshRenderer>(true))
                smr.updateWhenOffscreen = true;

            // Fixa peças rígidas e SkinnedMeshRenderers de osso único aos ossos Mixamo corretos (0 partes soltas!)
            if (charConfig == null || charConfig.autoBindSingleBoneSMR)
            {
                int bound = BindRigidPartsToMixamoBones(targetChar, charConfig, log);
                log.Add($"Peças rígidas/single-bone vinculadas aos ossos Mixamo: {bound}.");
            }

            // Normaliza altura real configurada no personagem (Eren 1.70, Mikasa 1.68, Levi 1.62, Erwin 1.78)
            NormalizeBottomAndHeight(targetChar, targetHeight, log);

            // Configura CharacterController na raiz
            CharacterController cc = root.AddComponent<CharacterController>();
            cc.height = Mathf.Clamp(targetHeight, 1.4f, 2.2f);
            cc.radius = Mathf.Clamp(targetHeight * 0.2f, 0.25f, 0.45f);
            cc.center = new Vector3(0f, cc.height * 0.5f, 0f);
            cc.slopeLimit = 45f;
            cc.stepOffset = 0.35f;
            cc.skinWidth = 0.06f;

            // Conecta âncoras reais (l_tip, r_tip, l_nozzle, r_nozzle em mixamorig:Hips, eyeAnchor em Head)
            Transform[] children = targetChar.GetComponentsInChildren<Transform>(true);
            Transform hipsBone = FindTransform(children, "mixamorig:Hips");
            // CRÍTICO: os .anim Mixamo animam o caminho relativo 'mixamorig:Hips/...', então o Animator
            // precisa ficar no PAI DIRETO de mixamorig:Hips (ex.: player/eren/eren), não no container externo!
            Transform rigRoot = (hipsBone != null && hipsBone.parent != null) ? hipsBone.parent : targetChar;
            rigRoot.gameObject.SetActive(true);

            Transform leftTip = FindTransform(children, "l_tip") ?? CreateFallbackAnchor(hipsBone != null ? hipsBone : root.transform, "LeftHookOrigin", new Vector3(-0.23f, -0.15f, 0.22f));
            Transform rightTip = FindTransform(children, "r_tip") ?? CreateFallbackAnchor(hipsBone != null ? hipsBone : root.transform, "RightHookOrigin", new Vector3(0.23f, -0.15f, 0.22f));
            Transform eyeAnchor = FindTransform(children, "mixamorig:Head") ?? FindTransform(children, "camFollow") ?? CreateFallbackAnchor(root.transform, "FirstPersonAnchor", new Vector3(0f, cc.height * 0.9f, 0.08f));

            if (charConfig == null || charConfig.createGasNozzleAnchors)
            {
                Transform nozzleParent = hipsBone != null ? hipsBone : root.transform;
                if (FindTransform(children, "l_nozzle") == null)
                    CreateFallbackAnchor(nozzleParent, "l_nozzle", new Vector3(-0.18f, -0.19f, -0.55f));
                if (FindTransform(children, "r_nozzle") == null)
                    CreateFallbackAnchor(nozzleParent, "r_nozzle", new Vector3(0.18f, -0.19f, -0.55f));
            }

            // Câmera principal
            GameObject camObj = new GameObject("PlayerCamera");
            camObj.tag = "MainCamera";
            camObj.transform.SetParent(root.transform, false);
            camObj.transform.localPosition = new Vector3(0f, cc.height + 0.8f, -3.5f);
            Camera cam = camObj.AddComponent<Camera>();
            cam.nearClipPlane = 0.05f;
            cam.farClipPlane = 1200f;
            camObj.AddComponent<AudioListener>();

            // Animator exatamente no rigRoot (pai direto de mixamorig:Hips)
            Animator animator = rigRoot.GetComponent<Animator>();
            if (animator == null)
            {
                // Remove qualquer Animator mal-posicionado em ancestrais do rigRoot
                foreach (Animator extraAnim in targetChar.GetComponentsInChildren<Animator>(true))
                {
                    if (extraAnim.transform != rigRoot)
                        UnityEngine.Object.DestroyImmediate(extraAnim);
                }
                animator = rigRoot.gameObject.AddComponent<Animator>();
            }
            animator.applyRootMotion = profile.applyRootMotion;
            animator.updateMode = AnimatorUpdateMode.Normal;
            animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
            RuntimeAnimatorController chosenRac = charConfig != null && charConfig.animatorController != null
                ? charConfig.animatorController
                : profile.primaryPlayerController;
            if (chosenRac != null)
            {
                animator.runtimeAnimatorController = chosenRac;
                log.Add($"Animator conectado em '{rigRoot.name}' (pai direto de mixamorig:Hips) com controller '{chosenRac.name}'.");
            }
            if (charConfig != null && charConfig.avatar != null)
                animator.avatar = charConfig.avatar;

            // Conecta ODMCharacterAnimationBridge (máquina de estados + hotkeys F/G/X + impacto em queda)
            ODMCharacterAnimationBridge animBridge = root.GetComponent<ODMCharacterAnimationBridge>();
            if (animBridge == null) animBridge = root.AddComponent<ODMCharacterAnimationBridge>();
            animBridge.Configure(profile, animator, cc);

            // Conecta helper visual leve (sem interferir na física ou no Animator)
            ODMVisualRigHelper visualHelper = root.GetComponent<ODMVisualRigHelper>();
            if (visualHelper == null) visualHelper = root.AddComponent<ODMVisualRigHelper>();
            visualHelper.SetReferences(
                targetChar,
                leftTip,
                rightTip,
                FindTransform(children, "l_blade"),
                FindTransform(children, "r_blade"),
                FindTransform(children, "26_ODM Gas tank_0.3_16_16"));
            if (charConfig != null)
            {
                SerializedObject vhSO = new SerializedObject(visualHelper);
                SerializedProperty pEn = vhSO.FindProperty("enableFlightLean");
                SerializedProperty pPitch = vhSO.FindProperty("maxPitchLean");
                SerializedProperty pRoll = vhSO.FindProperty("maxRollLean");
                SerializedProperty pSmooth = vhSO.FindProperty("leanSmoothSpeed");
                if (pEn != null) pEn.boolValue = charConfig.enableFlightLean;
                if (pPitch != null) pPitch.floatValue = charConfig.maxPitchLean;
                if (pRoll != null) pRoll.floatValue = charConfig.maxRollLean;
                if (pSmooth != null) pSmooth.floatValue = charConfig.leanSmoothSpeed;
                vhSO.ApplyModifiedPropertiesWithoutUndo();
            }

            // Conecta scripts existentes sem duplicar
            Component movement = EnsureScript(root, "PlayerMovement", log);
            Component playerCam = EnsureScript(camObj, "PlayerCamera", log);
            Component odm = EnsureScript(root, "ODMController", log);
            Component gas = EnsureScript(root, "ODMGasSystem", log);
            Component health = EnsureScript(root, "PlayerHealth", log);
            Component animCtrl = EnsureScript(root, "AnimationController", log);
            Component audioFb = EnsureScript(root, "ODMAudioFeedback", log);
            Component vfxCtrl = EnsureScript(root, "ODMVFXController", log);

            int collisionMask = ~(1 << 2);
            if (playerLayer >= 0) collisionMask &= ~(1 << playerLayer);

            SetRef(movement, "cameraTransform", camObj.transform);
            SetRef(playerCam, "target", root.transform);
            SetRef(playerCam, "firstPersonAnchor", eyeAnchor);
            SetMask(playerCam, "collisionMask", collisionMask);

            SetRef(odm, "playerMovement", movement);
            SetRef(odm, "playerCamera", playerCam);
            SetRef(odm, "gasSystem", gas);
            SetMask(odm, "hookableLayers", hookableLayer >= 0 ? (1 << hookableLayer) : collisionMask);

            if (odm != null)
            {
                SerializedObject so = new SerializedObject(odm);
                WireHook(so.FindProperty("leftHook"), leftTip, cablePrefab);
                WireHook(so.FindProperty("rightHook"), rightTip, cablePrefab);
                so.ApplyModifiedPropertiesWithoutUndo();
            }

            SetRef(animCtrl, "animator", animator);
            SetRef(animCtrl, "movement", movement);
            SetRef(animCtrl, "odmController", odm);
            SetRef(animCtrl, "gasSystem", gas);
            SetRef(health, "playerMovement", movement);
            SetRef(health, "odmController", odm);
            SetRef(audioFb, "odmController", odm);
            SetRef(audioFb, "playerMovement", movement);
            SetRef(audioFb, "gasSystem", gas);
            SetRef(vfxCtrl, "odmController", odm);
            SetRef(vfxCtrl, "playerMovement", movement);
            SetRef(vfxCtrl, "gasSystem", gas);

            string savePath = $"{profile.characterPrefabsFolder}/ODM_{charName}.prefab";
            GameObject saved = PrefabUtility.SaveAsPrefabAsset(root, savePath);
            UnityEngine.Object.DestroyImmediate(root);

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            int odmCount = charPlan != null ? charPlan.odmPartCount : 0;
            log.Add($"[OK] Prefab individual criado: {savePath} ({odmCount} peças ODM reais integradas).");
            return saved;
        }

        /// <summary>
        /// Reparenta partes rígidas (espadas, tanques, suportes ODM, cabelos, pupilas, colares/cachecol)
        /// para seus ossos Mixamo correspondentes garantindo 0 peças soltas durante animações.
        /// </summary>
        public static int BindRigidPartsToMixamoBones(Transform characterRoot, CharacterBindingConfig cfg, List<string> log)
        {
            if (characterRoot == null) return 0;
            Transform[] all = characterRoot.GetComponentsInChildren<Transform>(true);
            Transform head = FindTransform(all, "mixamorig:Head");
            Transform neck = FindTransform(all, "mixamorig:Neck");
            Transform hips = FindTransform(all, "mixamorig:Hips");
            Transform leftHand = FindTransform(all, "mixamorig:LeftHand");
            Transform rightHand = FindTransform(all, "mixamorig:RightHand");

            bool doHead = cfg == null || cfg.attachRigidHeadParts;
            bool doNeck = cfg == null || cfg.attachNeckParts;
            bool doBlades = cfg == null || cfg.attachHandBlades;
            bool doHipODM = cfg == null || cfg.attachHipODMParts;

            int boundCount = 0;
            Renderer[] renderers = characterRoot.GetComponentsInChildren<Renderer>(true);
            foreach (Renderer r in renderers)
            {
                if (r is LineRenderer || r is TrailRenderer || r is ParticleSystemRenderer) continue;

                bool isSingleBoneSMR = false;
                if (r is SkinnedMeshRenderer smr)
                {
                    if (smr.sharedMesh == null) continue;
                    // SMR sem pesos de skin (4 bone weights por vértice ausentes) = peça rígida!
                    isSingleBoneSMR = !smr.sharedMesh.HasVertexAttribute(UnityEngine.Rendering.VertexAttribute.BlendWeight);
                    if (!isSingleBoneSMR) continue;
                }

                string gn = r.gameObject.name.ToLowerInvariant();
                Transform targetBone = null;

                if (doBlades && gn.Contains("blade left")) targetBone = leftHand;
                else if (doBlades && gn.Contains("blade right")) targetBone = rightHand;
                else if (doHead && (gn.Contains("hair") || gn.Contains("bang") || gn.Contains("pupil") ||
                                    gn.Contains("eye") || gn.Contains("eyebrow") || gn.Contains("teeth") ||
                                    gn.Contains("cheek") || gn.Contains("face")))
                    targetBone = head;
                else if (doNeck && (gn.Contains("necklace") || gn.Contains("ascot") || gn.Contains("scarf")))
                    targetBone = neck;
                else if (doHipODM && (gn.Contains("holders") || gn.Contains("gas tank") ||
                                      gn.Contains("+odm blade") || gn.Contains("odm nut") ||
                                      gn.Contains("odm handles") || gn.Contains("odm base wires") ||
                                      gn.Contains("plate") || gn.Contains("buckle")))
                    targetBone = hips;
                else if (isSingleBoneSMR)
                    targetBone = hips;

                if (targetBone != null && r.transform.parent != targetBone && !r.transform.IsChildOf(targetBone))
                {
                    r.transform.SetParent(targetBone, true); // preserva posição/rotação exata no mundo!
                    boundCount++;
                }
            }
            return boundCount;
        }

        private static Material[] BuildSubmeshMaterialArray(int subMeshCount, string[] plannedKeys, ODMProjectProfile profile, out int missingCount)
        {
            int count = Mathf.Max(1, subMeshCount);
            Material[] mats = new Material[count];
            missingCount = 0;

            for (int i = 0; i < count; i++)
            {
                string key = (plannedKeys != null && i < plannedKeys.Length) ? plannedKeys[i] : null;
                if (!string.IsNullOrEmpty(key))
                    mats[i] = FindMaterialByKey(profile, key);

                if (mats[i] == null)
                    missingCount++;
            }
            return mats;
        }

        private static Material FindMaterialByKey(ODMProjectProfile profile, string key)
        {
            string[] folders = { "Environment", "Character", "ODM", "NumericPair", "Other" };
            for (int i = 0; i < folders.Length; i++)
            {
                Material m = AssetDatabase.LoadAssetAtPath<Material>($"{profile.materialsFolder}/{folders[i]}/Mat_{key}.mat");
                if (m != null) return m;
            }
            return null;
        }

        private static string[] BuildSubmeshKeys(int subMeshCount, string[] ruleKeys, string meshName)
        {
            int count = Mathf.Max(1, subMeshCount);
            string[] result = new string[count];
            string[] fallback = { "buildings", "bricks", "planks", "roof_2", "wood", "beam", "plaster" };

            for (int i = 0; i < count; i++)
            {
                if (ruleKeys != null && i < ruleKeys.Length && !string.IsNullOrEmpty(ruleKeys[i]))
                    result[i] = ruleKeys[i];
                else if (meshName.IndexOf("wall", StringComparison.OrdinalIgnoreCase) >= 0)
                    result[i] = "bricks";
                else
                    result[i] = fallback[i % fallback.Length];
            }
            return result;
        }

        private static void AlignBottomToZero(Transform root, Transform visual, Renderer mr)
        {
            if (mr == null) return;
            Bounds b = mr.bounds;
            float offsetY = -b.min.y;
            if (Mathf.Abs(offsetY) > 0.001f)
                visual.localPosition += new Vector3(0f, offsetY, 0f);
        }

        private static void NormalizeBottomAndHeight(Transform model, float targetHeight, List<string> log)
        {
            Bounds combined = new Bounds();
            bool hasBounds = false;
            foreach (Renderer r in model.GetComponentsInChildren<Renderer>(true))
            {
                if (r is ParticleSystemRenderer || r is TrailRenderer || r is LineRenderer) continue;
                if (!hasBounds) { combined = r.bounds; hasBounds = true; }
                else combined.Encapsulate(r.bounds);
            }
            if (!hasBounds || combined.size.y < 0.05f) return;

            float ratio = targetHeight / combined.size.y;
            if (ratio < 0.85f || ratio > 1.15f)
            {
                model.localScale *= ratio;
                log.Add($"Altura ajustada: {combined.size.y:F2}m -> {targetHeight:F2}m (fator {ratio:F3}).");
            }

            // Re-calcula bounds após escala e apoia pés em Y=0
            combined = new Bounds();
            hasBounds = false;
            foreach (Renderer r in model.GetComponentsInChildren<Renderer>(true))
            {
                if (r is ParticleSystemRenderer || r is TrailRenderer || r is LineRenderer) continue;
                if (!hasBounds) { combined = r.bounds; hasBounds = true; }
                else combined.Encapsulate(r.bounds);
            }
            if (hasBounds)
                model.localPosition -= new Vector3(0f, combined.min.y, 0f);
        }

        private static EnvironmentPrefabRule FindRule(ODMProjectProfile profile, string meshName)
        {
            if (profile == null) return null;
            string lower = (meshName ?? "").ToLowerInvariant();
            return profile.environmentRules.FirstOrDefault(r =>
                !string.IsNullOrEmpty(r.meshKeyword) &&
                lower.Contains(r.meshKeyword.ToLowerInvariant()));
        }

        private static Transform FindTransform(Transform[] all, string name)
        {
            return all.FirstOrDefault(t => string.Equals(t.name, name, StringComparison.OrdinalIgnoreCase));
        }

        private static Transform CreateFallbackAnchor(Transform parent, string name, Vector3 pos)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            return go.transform;
        }

        private static Component EnsureScript(GameObject target, string typeName, List<string> log)
        {
            Type t = ODMAssetCatalog.FindComponentType(typeName, "ODMStarter");
            if (t == null) { log.Add($"[INFO] Script '{typeName}' não encontrado."); return null; }
            Component existing = target.GetComponent(t);
            return existing != null ? existing : target.AddComponent(t);
        }

        private static void WireHook(SerializedProperty hook, Transform origin, LineRenderer cable)
        {
            if (hook == null) return;
            SerializedProperty lp = hook.FindPropertyRelative("launchPoint");
            if (lp != null) lp.objectReferenceValue = origin;
            SerializedProperty prefab = hook.FindPropertyRelative("linePrefab");
            if (prefab != null) prefab.objectReferenceValue = cable;
        }

        private static void SetRef(Component target, string prop, UnityEngine.Object val)
        {
            if (target == null || val == null) return;
            SerializedObject so = new SerializedObject(target);
            SerializedProperty p = so.FindProperty(prop);
            if (p != null && p.propertyType == SerializedPropertyType.ObjectReference)
            {
                p.objectReferenceValue = val;
                so.ApplyModifiedPropertiesWithoutUndo();
            }
        }

        private static void SetMask(Component target, string prop, int mask)
        {
            if (target == null) return;
            SerializedObject so = new SerializedObject(target);
            SerializedProperty p = so.FindProperty(prop);
            if (p != null && p.propertyType == SerializedPropertyType.LayerMask)
            {
                p.intValue = mask;
                so.ApplyModifiedPropertiesWithoutUndo();
            }
        }

        private static string Sanitize(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return "Asset";
            foreach (char c in System.IO.Path.GetInvalidFileNameChars()) raw = raw.Replace(c, '_');
            return raw.Replace(' ', '_');
        }
    }
}
#endif
