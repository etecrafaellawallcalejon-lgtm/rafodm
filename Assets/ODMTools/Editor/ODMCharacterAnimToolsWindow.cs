#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using UnityEditor;
using UnityEditor.Animations;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace ODMTools.Editor
{
    /// <summary>
    /// Janela focada em Tools > ODM Tools > Personagem e Animações (Configurador).
    /// Permite configurar Eren, Mikasa, Levi e Erwin (texturas humanas reais, UV Repeat,
    /// Double-Sided, fixação de peças rígidas nos ossos Mixamo, jatos l_nozzle/r_nozzle,
    /// inclinação em voo) e os 12 estados reais de animação Mixamo + máquina de estados.
    /// </summary>
    public class ODMCharacterAnimToolsWindow : EditorWindow
    {
        private static readonly string[] SubTabs = { "Personagens & ODM", "Animações (12 Estados)" };

        private ODMProjectProfile profile;
        private ODMAssetSnapshot snapshot;
        private int activeTab;
        private int selectedCharacterIdx;
        private Vector2 scrollPos;
        private Vector2 logScroll;
        private readonly List<string> logs = new List<string>();
        private Transform rigCheckRoot;
        private readonly List<RigCompatibilityReport> rigReports = new List<RigCompatibilityReport>();

        // Estado compartilhado quando desenhado dentro do ODMProjectManagerWindow
        private static int sharedCharIdx;
        private static Transform sharedRigRoot;
        private static readonly List<RigCompatibilityReport> sharedRigReports = new List<RigCompatibilityReport>();
        private static readonly bool[] animFoldouts = new bool[32];

        [MenuItem("Tools/ODM Tools/Configurar Player com Modelo 3D Correto e Animações", priority = 5)]
        public static void MenuConfigurePlayerWithModelAndAnimations()
        {
            ConfigurePlayerWithModelAndAnimations(preferredCharKey: null, placeInActiveScene: true, showDialog: true, externalLog: null);
        }

        [MenuItem("Tools/ODM Tools/Personagem e Animações (Configurador)", priority = 12)]
        public static void OpenWindow()
        {
            ODMCharacterAnimToolsWindow win = GetWindow<ODMCharacterAnimToolsWindow>("ODM Personagem & Animações");
            win.minSize = new Vector2(820f, 580f);
            win.EnsureReady();
            win.Show();
        }

        private void OnEnable()
        {
            EnsureReady();
        }

        private void EnsureReady()
        {
            if (profile == null)
                profile = ODMAssetCatalog.GetOrCreateDefaultProfile();
            if (profile != null)
            {
                profile.EnsureDefaultCharactersIfEmpty();
                profile.EnsureDefaultAnimationsIfEmpty();
            }
        }

        private void OnGUI()
        {
            EnsureReady();
            if (profile == null)
            {
                EditorGUILayout.HelpBox("Nenhum ODMProjectProfile encontrado.", MessageType.Error);
                return;
            }

            // Barra superior
            EditorGUILayout.BeginHorizontal(EditorStyles.toolbar);
            GUILayout.Label("ODM Tools — Personagem & Animações", EditorStyles.boldLabel);
            GUILayout.FlexibleSpace();
            profile = (ODMProjectProfile)EditorGUILayout.ObjectField(profile, typeof(ODMProjectProfile), false, GUILayout.Width(210));
            if (GUILayout.Button("Detectar Assets", EditorStyles.toolbarButton, GUILayout.Width(105)))
            {
                snapshot = ODMAssetCatalog.ScanProject();
                AutoSetupAll(profile, snapshot, logs);
            }
            GUI.backgroundColor = new Color(0.96f, 0.65f, 0.14f);
            if (GUILayout.Button("Gerar Tudo", EditorStyles.toolbarButton, GUILayout.Width(90)))
            {
                RunBuildCharacterAndAnimations();
            }
            GUI.backgroundColor = Color.white;
            EditorGUILayout.EndHorizontal();

            EditorGUILayout.Space(4);
            GUI.backgroundColor = new Color(0.20f, 0.72f, 0.36f);
            if (GUILayout.Button("Configurar Player com Modelo 3D Correto e Animações", GUILayout.Height(36)))
            {
                string chosenKey = (profile.characters != null && selectedCharacterIdx >= 0 && selectedCharacterIdx < profile.characters.Count && profile.characters[selectedCharacterIdx] != null)
                    ? profile.characters[selectedCharacterIdx].characterKey
                    : "eren";
                ConfigurePlayerWithModelAndAnimations(chosenKey, placeInActiveScene: true, showDialog: true, externalLog: logs);
            }
            GUI.backgroundColor = Color.white;
            EditorGUILayout.Space(4);

            activeTab = GUILayout.Toolbar(activeTab, SubTabs, GUILayout.Height(28));
            EditorGUILayout.Space(6);

            scrollPos = EditorGUILayout.BeginScrollView(scrollPos);
            if (activeTab == 0)
            {
                DrawCharacterConfigUI(profile, snapshot, ref selectedCharacterIdx, logs);
            }
            else
            {
                DrawAnimationsConfigUI(profile, snapshot, ref rigCheckRoot, rigReports, logs);
            }
            EditorGUILayout.EndScrollView();

            if (logs.Count > 0)
            {
                EditorGUILayout.Space(4);
                EditorGUILayout.BeginVertical(EditorStyles.helpBox, GUILayout.MaxHeight(120));
                EditorGUILayout.BeginHorizontal();
                GUILayout.Label("Log Recente", EditorStyles.boldLabel);
                if (GUILayout.Button("Limpar", GUILayout.Width(60))) logs.Clear();
                EditorGUILayout.EndHorizontal();
                logScroll = EditorGUILayout.BeginScrollView(logScroll);
                int start = Mathf.Max(0, logs.Count - 35);
                for (int i = start; i < logs.Count; i++)
                    EditorGUILayout.LabelField(logs[i], EditorStyles.wordWrappedMiniLabel);
                EditorGUILayout.EndScrollView();
                EditorGUILayout.EndVertical();
            }
        }

        private void RunBuildCharacterAndAnimations()
        {
            if (snapshot == null) snapshot = ODMAssetCatalog.ScanProject();
            AutoSetupAll(profile, snapshot, logs);

            AnimatorController ac = ODMAnimationAutomation.BuildPlayerAnimatorController(profile, snapshot, out List<string> aLog);
            logs.AddRange(aLog);

            foreach (CharacterBindingConfig cfg in profile.characters)
            {
                if (cfg == null) continue;
                cfg.animatorController = ac;
                ODMVisualIntegrationEngine.BuildStandaloneCharacterFromConfig(profile, cfg, null, out List<string> cLog);
                logs.AddRange(cLog);
            }

            EditorUtility.SetDirty(profile);
            AssetDatabase.SaveAssets();
            logs.Add("[CONCLUÍDO] Todos os personagens e o Animator Controller de 12 estados foram gerados.");
        }

        public static void AutoSetupAll(ODMProjectProfile profile, ODMAssetSnapshot snapshot, List<string> log)
        {
            if (profile == null) return;
            profile.PopulateRealCharacterPresets(overwriteExisting: false);
            profile.PopulateDefaultAnimationBindings(overwriteExisting: false);

            int texFilled = 0;
            foreach (CharacterBindingConfig cfg in profile.characters)
                texFilled += ODMMaterialAutomation.AutoPopulateCharacterTextures(cfg, snapshot, overwriteExisting: false);

            int animFilled = ODMAnimationAutomation.AutoPopulateAnimationBindings(profile, snapshot, overwriteExisting: false);
            EditorUtility.SetDirty(profile);
            AssetDatabase.SaveAssets();
            log?.Add($"[AUTO] Texturas humanas preenchidas: {texFilled} | Clips Mixamo mapeados: {animFilled}.");
        }

        /// <summary>
        /// Ação única: detecta assets reais em Assets/, aplica texturas humanas (Repeat + Double-Sided),
        /// converte as 12 animações Mixamo (removendo offset +11m de Hips.y), gera o Animator Controller,
        /// monta os 4 prefabs com Animator no pai direto de mixamorig:Hips (sem Legacy Animation),
        /// e posiciona o Player pronto na cena ativa.
        /// </summary>
        public static GameObject ConfigurePlayerWithModelAndAnimations(
            string preferredCharKey,
            bool placeInActiveScene,
            bool showDialog,
            List<string> externalLog)
        {
            List<string> log = externalLog ?? new List<string>();
            ODMProjectProfile profile = ODMAssetCatalog.GetOrCreateDefaultProfile();
            if (profile == null)
            {
                log.Add("ERRO: Não foi possível carregar ou criar ODMProjectProfile.");
                return null;
            }

            ODMAssetSnapshot snapshot = ODMAssetCatalog.ScanProject();

            // Garante que player.prefab existe dentro de Assets/
            bool hasPlayerPrefab = false;
            string[] playerGuids = AssetDatabase.FindAssets("player t:Prefab", new[] { "Assets" });
            for (int i = 0; i < playerGuids.Length; i++)
            {
                string path = AssetDatabase.GUIDToAssetPath(playerGuids[i]);
                if (path.Contains("/ODM_Generated/")) continue;
                GameObject go = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                if (go != null && string.Equals(go.name, "player", StringComparison.OrdinalIgnoreCase))
                {
                    hasPlayerPrefab = true;
                    break;
                }
            }

            if (!hasPlayerPrefab)
            {
                string msg =
                    "O arquivo 'player.prefab' não foi encontrado dentro de Assets/.\n\n" +
                    "Importe o pacote atualizado 'ODM_Player_Unity6_Complete.zip' diretamente na pasta do seu projeto Unity 6 " +
                    "(ele já coloca tudo em Assets/ODMTools e Assets/ImportedAssets com os arquivos .meta preservados).\n\n" +
                    $"Assets detectados agora: {snapshot.meshes.Count} meshes | {snapshot.texturePaths.Count} texturas | {snapshot.animations.Count} animações.";
                log.Add("[ERRO] " + msg.Replace("\n", " "));
                if (showDialog)
                    EditorUtility.DisplayDialog("ODM Tools — Assets não encontrados em Assets/", msg, "Entendi");
                return null;
            }

            // 1. Preenche os 4 personagens reais e texturas humanas (Repeat Wrap)
            profile.PopulateRealCharacterPresets(overwriteExisting: false);
            profile.PopulateDefaultAnimationBindings(overwriteExisting: false);

            int texFilled = 0;
            foreach (CharacterBindingConfig cfg in profile.characters)
            {
                if (cfg == null) continue;
                texFilled += ODMMaterialAutomation.AutoPopulateCharacterTextures(cfg, snapshot, overwriteExisting: true);
            }

            // 2. Detecta e converte os 12 clips Mixamo (remove offset +11m de Hips.y -> 0.86m) + cria Controller
            int animFilled = ODMAnimationAutomation.AutoPopulateAnimationBindings(profile, snapshot, overwriteExisting: true);
            AnimatorController controller = ODMAnimationAutomation.BuildPlayerAnimatorController(profile, snapshot, out List<string> animLog);
            log.AddRange(animLog);

            // 3. Gera todos os prefabs reais (Eren, Mikasa, Levi, Erwin)
            GameObject chosenPrefab = null;
            string chosenName = "Eren";
            int builtCount = 0;
            string targetKey = string.IsNullOrWhiteSpace(preferredCharKey) ? "eren" : preferredCharKey.Trim().ToLowerInvariant();

            foreach (CharacterBindingConfig cfg in profile.characters)
            {
                if (cfg == null) continue;
                if (controller != null)
                    cfg.animatorController = controller;

                GameObject saved = ODMVisualIntegrationEngine.BuildStandaloneCharacterFromConfig(profile, cfg, null, out List<string> cLog);
                log.AddRange(cLog);
                if (saved != null)
                {
                    builtCount++;
                    if (chosenPrefab == null || string.Equals(cfg.characterKey, targetKey, StringComparison.OrdinalIgnoreCase))
                    {
                        chosenPrefab = saved;
                        chosenName = cfg.characterName;
                    }
                }
            }

            EditorUtility.SetDirty(profile);
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();

            // 4. Posiciona/atualiza o Player diretamente na cena ativa e seleciona no Hierarchy/Scene
            GameObject placedInstance = null;
            int idleMatched = 0;
            int idleTotal = 0;
            if (placeInActiveScene && chosenPrefab != null)
            {
                Scene activeScene = SceneManager.GetActiveScene();
                Vector3 spawnPos = Vector3.zero;
                Quaternion spawnRot = Quaternion.identity;

                GameObject existingPlayer = null;
                foreach (GameObject rootObj in activeScene.GetRootGameObjects())
                {
                    if (rootObj.CompareTag(profile.playerTag) ||
                        rootObj.name.StartsWith("ODM_Eren", StringComparison.OrdinalIgnoreCase) ||
                        rootObj.name.StartsWith("ODM_Mikasa", StringComparison.OrdinalIgnoreCase) ||
                        rootObj.name.StartsWith("ODM_Levi", StringComparison.OrdinalIgnoreCase) ||
                        rootObj.name.StartsWith("ODM_Erwin", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(rootObj.name, "player", StringComparison.OrdinalIgnoreCase))
                    {
                        existingPlayer = rootObj;
                        break;
                    }
                }

                if (existingPlayer != null)
                {
                    spawnPos = existingPlayer.transform.position;
                    spawnRot = existingPlayer.transform.rotation;
                    Undo.DestroyObjectImmediate(existingPlayer);
                }
                else
                {
                    // Se houver um chão em Y=0 via Raycast de cima, apoia exatamente lá
                    if (Physics.Raycast(new Vector3(0f, 50f, 0f), Vector3.down, out RaycastHit hit, 120f))
                        spawnPos = hit.point;
                }

                placedInstance = (GameObject)PrefabUtility.InstantiatePrefab(chosenPrefab, activeScene);
                if (placedInstance == null)
                    placedInstance = UnityEngine.Object.Instantiate(chosenPrefab);

                placedInstance.name = $"ODM_{chosenName}_Player";
                placedInstance.transform.SetPositionAndRotation(spawnPos, spawnRot);
                placedInstance.SetActive(true);
                Undo.RegisterCreatedObjectUndo(placedInstance, "Configurar Player com Modelo 3D Correto e Animações");

                // Checagem rápida de compatibilidade de rig usando o transform real do Animator
                Animator placedAnim = placedInstance.GetComponentInChildren<Animator>(true);
                AnimationStateBinding idleBinding = profile.GetAnimationBinding("idle");
                if (placedAnim != null && idleBinding != null && idleBinding.clip != null)
                {
                    RigCompatibilityReport rep = ODMAnimationAutomation.CheckClipRigCompatibility(idleBinding.clip, placedAnim.transform);
                    idleMatched = rep.matchedBindings;
                    idleTotal = rep.totalBindings;
                    log.Add($"[RIG CHECK] '{idleBinding.clip.name}' no Animator '{placedAnim.gameObject.name}': {rep.matchedBindings}/{rep.totalBindings} ossos compatíveis ({rep.MatchRatio * 100f:F0}%).");
                }

                Selection.activeGameObject = placedInstance;
                if (SceneView.lastActiveSceneView != null)
                    SceneView.lastActiveSceneView.FrameSelected();

                EditorSceneManager.MarkSceneDirty(activeScene);
            }

            string summary =
                $"Configuração concluída!\n\n" +
                $"• Prefabs gerados: {builtCount} (ativo na cena: ODM_{chosenName}_Player)\n" +
                $"• Slots de texturas humanas aplicados: {texFilled}\n" +
                $"• Animações Mixamo mapeadas: {animFilled}/12\n" +
                (idleTotal > 0 ? $"• Rig check (Idle): {idleMatched}/{idleTotal} ossos compatíveis\n" : "") +
                $"• Legacy Animation removidos e Animator fixado no pai direto de mixamorig:Hips.";

            log.Add("[OK] " + summary.Replace("\n", " "));
            Debug.Log("[ODM Tools] " + summary);

            if (showDialog)
                EditorUtility.DisplayDialog("ODM Tools — Player Configurado", summary, "OK");

            return placedInstance != null ? placedInstance : chosenPrefab;
        }

        /// <summary>
        /// Interface reutilizável de configuração dos personagens reais (também usada no ODMProjectManagerWindow).
        /// </summary>
        public static void DrawCharacterConfigUI(
            ODMProjectProfile profile,
            ODMAssetSnapshot snapshot,
            ref int charIndex,
            List<string> log)
        {
            if (profile == null) return;
            profile.EnsureDefaultCharactersIfEmpty();
            sharedCharIdx = Mathf.Clamp(charIndex, 0, Mathf.Max(0, profile.characters.Count - 1));

            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Personagens Reais (Eren, Mikasa, Levi, Erwin) & Equipamento ODM", EditorStyles.boldLabel);
            EditorGUILayout.HelpBox(
                "Usa exclusivamente os atlases humanos reais (0698, 0703, 0843, 0853_1_highlight, clothes, survey, blade, 908_0, 0908_5), " +
                "força Repeat Wrapping + Double-Sided, remove Legacy Animation e prende o Animator no pai direto de mixamorig:Hips.",
                MessageType.Info);

            // Ações rápidas globais
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Preencher 4 Presets Reais", GUILayout.Height(26)))
            {
                Undo.RecordObject(profile, "Populate Real Character Presets");
                profile.PopulateRealCharacterPresets(overwriteExisting: true);
                foreach (CharacterBindingConfig c in profile.characters)
                    ODMMaterialAutomation.AutoPopulateCharacterTextures(c, snapshot, overwriteExisting: true);
                EditorUtility.SetDirty(profile);
                AssetDatabase.SaveAssets();
                log?.Add("[OK] Presets Eren/Mikasa/Levi/Erwin e texturas humanas reais preenchidos.");
            }
            if (GUILayout.Button("Auto-Detectar Texturas Humanas", GUILayout.Height(26)))
            {
                Undo.RecordObject(profile, "Auto Populate Human Textures");
                int count = 0;
                foreach (CharacterBindingConfig c in profile.characters)
                    count += ODMMaterialAutomation.AutoPopulateCharacterTextures(c, snapshot, overwriteExisting: true);
                EditorUtility.SetDirty(profile);
                AssetDatabase.SaveAssets();
                log?.Add($"[OK] {count} slot(s) de textura humana detectado(s) e configurado(s) com Repeat Wrap.");
            }
            if (GUILayout.Button("+ Novo Personagem", GUILayout.Height(26), GUILayout.Width(135)))
            {
                Undo.RecordObject(profile, "Add Character Config");
                profile.characters.Add(new CharacterBindingConfig
                {
                    characterName = "Novo_" + (profile.characters.Count + 1),
                    characterKey = "eren",
                    targetHeightMeters = 1.70f
                });
                charIndex = profile.characters.Count - 1;
                EditorUtility.SetDirty(profile);
            }
            EditorGUILayout.EndHorizontal();
            EditorGUILayout.EndVertical();

            // Seletor de personagem
            EditorGUILayout.Space(6);
            EditorGUILayout.BeginHorizontal();
            for (int i = 0; i < profile.characters.Count; i++)
            {
                CharacterBindingConfig c = profile.characters[i];
                if (c == null) continue;
                bool active = i == charIndex;
                GUI.backgroundColor = active ? new Color(0.96f, 0.65f, 0.14f) : Color.white;
                if (GUILayout.Button(string.IsNullOrEmpty(c.characterName) ? $"Char {i}" : c.characterName, GUILayout.Height(26)))
                    charIndex = i;
            }
            GUI.backgroundColor = Color.white;
            EditorGUILayout.EndHorizontal();

            if (profile.characters.Count == 0) return;
            charIndex = Mathf.Clamp(charIndex, 0, profile.characters.Count - 1);
            CharacterBindingConfig cfg = profile.characters[charIndex];
            if (cfg == null) return;

            EditorGUI.BeginChangeCheck();
            Undo.RecordObject(profile, "Edit ODM Character Config");

            // Identidade & Rig
            EditorGUILayout.Space(4);
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField($"Configuração: {cfg.characterName}", EditorStyles.boldLabel);
            cfg.characterName = EditorGUILayout.TextField("Nome", cfg.characterName);
            cfg.characterKey = EditorGUILayout.TextField("Chave (eren/mikasa/levi/erwin)", cfg.characterKey);
            cfg.targetHeightMeters = EditorGUILayout.Slider("Altura Alvo (m)", cfg.targetHeightMeters, 1.40f, 2.10f);
            cfg.sourcePrefab = (GameObject)EditorGUILayout.ObjectField("Source Prefab (player.prefab)", cfg.sourcePrefab, typeof(GameObject), false);
            cfg.animatorController = (RuntimeAnimatorController)EditorGUILayout.ObjectField("Animator Controller", cfg.animatorController, typeof(RuntimeAnimatorController), false);
            cfg.avatar = (Avatar)EditorGUILayout.ObjectField("Avatar (opcional)", cfg.avatar, typeof(Avatar), false);
            EditorGUILayout.EndVertical();

            // Texturas humanas reais
            EditorGUILayout.Space(4);
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.BeginHorizontal();
            EditorGUILayout.LabelField("Texturas Humanas Reais (Zero Titãs)", EditorStyles.boldLabel);
            if (GUILayout.Button("Detectar deste personagem", GUILayout.Width(185)))
            {
                int f = ODMMaterialAutomation.AutoPopulateCharacterTextures(cfg, snapshot, overwriteExisting: true);
                log?.Add($"[{cfg.characterName}] {f} textura(s) humana(s) preenchida(s).");
            }
            EditorGUILayout.EndHorizontal();

            cfg.headSkinHairTexture = (Texture2D)EditorGUILayout.ObjectField("Rosto / Cabelo / Mãos", cfg.headSkinHairTexture, typeof(Texture2D), false);
            cfg.shirtAccessoryTexture = (Texture2D)EditorGUILayout.ObjectField("Camisa / Cachecol / Colar", cfg.shirtAccessoryTexture, typeof(Texture2D), false);
            cfg.clothesTexture = (Texture2D)EditorGUILayout.ObjectField("Uniforme / Calça / Botas (clothes)", cfg.clothesTexture, typeof(Texture2D), false);
            cfg.emblemTexture = (Texture2D)EditorGUILayout.ObjectField("Emblema Asas da Liberdade (survey)", cfg.emblemTexture, typeof(Texture2D), false);
            cfg.bladeTexture = (Texture2D)EditorGUILayout.ObjectField("Espadas (blade)", cfg.bladeTexture, typeof(Texture2D), false);
            cfg.odmGearTexture = (Texture2D)EditorGUILayout.ObjectField("Equipamento ODM (908_0)", cfg.odmGearTexture, typeof(Texture2D), false);
            cfg.odmSpareBladesTexture = (Texture2D)EditorGUILayout.ObjectField("Lâminas Reservas (0908_5)", cfg.odmSpareBladesTexture, typeof(Texture2D), false);

            EditorGUILayout.Space(4);
            cfg.forceRepeatWrapping = EditorGUILayout.Toggle("Forçar Repeat Wrapping (UV fora de 0..1)", cfg.forceRepeatWrapping);
            cfg.useDoubleSidedMaterials = EditorGUILayout.Toggle("Materiais Double-Sided (cabelo/ODM)", cfg.useDoubleSidedMaterials);
            cfg.skinRoughness = EditorGUILayout.Slider("Roughness Pele/Cabelo", cfg.skinRoughness, 0f, 1f);
            cfg.clothesRoughness = EditorGUILayout.Slider("Roughness Roupas", cfg.clothesRoughness, 0f, 1f);
            cfg.odmMetalness = EditorGUILayout.Slider("Metalness ODM", cfg.odmMetalness, 0f, 1f);
            cfg.bladeMetalness = EditorGUILayout.Slider("Metalness Lâminas", cfg.bladeMetalness, 0f, 1f);
            EditorGUILayout.EndVertical();

            // Fixação nos ossos Mixamo
            EditorGUILayout.Space(4);
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Fixação Rígida nos Ossos Mixamo (0 partes soltas)", EditorStyles.boldLabel);
            cfg.autoBindSingleBoneSMR = EditorGUILayout.Toggle("Auto-Bind SMR de osso único", cfg.autoBindSingleBoneSMR);
            cfg.attachRigidHeadParts = EditorGUILayout.Toggle("Cabelo / Pupilas / Sobrancelhas → Head", cfg.attachRigidHeadParts);
            cfg.attachNeckParts = EditorGUILayout.Toggle("Cachecol / Ascot / Colar → Neck", cfg.attachNeckParts);
            cfg.attachHandBlades = EditorGUILayout.Toggle("Espadas Esquerda / Direita → Hands", cfg.attachHandBlades);
            cfg.attachHipODMParts = EditorGUILayout.Toggle("Holders / Gás / Lâminas 1..4 → Hips", cfg.attachHipODMParts);
            cfg.createGasNozzleAnchors = EditorGUILayout.Toggle("Criar l_nozzle / r_nozzle → Hips", cfg.createGasNozzleAnchors);
            EditorGUILayout.EndVertical();

            // Inclinação aerodinâmica
            EditorGUILayout.Space(4);
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Inclinação Dinâmica em Voo (ODMVisualRigHelper)", EditorStyles.boldLabel);
            cfg.enableFlightLean = EditorGUILayout.Toggle("Ativar Inclinação em Voo", cfg.enableFlightLean);
            cfg.maxPitchLean = EditorGUILayout.Slider("Pitch Máximo (°)", cfg.maxPitchLean, 0f, 35f);
            cfg.maxRollLean = EditorGUILayout.Slider("Roll Máximo (°)", cfg.maxRollLean, 0f, 35f);
            cfg.leanSmoothSpeed = EditorGUILayout.Slider("Suavização", cfg.leanSmoothSpeed, 1f, 20f);
            EditorGUILayout.EndVertical();

            // Configurações globais do Player prefab
            EditorGUILayout.Space(4);
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Configurações Globais do Prefab", EditorStyles.boldLabel);
            profile.playerTag = EditorGUILayout.TextField("Player Tag", profile.playerTag);
            profile.playerLayerName = EditorGUILayout.TextField("Player Layer", profile.playerLayerName);
            profile.hookableLayerName = EditorGUILayout.TextField("Hookable Layer", profile.hookableLayerName);
            profile.applyRootMotion = EditorGUILayout.Toggle("Apply Root Motion (Recomendado: OFF)", profile.applyRootMotion);
            profile.removeMissingScriptsOnConfigure = EditorGUILayout.Toggle("Remover Missing Scripts ao Montar", profile.removeMissingScriptsOnConfigure);
            EditorGUILayout.EndVertical();

            if (EditorGUI.EndChangeCheck())
                EditorUtility.SetDirty(profile);

            // Botões de ação
            EditorGUILayout.Space(6);
            EditorGUILayout.BeginHorizontal();
            GUI.backgroundColor = new Color(0.96f, 0.65f, 0.14f);
            if (GUILayout.Button($"Gerar ODM_{cfg.characterName}.prefab", GUILayout.Height(32)))
            {
                GameObject saved = ODMVisualIntegrationEngine.BuildStandaloneCharacterFromConfig(profile, cfg, null, out List<string> cLog);
                log?.AddRange(cLog);
                if (saved != null) Selection.activeObject = saved;
            }
            GUI.backgroundColor = Color.white;

            if (GUILayout.Button("Gerar Todos os Personagens", GUILayout.Height(32)))
            {
                foreach (CharacterBindingConfig item in profile.characters)
                {
                    if (item == null) continue;
                    ODMVisualIntegrationEngine.BuildStandaloneCharacterFromConfig(profile, item, null, out List<string> cLog);
                    log?.AddRange(cLog);
                }
            }
            EditorGUILayout.EndHorizontal();

            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Aplicar Texturas + Ossos no Objeto Selecionado", GUILayout.Height(26)))
            {
                GameObject sel = Selection.activeGameObject;
                if (sel == null)
                {
                    log?.Add("Selecione o GameObject do personagem na Hierarchy primeiro.");
                }
                else
                {
                    Undo.RegisterFullObjectHierarchyUndo(sel, "Apply ODM Human Character Setup");
                    int mats = ODMMaterialAutomation.AutoAssignMaterialsFromCharacterConfig(sel, profile, cfg, onlyMissing: false);
                    int bound = ODMVisualIntegrationEngine.BindRigidPartsToMixamoBones(sel.transform, cfg, log);
                    EditorUtility.SetDirty(sel);
                    log?.Add($"[OK] '{sel.name}': {mats} material(is) aplicado(s), {bound} peça(s) rígida(s) vinculada(s) aos ossos.");
                }
            }
            if (profile.characters.Count > 1 && GUILayout.Button("Remover Este Preset", GUILayout.Height(26), GUILayout.Width(150)))
            {
                Undo.RecordObject(profile, "Remove Character Preset");
                profile.characters.RemoveAt(charIndex);
                charIndex = Mathf.Max(0, charIndex - 1);
                EditorUtility.SetDirty(profile);
            }
            EditorGUILayout.EndHorizontal();
        }

        /// <summary>
        /// Interface reutilizável dos 12 estados reais de animação Mixamo + thresholds + tester.
        /// </summary>
        public static void DrawAnimationsConfigUI(
            ODMProjectProfile profile,
            ODMAssetSnapshot snapshot,
            ref Transform rigRoot,
            List<RigCompatibilityReport> reports,
            List<string> log)
        {
            if (profile == null) return;
            profile.EnsureDefaultAnimationsIfEmpty();

            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Automação dos 12 Estados Reais Mixamo", EditorStyles.boldLabel);
            EditorGUILayout.HelpBox(
                "Configure cada animação (clip, loop, velocidade, crossfade, Hips Bob, remoção do offset +11m de idle_1/walk e hotkeys) " +
                "e gere o ODM_PlayerController.controller sincronizado com o ODMCharacterAnimationBridge.",
                MessageType.Info);

            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Preencher / Resetar 12 Estados", GUILayout.Height(28)))
            {
                Undo.RecordObject(profile, "Populate 12 Animation Bindings");
                profile.PopulateDefaultAnimationBindings(overwriteExisting: true);
                EditorUtility.SetDirty(profile);
                log?.Add("[OK] 12 estados reais restaurados com padrões validados.");
            }
            if (GUILayout.Button("Auto-Detectar Clips (.anim)", GUILayout.Height(28)))
            {
                Undo.RecordObject(profile, "Auto Detect Animation Clips");
                int n = ODMAnimationAutomation.AutoPopulateAnimationBindings(profile, snapshot, overwriteExisting: true);
                AssetDatabase.SaveAssets();
                log?.Add($"[OK] {n} clip(s) Mixamo associado(s) automaticamente.");
            }
            if (GUILayout.Button("Converter p/ Mecanim (-11m)", GUILayout.Height(28)))
            {
                ODMAnimationAutomation.ConvertConfiguredBindingsToMecanim(profile, out List<string> cLog);
                log?.AddRange(cLog);
            }
            GUI.backgroundColor = new Color(0.96f, 0.65f, 0.14f);
            if (GUILayout.Button("Gerar Controller (12)", GUILayout.Height(28)))
            {
                AnimatorController ac = ODMAnimationAutomation.BuildPlayerAnimatorController(profile, snapshot, out List<string> rLog);
                log?.AddRange(rLog);
                if (ac != null) Selection.activeObject = ac;
            }
            GUI.backgroundColor = Color.white;
            EditorGUILayout.EndHorizontal();
            EditorGUILayout.EndVertical();

            EditorGUI.BeginChangeCheck();
            Undo.RecordObject(profile, "Edit ODM Animation Settings");

            // Máquina de estados e hotkeys
            EditorGUILayout.Space(4);
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Máquina de Estados & Controles (Runtime Bridge)", EditorStyles.boldLabel);
            profile.enableAutomaticStateMachine = EditorGUILayout.Toggle("Ativar Máquina de Estados Automática", profile.enableAutomaticStateMachine);
            profile.applyRootMotion = EditorGUILayout.Toggle("Apply Root Motion", profile.applyRootMotion);
            profile.walkSpeedThreshold = EditorGUILayout.Slider("Limite Walk (m/s)", profile.walkSpeedThreshold, 0.1f, 3f);
            profile.runSpeedThreshold = EditorGUILayout.Slider("Limite Run (m/s)", profile.runSpeedThreshold, 1f, 12f);
            profile.sprintSpeedMultiplier = EditorGUILayout.Slider("Multiplicador Sprint", profile.sprintSpeedMultiplier, 1f, 2f);
            profile.fallVerticalThreshold = EditorGUILayout.Slider("Queda Vertical (m/s)", profile.fallVerticalThreshold, -10f, 0f);
            profile.hardLandingHitSpeed = EditorGUILayout.Slider("Velocidade Impacto/Hit (m/s)", profile.hardLandingHitSpeed, 5f, 35f);
            profile.locomotionTransitionDuration = EditorGUILayout.Slider("Fade Locomoção Padrão (s)", profile.locomotionTransitionDuration, 0.02f, 0.5f);
            profile.airTransitionDuration = EditorGUILayout.Slider("Fade Aéreo Padrão (s)", profile.airTransitionDuration, 0.02f, 0.5f);

            EditorGUILayout.BeginHorizontal();
            profile.attackHotkey = (KeyCode)EditorGUILayout.EnumPopup("Tecla Ataque (Combo 1-3)", profile.attackHotkey);
            profile.saluteHotkey = (KeyCode)EditorGUILayout.EnumPopup("Tecla Saudação", profile.saluteHotkey);
            profile.reloadHotkey = (KeyCode)EditorGUILayout.EnumPopup("Tecla Recarregar Gás", profile.reloadHotkey);
            EditorGUILayout.EndHorizontal();
            EditorGUILayout.EndVertical();

            // Lista dos 12 estados configuráveis
            EditorGUILayout.Space(4);
            EditorGUILayout.LabelField($"Estados de Animação Configuráveis ({profile.animationBindings.Count})", EditorStyles.boldLabel);

            for (int i = 0; i < profile.animationBindings.Count; i++)
            {
                AnimationStateBinding b = profile.animationBindings[i];
                if (b == null) continue;
                bool foldIdxValid = i < animFoldouts.Length;

                EditorGUILayout.BeginVertical(EditorStyles.helpBox);
                EditorGUILayout.BeginHorizontal();
                b.enabled = EditorGUILayout.Toggle(b.enabled, GUILayout.Width(18));

                string statusIcon = b.clip != null ? "✓" : "!";
                string labelText = $"[{statusIcon}] {b.displayLabel}  ({b.animatorStateName})";
                if (foldIdxValid)
                    animFoldouts[i] = EditorGUILayout.Foldout(animFoldouts[i], labelText, true, EditorStyles.foldoutHeader);
                else
                    GUILayout.Label(labelText, EditorStyles.boldLabel, GUILayout.Width(240));

                b.clip = (AnimationClip)EditorGUILayout.ObjectField(b.clip, typeof(AnimationClip), false, GUILayout.Width(220));
                GUILayout.Label($"{b.playbackSpeed:F2}x", GUILayout.Width(42));
                GUILayout.Label($"{b.transitionDuration:F2}s", GUILayout.Width(40));
                EditorGUILayout.EndHorizontal();

                if (foldIdxValid && animFoldouts[i])
                {
                    EditorGUI.indentLevel++;
                    b.sourceClipHint = EditorGUILayout.TextField("Nome Esperado (.anim)", b.sourceClipHint);
                    b.animatorStateName = EditorGUILayout.TextField("Estado no Animator", b.animatorStateName);
                    EditorGUILayout.BeginHorizontal();
                    b.loop = EditorGUILayout.Toggle("Loop", b.loop);
                    b.isOneShot = EditorGUILayout.Toggle("One-Shot", b.isOneShot);
                    EditorGUILayout.EndHorizontal();
                    b.playbackSpeed = EditorGUILayout.Slider("Velocidade", b.playbackSpeed, 0.2f, 3.0f);
                    b.transitionDuration = EditorGUILayout.Slider("Crossfade (s)", b.transitionDuration, 0.02f, 0.6f);
                    b.stripSceneHeightOffset = EditorGUILayout.Toggle("Remover Offset Y +11m", b.stripSceneHeightOffset);
                    b.enableHipsBob = EditorGUILayout.Toggle("Preservar Hips Bob Relativo", b.enableHipsBob);
                    if (b.enableHipsBob)
                        b.hipsBobClampMeters = EditorGUILayout.Slider("Limite Hips Bob (m)", b.hipsBobClampMeters, 0f, 0.25f);
                    b.hotkey = (KeyCode)EditorGUILayout.EnumPopup("Hotkey do Estado", b.hotkey);
                    EditorGUI.indentLevel--;
                }
                EditorGUILayout.EndVertical();
            }

            if (EditorGUI.EndChangeCheck())
                EditorUtility.SetDirty(profile);

            // Teste rápido de compatibilidade dos 12 clips no rig do personagem
            EditorGUILayout.Space(6);
            EditorGUILayout.BeginVertical(EditorStyles.helpBox);
            EditorGUILayout.LabelField("Validar Compatibilidade de Todos os Clips × Rig Mixamo", EditorStyles.boldLabel);
            rigRoot = (Transform)EditorGUILayout.ObjectField("Root do Modelo (com mixamorig:Hips)", rigRoot, typeof(Transform), true);
            if (GUILayout.Button("Testar Todos os Clips Configurados", GUILayout.Height(26)) && rigRoot != null)
            {
                reports.Clear();
                foreach (AnimationStateBinding b in profile.animationBindings)
                {
                    if (b == null || b.clip == null) continue;
                    RigCompatibilityReport rep = ODMAnimationAutomation.CheckClipRigCompatibility(b.clip, rigRoot);
                    reports.Add(rep);
                }
                log?.Add($"[RIG CHECK] {reports.Count} clip(s) verificado(s) contra '{rigRoot.name}'.");
            }

            foreach (RigCompatibilityReport r in reports)
            {
                MessageType mt = r.MatchRatio >= 0.9f ? MessageType.Info : MessageType.Warning;
                string extra = r.missingPaths.Count > 0 ? $" | Ausente ex.: {r.missingPaths[0]}" : "";
                EditorGUILayout.HelpBox($"{r.clipName}: {r.matchedBindings}/{r.totalBindings} ossos ({r.MatchRatio * 100f:F0}%){extra}", mt);
            }
            EditorGUILayout.EndVertical();
        }

        // Helpers para uso estático no ODMProjectManagerWindow
        public static void DrawEmbeddedCharactersTab(ODMProjectProfile profile, ODMAssetSnapshot snapshot, List<string> log)
        {
            DrawCharacterConfigUI(profile, snapshot, ref sharedCharIdx, log);
        }

        public static void DrawEmbeddedAnimationsTab(ODMProjectProfile profile, ODMAssetSnapshot snapshot, List<string> log)
        {
            DrawAnimationsConfigUI(profile, snapshot, ref sharedRigRoot, sharedRigReports, log);
        }
    }
}
#endif
