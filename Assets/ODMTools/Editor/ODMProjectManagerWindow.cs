#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;

namespace ODMTools.Editor
{
    [InitializeOnLoad]
    public static class ODMProjectManagerStartup
    {
        static ODMProjectManagerStartup()
        {
            // Mantém inicialização leve sem abrir popups automáticos nem roubar foco.
            EditorApplication.delayCall += () =>
            {
                if (!SessionState.GetBool("ODMTools_StartupLogged", false))
                {
                    SessionState.SetBool("ODMTools_StartupLogged", true);
                    Debug.Log("[ODM Tools] Pronto. Abra 'Tools > ODM Tools > ODM Project Manager' para configurar o projeto.");
                }
            };
        }
    }

    public class ODMProjectManagerWindow : EditorWindow
    {
        private static readonly string[] Tabs =
        {
            "Visão Geral",
            "Visual Asset Integration",
            "Scene Assembly",
            "Materiais",
            "Personagem & ODM",
            "Animações",
            "Cenários",
            "Validador"
        };

        private int activeTab;
        private ODMProjectProfile profile;
        private ODMAssetSnapshot snapshot;
        private VisualIntegrationPlan visualPlan;
        private SceneAssemblyPlan assemblyPlan;
        private VillageLayoutPreset selectedLayout = VillageLayoutPreset.Shiganshina_District;
        private LightingMoodPreset selectedLighting = LightingMoodPreset.Clear_Afternoon;
        private int selectedCharIndex;
        private bool assemblyEnsureGround = true;
        private bool assemblyConfigureLighting = true;
        private bool assemblySpawnPlayer = true;
        private List<MaterialTextureSet> cachedTextureSets = new List<MaterialTextureSet>();
        private List<ValidationIssue> validationIssues = new List<ValidationIssue>();
        private List<string> lastLog = new List<string>();
        private Vector2 mainScroll;
        private Vector2 logScroll;
        private bool showOnlyErrorWarnings;
        private bool foldWarnings = true;
        private bool foldCharacters = true;
        private bool foldEnvMeshes = true;
        private bool foldTextures = false;

        [MenuItem("Tools/ODM Tools/ODM Project Manager", priority = 10)]
        public static void OpenWindow()
        {
            ODMProjectManagerWindow win = GetWindow<ODMProjectManagerWindow>("ODM Project Manager");
            win.minSize = new Vector2(780f, 540f);
            win.Show();
        }

        [MenuItem("Tools/ODM Tools/Executar Pipeline Completo", priority = 20)]
        public static void MenuRunFullPipeline()
        {
            ODMProjectManagerWindow win = GetWindow<ODMProjectManagerWindow>("ODM Project Manager");
            win.EnsureReady();
            win.RunFullAutomationPipeline();
        }

        private void OnEnable()
        {
            EnsureReady();
        }

        private void EnsureReady()
        {
            if (profile == null)
                profile = ODMAssetCatalog.GetOrCreateDefaultProfile();
        }

        private void OnGUI()
        {
            EnsureReady();
            DrawHeader();

            activeTab = GUILayout.Toolbar(activeTab, Tabs, GUILayout.Height(28));
            EditorGUILayout.Space(6);

            mainScroll = EditorGUILayout.BeginScrollView(mainScroll);
            switch (activeTab)
            {
                case 0: DrawOverviewTab(); break;
                case 1: DrawVisualIntegrationTab(); break;
                case 2: DrawSceneAssemblyTab(); break;
                case 3: DrawMaterialsTab(); break;
                case 4: DrawCharacterTab(); break;
                case 5: DrawAnimationsTab(); break;
                case 6: DrawEnvironmentTab(); break;
                case 7: DrawValidatorTab(); break;
            }
            EditorGUILayout.EndScrollView();

            if (lastLog.Count > 0)
            {
                DrawLogDrawer();
            }
        }

        private void DrawHeader()
        {
            EditorGUILayout.BeginHorizontal(EditorStyles.toolbar);
            GUILayout.Label("ODM Project Manager (Unity 6)", EditorStyles.boldLabel);
            GUILayout.FlexibleSpace();

            profile = (ODMProjectProfile)EditorGUILayout.ObjectField(
                profile, typeof(ODMProjectProfile), false, GUILayout.Width(210));

            if (GUILayout.Button("Escanear Assets", EditorStyles.toolbarButton, GUILayout.Width(110)))
            {
                RefreshScan();
            }
            EditorGUILayout.EndHorizontal();
        }

        private void RefreshScan()
        {
            snapshot = ODMAssetCatalog.ScanProject();
            cachedTextureSets = ODMMaterialAutomation.DiscoverTextureSets(snapshot);
            visualPlan = ODMVisualIntegrationEngine.BuildPreviewPlan(profile, snapshot);
            if (profile != null)
            {
                profile.lastScanSummary = snapshot.BuildSummaryText();
                EditorUtility.SetDirty(profile);
                AssetDatabase.SaveAssets();
            }
            AddLog("Scan + Pré-visualização Visual concluídos.\n" + snapshot.BuildSummaryText());
        }

        private void DrawOverviewTab()
        {
            EditorGUILayout.HelpBox(
                "Automação completa para integrar os assets reais (meshes, texturas PBR, animações Mixamo, prefabs e cenários) " +
                "aos seus sistemas existentes na Unity 6 — preservando arquivos originais e seus .meta/GUIDs.",
                MessageType.Info);

            EditorGUILayout.Space(6);
            GUI.backgroundColor = new Color(0.20f, 0.72f, 0.36f);
            if (GUILayout.Button("Configurar Player com Modelo 3D Correto e Animações", GUILayout.Height(36)))
            {
                ODMCharacterAnimToolsWindow.ConfigurePlayerWithModelAndAnimations(
                    preferredCharKey: "eren",
                    placeInActiveScene: true,
                    showDialog: true,
                    externalLog: lastLog);
            }
            GUI.backgroundColor = Color.white;

            EditorGUILayout.Space(4);
            EditorGUILayout.BeginHorizontal();
            GUI.backgroundColor = new Color(0.96f, 0.65f, 0.14f);
            if (GUILayout.Button("Executar Pipeline Completo (Materiais → Animações → Player → Cenário → Validar)", GUILayout.Height(34)))
            {
                RunFullAutomationPipeline();
            }
            GUI.backgroundColor = Color.white;
            EditorGUILayout.EndHorizontal();

            EditorGUILayout.Space(8);
            RenderPipelineMode activeRP = ODMMaterialAutomation.DetectActivePipeline();
            EditorGUILayout.LabelField($"Render Pipeline ativo detectado: {activeRP}", EditorStyles.boldLabel);

            if (snapshot == null)
            {
                EditorGUILayout.HelpBox("Clique em 'Escanear Assets' no topo para catalogar seu projeto.", MessageType.None);
                return;
            }

            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Resumo do Projeto", EditorStyles.boldLabel);
            EditorGUILayout.LabelField("Meshes:", $"{snapshot.meshes.Count} (Personagem/ODM: {snapshot.CharacterMeshCount} | Cenário: {snapshot.EnvironmentMeshCount})");
            EditorGUILayout.LabelField("Texturas PNG / Sets PBR:", $"{snapshot.texturePaths.Count} texturas | {cachedTextureSets.Count} sets PBR prontos");
            EditorGUILayout.LabelField("Materiais / Áudios / Cenas:", $"{snapshot.materialPaths.Count} mats | {snapshot.audioPaths.Count} áudios | {snapshot.scenePaths.Count} cenas");
            EditorGUILayout.LabelField("Animações:", $"{snapshot.animations.Count} total | {snapshot.LegacyClipCount} Legacy | {snapshot.MecanimClipCount} Mecanim | {snapshot.MixamoClipCount} Mixamo");
            EditorGUILayout.LabelField("Prefabs:", $"{snapshot.prefabs.Count} | Missing Scripts: {snapshot.TotalMissingScriptsInPrefabs} | Mats quebrados: {snapshot.TotalMissingMaterialsInPrefabs}");
            EditorGUILayout.LabelField("Anomalias de Repositório:", $"{snapshot.orphanedMetaPaths.Count} .meta órfãos | {snapshot.lfsPointerPaths.Count} ponteiros Git LFS");
            EditorGUILayout.EndVertical();

            EditorGUILayout.Space(6);
            DrawFolderConfigBox();
        }

        private void DrawFolderConfigBox()
        {
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Pastas de Saída (Não sobrescrevem originais)", EditorStyles.boldLabel);
            SerializedObject so = new SerializedObject(profile);
            EditorGUILayout.PropertyField(so.FindProperty("materialsFolder"));
            EditorGUILayout.PropertyField(so.FindProperty("convertedClipsFolder"));
            EditorGUILayout.PropertyField(so.FindProperty("controllersFolder"));
            EditorGUILayout.PropertyField(so.FindProperty("characterPrefabsFolder"));
            EditorGUILayout.PropertyField(so.FindProperty("environmentPrefabsFolder"));
            so.ApplyModifiedProperties();
            EditorGUILayout.EndVertical();
        }

        private void DrawMaterialsTab()
        {
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Automação de Materiais PBR", EditorStyles.boldLabel);
            SerializedObject so = new SerializedObject(profile);
            EditorGUILayout.PropertyField(so.FindProperty("pipelineMode"), new GUIContent("Pipeline"));
            EditorGUILayout.PropertyField(so.FindProperty("fixNormalMapImportSettings"), new GUIContent("Corrigir Importer de Normal Maps"));
            EditorGUILayout.PropertyField(so.FindProperty("createMissingMaterials"), new GUIContent("Criar Materiais Faltantes"));
            EditorGUILayout.PropertyField(so.FindProperty("preserveExistingMaterials"), new GUIContent("Preservar Materiais Válidos"));
            EditorGUILayout.PropertyField(so.FindProperty("autoAssignMaterialsToPrefabs"), new GUIContent("Aplicar nos Prefabs Gerados"));
            so.ApplyModifiedProperties();

            EditorGUILayout.Space(6);
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Detectar Sets PBR", GUILayout.Height(28)))
            {
                if (snapshot == null) RefreshScan();
                else cachedTextureSets = ODMMaterialAutomation.DiscoverTextureSets(snapshot);
                AddLog($"Detectados {cachedTextureSets.Count} conjuntos de textura PBR.");
            }
            if (GUILayout.Button("Gerar Materiais PBR", GUILayout.Height(28)))
            {
                if (snapshot == null) RefreshScan();
                ODMMaterialAutomation.GenerateMaterials(profile, snapshot, out List<string> log);
                AddLogRange(log);
            }
            if (GUILayout.Button("Corrigir Shaders Rosas", GUILayout.Height(28)))
            {
                int count = ODMMaterialAutomation.FixBrokenShadersInProject(profile, out List<string> log);
                AddLog($"Shaders corrigidos: {count}");
                AddLogRange(log);
            }
            EditorGUILayout.EndHorizontal();

            if (GUILayout.Button("Aplicar Materiais ao GameObject Selecionado na Cena", GUILayout.Height(24)))
            {
                GameObject selected = Selection.activeGameObject;
                if (selected == null)
                    AddLog("Selecione um GameObject na Hierarchy primeiro.");
                else
                {
                    Undo.RegisterFullObjectHierarchyUndo(selected, "Auto Assign ODM Materials");
                    int assigned = ODMMaterialAutomation.AutoAssignMaterialsToHierarchy(selected, profile, "", onlyMissing: false);
                    AddLog($"Materiais atribuídos em '{selected.name}': {assigned} renderer(s).");
                }
            }
            EditorGUILayout.EndVertical();

            if (cachedTextureSets.Count > 0)
            {
                EditorGUILayout.Space(6);
                EditorGUILayout.LabelField($"Sets PBR Detectados ({cachedTextureSets.Count})", EditorStyles.boldLabel);
                foreach (MaterialTextureSet set in cachedTextureSets)
                {
                    EditorGUILayout.BeginHorizontal(EditorStyles.helpBox);
                    EditorGUILayout.LabelField($"[{set.category}] {set.key}", EditorStyles.boldLabel, GUILayout.Width(210));
                    GUILayout.Label(set.albedo != null ? "Albedo ✓" : "Albedo -", GUILayout.Width(70));
                    GUILayout.Label(set.normalMap != null ? "Normal ✓" : "Normal -", GUILayout.Width(70));
                    GUILayout.Label(set.metallicOrRoughness != null ? (set.isRoughnessMap ? "Rough ✓" : "Metal ✓") : "Metal -", GUILayout.Width(70));
                    GUILayout.Label(set.ao != null ? "AO ✓" : "AO -", GUILayout.Width(50));
                    EditorGUILayout.EndHorizontal();
                }
            }
        }

        private void DrawCharacterTab()
        {
            ODMCharacterAnimToolsWindow.DrawEmbeddedCharactersTab(profile, snapshot, lastLog);
        }

        private void DrawAnimationsTab()
        {
            ODMCharacterAnimToolsWindow.DrawEmbeddedAnimationsTab(profile, snapshot, lastLog);
        }

        private void DrawEnvironmentTab()
        {
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Cenários, Prefabs Ambientais e Geração Procedural", EditorStyles.boldLabel);
            SerializedObject so = new SerializedObject(profile);
            EditorGUILayout.PropertyField(so.FindProperty("addMeshCollidersToBuildings"));
            EditorGUILayout.PropertyField(so.FindProperty("markBuildingsStatic"));
            EditorGUILayout.PropertyField(so.FindProperty("environmentGlobalScale"));
            EditorGUILayout.PropertyField(so.FindProperty("environmentRules"), true);
            so.ApplyModifiedProperties();

            EditorGUILayout.Space(6);
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Gerar Prefabs Ambientais (Hookable)", GUILayout.Height(30)))
            {
                if (snapshot == null) RefreshScan();
                List<GameObject> envPrefabs = ODMEnvironmentAutomation.BuildEnvironmentPrefabs(profile, snapshot, out List<string> log);
                AddLogRange(log);
                ODMEnvironmentAutomation.PopulateProceduralTerrainConfigs(profile, envPrefabs, out List<string> procLog);
                AddLogRange(procLog);
            }
            if (GUILayout.Button("Organizar Hierarquia da Cena Ativa", GUILayout.Height(30)))
            {
                ODMEnvironmentAutomation.OrganizeActiveSceneHierarchy(out List<string> log);
                AddLogRange(log);
            }
            EditorGUILayout.EndHorizontal();
            EditorGUILayout.EndVertical();
        }

        private void DrawValidatorTab()
        {
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Executar Validação Completa", GUILayout.Height(30)))
            {
                if (snapshot == null) RefreshScan();
                validationIssues = ODMProjectValidator.RunFullValidation(profile, snapshot);
                AddLog($"Validação concluída: {validationIssues.Count} item(ns) reportado(s).");
            }
            if (GUILayout.Button("Corrigir Shaders Quebrados", GUILayout.Height(30), GUILayout.Width(200)))
            {
                int count = ODMMaterialAutomation.FixBrokenShadersInProject(profile, out List<string> log);
                AddLog($"Shaders corrigidos: {count}");
                AddLogRange(log);
            }
            EditorGUILayout.EndHorizontal();

            showOnlyErrorWarnings = EditorGUILayout.Toggle("Mostrar apenas Erros e Avisos", showOnlyErrorWarnings);
            EditorGUILayout.Space(4);

            if (validationIssues.Count == 0)
            {
                EditorGUILayout.HelpBox("Clique em 'Executar Validação Completa' para inspecionar referências, Missing Scripts, shaders, animações e arquivos .meta.", MessageType.Info);
                return;
            }

            foreach (ValidationIssue issue in validationIssues)
            {
                if (showOnlyErrorWarnings && issue.severity == IssueSeverity.Info) continue;

                MessageType mt = issue.severity == IssueSeverity.Error
                    ? MessageType.Error
                    : (issue.severity == IssueSeverity.Warning ? MessageType.Warning : MessageType.Info);

                EditorGUILayout.BeginHorizontal(EditorStyles.helpBox);
                EditorGUILayout.HelpBox($"[{issue.category}] {issue.message}", mt);
                if (issue.targetObject != null && GUILayout.Button("Ping", GUILayout.Width(50), GUILayout.Height(36)))
                    EditorGUIUtility.PingObject(issue.targetObject);
                EditorGUILayout.EndHorizontal();
            }
        }

        private void DrawLogDrawer()
        {
            EditorGUILayout.Space(6);
            EditorGUILayout.BeginVertical(EditorStyles.helpBox, GUILayout.MaxHeight(130));
            EditorGUILayout.BeginHorizontal();
            EditorGUILayout.LabelField("Log Recente da Automação", EditorStyles.boldLabel);
            if (GUILayout.Button("Limpar", GUILayout.Width(60)))
                lastLog.Clear();
            EditorGUILayout.EndHorizontal();

            logScroll = EditorGUILayout.BeginScrollView(logScroll);
            int start = Mathf.Max(0, lastLog.Count - 40);
            for (int i = start; i < lastLog.Count; i++)
                EditorGUILayout.LabelField(lastLog[i], EditorStyles.wordWrappedMiniLabel);
            EditorGUILayout.EndScrollView();
            EditorGUILayout.EndVertical();
        }

        private void DrawVisualIntegrationTab()
        {
            EditorGUILayout.HelpBox(
                "Pré-visualiza e aplica a integração REAL dos modelos, multi-submeshes, texturas PBR verificadas, " +
                "equipamentos ODM (lâminas, tanques, suportes, alças, ganchos l_tip/r_tip) e personagens originais " +
                "(Eren, Mikasa, Levi, Erwin) antes de gravar qualquer arquivo.",
                MessageType.Info);

            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("1. Gerar Pré-Visualização", GUILayout.Height(30)))
            {
                RefreshScan();
            }
            GUI.backgroundColor = new Color(0.96f, 0.65f, 0.14f);
            if (GUILayout.Button("2. Aplicar Integração Visual Completa", GUILayout.Height(30)))
            {
                if (visualPlan == null) RefreshScan();
                ApplyFullVisualIntegration();
            }
            GUI.backgroundColor = Color.white;
            EditorGUILayout.EndHorizontal();

            EditorGUILayout.Space(4);
            SerializedObject optSO = new SerializedObject(profile);
            EditorGUILayout.PropertyField(optSO.FindProperty("autoScaleCentimeterBuildings"), new GUIContent("Auto-escala construções em centímetros (<0.5m)"));
            optSO.ApplyModifiedProperties();

            if (visualPlan == null)
            {
                EditorGUILayout.HelpBox("Clique em '1. Gerar Pré-Visualização' para inspecionar dimensões de texturas, submeshes, escala real e personagens.", MessageType.None);
                return;
            }

            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField(
                $"Plano gerado ({visualPlan.pipeline}):  " +
                $"{visualPlan.textureSets.Count} sets PBR  |  " +
                $"{visualPlan.characters.Count} personagens c/ ODM  |  " +
                $"{visualPlan.environmentMeshes.Count} construções/props  |  " +
                $"{visualPlan.missingAssetWarnings.Count} alertas",
                EditorStyles.boldLabel);
            EditorGUILayout.EndVertical();

            // Alertas e assets ausentes
            if (visualPlan.missingAssetWarnings.Count > 0)
            {
                foldWarnings = EditorGUILayout.Foldout(foldWarnings, $"Alertas e Assets Ausentes ({visualPlan.missingAssetWarnings.Count})", true);
                if (foldWarnings)
                {
                    foreach (string w in visualPlan.missingAssetWarnings)
                        EditorGUILayout.HelpBox(w, MessageType.Warning);
                }
            }

            // Personagens reais e equipamento ODM
            foldCharacters = EditorGUILayout.Foldout(foldCharacters, $"Personagens Reais e ODM ({visualPlan.characters.Count})", true);
            if (foldCharacters)
            {
                EditorGUILayout.BeginHorizontal();
                if (GUILayout.Button("Montar Todos os Personagens Detectados", GUILayout.Height(24)))
                {
                    foreach (VisualCharacterPlanItem cp in visualPlan.characters)
                    {
                        ODMVisualIntegrationEngine.BuildStandaloneCharacterFromPlan(profile, cp, out List<string> cLog);
                        AddLogRange(cLog);
                    }
                }
                EditorGUILayout.EndHorizontal();

                foreach (VisualCharacterPlanItem cp in visualPlan.characters)
                {
                    EditorGUILayout.BeginVertical(EditorStyles.helpBox);
                    EditorGUILayout.BeginHorizontal();
                    EditorGUILayout.LabelField($"{cp.characterName}  (Variante: '{(string.IsNullOrEmpty(cp.textureVariantSuffix) ? "padrão" : cp.textureVariantSuffix)}')", EditorStyles.boldLabel);
                    if (GUILayout.Button($"Gerar ODM_{cp.characterName}.prefab", GUILayout.Width(210)))
                    {
                        GameObject saved = ODMVisualIntegrationEngine.BuildStandaloneCharacterFromPlan(profile, cp, out List<string> cLog);
                        AddLogRange(cLog);
                        if (saved != null) Selection.activeObject = saved;
                    }
                    EditorGUILayout.EndHorizontal();
                    EditorGUILayout.LabelField(
                        $"Renderers: {cp.rendererCount} | Peças ODM: {cp.odmPartCount} ({cp.bladePartCount} lâminas/suportes) | " +
                        $"l_tip: {(cp.hasLeftTip ? "✓" : "—")} | r_tip: {(cp.hasRightTip ? "✓" : "—")} | " +
                        $"camFollow: {(cp.hasCamFollow ? "✓" : "—")} | Mixamo: {(cp.hasMixamoRig ? "✓" : "—")}",
                        EditorStyles.miniLabel);
                    EditorGUILayout.EndVertical();
                }
            }

            // Construções multi-submesh
            foldEnvMeshes = EditorGUILayout.Foldout(foldEnvMeshes, $"Construções e Estruturas Ambientais ({visualPlan.environmentMeshes.Count})", true);
            if (foldEnvMeshes)
            {
                if (GUILayout.Button("Gerar Biblioteca Ambiental Multi-Submesh + Integrar Procedural", GUILayout.Height(24)))
                {
                    List<GameObject> envPrefabs = ODMVisualIntegrationEngine.BuildEnvironmentPrefabsFromPlan(profile, visualPlan, out List<string> eLog);
                    AddLogRange(eLog);
                    ODMEnvironmentAutomation.PopulateProceduralTerrainConfigs(profile, envPrefabs, out List<string> pLog);
                    AddLogRange(pLog);
                }

                foreach (VisualMeshPlanItem item in visualPlan.environmentMeshes)
                {
                    EditorGUILayout.BeginVertical(EditorStyles.helpBox);
                    EditorGUILayout.BeginHorizontal();
                    if (GUILayout.Button(item.meshName, EditorStyles.linkLabel, GUILayout.Width(135)))
                        EditorGUIUtility.PingObject(item.mesh);
                    GUILayout.Label($"sub:{item.subMeshCount}", GUILayout.Width(48));
                    GUILayout.Label($"v:{item.vertexCount}", GUILayout.Width(62));
                    GUILayout.Label(item.isCentimeterScale ? $"CM→x{item.recommendedScale:F1}" : $"M x{item.recommendedScale:F1}", GUILayout.Width(86));
                    GUILayout.Label(item.addDistanceCullLod ? "LOD✓" : "—", GUILayout.Width(42));
                    GUILayout.Label(item.isHookable ? "Hook✓" : "—", GUILayout.Width(48));
                    GUILayout.Label($"[{string.Join(", ", item.plannedMaterialKeys)}]", EditorStyles.miniLabel);
                    EditorGUILayout.EndHorizontal();
                    if (!string.IsNullOrEmpty(item.warningNote))
                        EditorGUILayout.LabelField("Aviso: " + item.warningNote, EditorStyles.wordWrappedMiniLabel);
                    EditorGUILayout.EndVertical();
                }
            }

            // Texturas PBR verificadas
            foldTextures = EditorGUILayout.Foldout(foldTextures, $"Conjuntos PBR Verificados ({visualPlan.textureSets.Count})", true);
            if (foldTextures)
            {
                foreach (MaterialTextureSet set in visualPlan.textureSets)
                {
                    EditorGUILayout.BeginHorizontal(EditorStyles.helpBox);
                    GUILayout.Label($"[{set.category}] {set.key}", EditorStyles.boldLabel, GUILayout.Width(180));
                    GUILayout.Label(set.confidence, GUILayout.Width(58));
                    GUILayout.Label(set.dimensionNote, GUILayout.Width(155));
                    GUILayout.Label(set.normalMap != null ? "N✓" : "N-", GUILayout.Width(28));
                    GUILayout.Label(set.metallicOrRoughness != null ? (set.isRoughnessMap ? "R✓" : "M✓") : "M-", GUILayout.Width(28));
                    GUILayout.Label(set.ao != null ? "AO✓" : "AO-", GUILayout.Width(32));
                    if (set.hasDimensionMismatch)
                        GUILayout.Label("⚠ Dim!", EditorStyles.miniBoldLabel);
                    EditorGUILayout.EndHorizontal();
                }
            }
        }

        private void ApplyFullVisualIntegration()
        {
            ClearAndStartLog("Iniciando Integração Visual Completa...");
            ODMMaterialAutomation.GenerateMaterials(profile, snapshot, out List<string> matLog);
            AddLogRange(matLog);

            ODMAnimationAutomation.BuildPlayerAnimatorController(profile, snapshot, out List<string> animLog);
            AddLogRange(animLog);

            foreach (VisualCharacterPlanItem cp in visualPlan.characters)
            {
                ODMVisualIntegrationEngine.BuildStandaloneCharacterFromPlan(profile, cp, out List<string> cLog);
                AddLogRange(cLog);
            }

            List<GameObject> envPrefabs = ODMVisualIntegrationEngine.BuildEnvironmentPrefabsFromPlan(profile, visualPlan, out List<string> eLog);
            AddLogRange(eLog);
            ODMEnvironmentAutomation.PopulateProceduralTerrainConfigs(profile, envPrefabs, out List<string> pLog);
            AddLogRange(pLog);

            ODMEnvironmentAutomation.OrganizeActiveSceneHierarchy(out List<string> sLog);
            AddLogRange(sLog);

            validationIssues = ODMProjectValidator.RunFullValidation(profile, snapshot);
            AddLog($"Integração Visual concluída! Validação: {validationIssues.Count(i => i.severity == IssueSeverity.Error)} erro(s), {validationIssues.Count(i => i.severity == IssueSeverity.Warning)} aviso(s).");
        }

        private void DrawSceneAssemblyTab()
        {
            EditorGUILayout.HelpBox(
                "Monta uma primeira versão jogável da vila na cena ativa usando os modelos reais " +
                "(Eren/Mikasa/Levi/Erwin c/ ODM, construções multi-submesh e Great_Wall_01), " +
                "com aterramento exato no chão, ruas abertas, superfícies Hookable e iluminação configurada.",
                MessageType.Info);

            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Configurações de Montagem da Cena", EditorStyles.boldLabel);

            string[] charOptions = (visualPlan != null && visualPlan.characters.Count > 0)
                ? visualPlan.characters.Select(c => c.characterName).ToArray()
                : new[] { "Eren", "Mikasa", "Levi", "Erwin" };

            selectedCharIndex = Mathf.Clamp(selectedCharIndex, 0, Mathf.Max(0, charOptions.Length - 1));
            selectedCharIndex = EditorGUILayout.Popup("Personagem Principal", selectedCharIndex, charOptions);
            selectedLayout = (VillageLayoutPreset)EditorGUILayout.EnumPopup("Cenário / Layout da Vila", selectedLayout);
            selectedLighting = (LightingMoodPreset)EditorGUILayout.EnumPopup("Iluminação / Clima", selectedLighting);

            assemblyEnsureGround = EditorGUILayout.Toggle("Garantir piso base (caso sem Terrain)", assemblyEnsureGround);
            assemblyConfigureLighting = EditorGUILayout.Toggle("Configurar Iluminação, Fog e ReflectionProbe", assemblyConfigureLighting);
            assemblySpawnPlayer = EditorGUILayout.Toggle("Posicionar / Atualizar Personagem na praça", assemblySpawnPlayer);

            EditorGUILayout.Space(6);
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("1. Pré-Visualizar Composição", GUILayout.Height(30)))
            {
                if (visualPlan == null) RefreshScan();
                string chosenChar = charOptions[selectedCharIndex];
                assemblyPlan = ODMSceneAssembler.BuildAssemblyPlan(profile, selectedLayout, selectedLighting, chosenChar);
                AddLog($"Plano de Scene Assembly pronto: {assemblyPlan.buildingCount} construções, {assemblyPlan.wallCount} muralhas, {assemblyPlan.propCount} props.");
            }
            GUI.backgroundColor = new Color(0.96f, 0.65f, 0.14f);
            if (GUILayout.Button("2. Montar Cena Agora (com confirmação)", GUILayout.Height(30)))
            {
                if (visualPlan == null) RefreshScan();
                string chosenChar = charOptions[selectedCharIndex];
                assemblyPlan = ODMSceneAssembler.BuildAssemblyPlan(profile, selectedLayout, selectedLighting, chosenChar);
                bool ok = ODMSceneAssembler.ExecuteSceneAssembly(
                    profile,
                    assemblyPlan,
                    visualPlan,
                    assemblyEnsureGround,
                    assemblyConfigureLighting,
                    assemblySpawnPlayer,
                    out List<string> sLog);
                AddLogRange(sLog);
                if (ok)
                {
                    validationIssues = ODMProjectValidator.RunFullValidation(profile, snapshot);
                    AddLog($"Auditoria pré-salvamento: {validationIssues.Count(i => i.severity == IssueSeverity.Error)} erro(s), {validationIssues.Count(i => i.severity == IssueSeverity.Warning)} aviso(s).");
                }
            }
            GUI.backgroundColor = Color.white;
            EditorGUILayout.EndHorizontal();

            EditorGUILayout.Space(4);
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Aplicar Apenas Iluminação", GUILayout.Height(24)))
            {
                List<string> lLog = new List<string>();
                ODMSceneAssembler.ConfigureSceneLightingAndLook(
                    UnityEngine.SceneManagement.SceneManager.GetActiveScene(),
                    selectedLighting,
                    assemblyPlan != null ? assemblyPlan.arenaRadius : 110f,
                    lLog);
                AddLogRange(lLog);
            }
            if (GUILayout.Button("Organizar Hierarchy", GUILayout.Height(24)))
            {
                ODMEnvironmentAutomation.OrganizeActiveSceneHierarchy(out List<string> oLog);
                AddLogRange(oLog);
            }
            if (GUILayout.Button("Validar antes de Salvar", GUILayout.Height(24)))
            {
                if (snapshot == null) RefreshScan();
                validationIssues = ODMProjectValidator.RunFullValidation(profile, snapshot);
                activeTab = 7;
            }
            EditorGUILayout.EndHorizontal();
            EditorGUILayout.EndVertical();

            if (assemblyPlan != null)
            {
                EditorGUILayout.Space(6);
                EditorGUILayout.BeginVertical(EditorStyles.helpBox);
                EditorGUILayout.LabelField(
                    $"Pré-Visualização ({assemblyPlan.layoutPreset} | {assemblyPlan.lightingPreset} | Player: {assemblyPlan.selectedCharacterName})",
                    EditorStyles.boldLabel);
                EditorGUILayout.LabelField($"Construções: {assemblyPlan.buildingCount} | Muralhas (Great_Wall_01): {assemblyPlan.wallCount} | Props: {assemblyPlan.propCount}");
                EditorGUILayout.LabelField($"Raio da arena: {assemblyPlan.arenaRadius:F0}m | Largura das ruas: {assemblyPlan.streetWidth:F0}m | Praça central: {assemblyPlan.plazaRadius:F0}m");
                EditorGUILayout.LabelField($"Spawn do Player: {assemblyPlan.playerSpawnPosition}");
                foreach (string w in assemblyPlan.warnings)
                    EditorGUILayout.HelpBox(w, MessageType.Warning);
                EditorGUILayout.EndVertical();
            }
        }

        private void RunFullAutomationPipeline()
        {
            ClearAndStartLog("Iniciando Pipeline Completo ODM Tools...");
            RefreshScan();

            ODMMaterialAutomation.GenerateMaterials(profile, snapshot, out List<string> matLog);
            AddLogRange(matLog);

            ODMAnimationAutomation.BuildPlayerAnimatorController(profile, snapshot, out List<string> animLog);
            AddLogRange(animLog);

            if (visualPlan != null && visualPlan.characters.Count > 0)
            {
                ODMVisualIntegrationEngine.BuildStandaloneCharacterFromPlan(profile, visualPlan.characters[0], out List<string> charLog);
                AddLogRange(charLog);
            }
            else
            {
                CharacterBindingConfig defaultChar = profile.characters.Count > 0 ? profile.characters[0] : new CharacterBindingConfig();
                ODMCharacterPrefabTool.CreateOrUpdateConfiguredPlayerPrefab(profile, defaultChar, out List<string> charLog);
                AddLogRange(charLog);
            }

            List<GameObject> envPrefabs = ODMVisualIntegrationEngine.BuildEnvironmentPrefabsFromPlan(profile, visualPlan, out List<string> envLog);
            AddLogRange(envLog);
            ODMEnvironmentAutomation.PopulateProceduralTerrainConfigs(profile, envPrefabs, out List<string> procLog);
            AddLogRange(procLog);

            ODMEnvironmentAutomation.OrganizeActiveSceneHierarchy(out List<string> sceneLog);
            AddLogRange(sceneLog);

            validationIssues = ODMProjectValidator.RunFullValidation(profile, snapshot);
            AddLog($"Pipeline concluído! Validação: {validationIssues.Count(i => i.severity == IssueSeverity.Error)} erro(s), {validationIssues.Count(i => i.severity == IssueSeverity.Warning)} aviso(s).");
            activeTab = 7; // Vai direto para o relatório de validação
        }

        private void ClearAndStartLog(string header)
        {
            lastLog.Clear();
            AddLog(header);
        }

        private void AddLog(string msg)
        {
            if (string.IsNullOrEmpty(msg)) return;
            lastLog.Add(msg);
            if (lastLog.Count > 200) lastLog.RemoveAt(0);
        }

        private void AddLogRange(IEnumerable<string> msgs)
        {
            if (msgs == null) return;
            foreach (string m in msgs) AddLog(m);
        }
    }
}
#endif
