using System;
using System.Collections.Generic;
using UnityEngine;

namespace ODMTools
{
    public enum RenderPipelineMode
    {
        AutoDetect,
        URP,
        HDRP,
        BuiltIn
    }

    public enum AnimationRigTarget
    {
        AutoDetect,
        Generic,
        Humanoid
    }

    [Serializable]
    public class CharacterBindingConfig
    {
        [Tooltip("Nome identificador do personagem (ex.: Eren / Mikasa / Levi / Erwin).")]
        public string characterName = "Eren";

        [Tooltip("Chave interna do personagem em minúsculas (eren, mikasa, levi, erwin).")]
        public string characterKey = "eren";

        [Tooltip("Prefab ou modelo 3D base do personagem (opcional; se vazio, busca player.prefab automaticamente).")]
        public GameObject sourcePrefab;

        [Tooltip("Variante de textura legada opcional (mantida por compatibilidade).")]
        public string textureVariantSuffix = "";

        [Tooltip("Altura alvo em metros para normalização/validação de escala.")]
        public float targetHeightMeters = 1.70f;

        [Header("Texturas Humanas Reais (verificadas — não usa texturas de Titã)")]
        public Texture2D headSkinHairTexture;
        public Texture2D shirtAccessoryTexture;
        public Texture2D clothesTexture;
        public Texture2D emblemTexture;
        public Texture2D bladeTexture;
        public Texture2D odmGearTexture;
        public Texture2D odmSpareBladesTexture;

        [Header("Materiais & UV")]
        [Tooltip("Obrigatório para UVs fora de [0..1] (ex.: personagem em u[-16..-15], ODM em u[-32..-31]).")]
        public bool forceRepeatWrapping = true;
        [Tooltip("Ativa renderização Double-Sided em roupas, cabelo e peças finas do ODM.")]
        public bool useDoubleSidedMaterials = true;
        [Range(0f, 1f)] public float skinRoughness = 0.72f;
        [Range(0f, 1f)] public float clothesRoughness = 0.80f;
        [Range(0f, 1f)] public float odmMetalness = 0.72f;
        [Range(0f, 1f)] public float bladeMetalness = 0.86f;

        [Header("Fixação de Peças Rígidas nos Ossos Mixamo")]
        [Tooltip("Fixa Hair, Bangs, Pupils, Eyebrows e Cheek em mixamorig:Head.")]
        public bool attachRigidHeadParts = true;
        [Tooltip("Fixa Necklace, Ascot e Scarf em mixamorig:Neck.")]
        public bool attachNeckParts = true;
        [Tooltip("Fixa Blade left/right em mixamorig:LeftHand e mixamorig:RightHand.")]
        public bool attachHandBlades = true;
        [Tooltip("Fixa Holders, Gas tank, ODM Blades 1..4, Nut, Plate e Buckle em mixamorig:Hips.")]
        public bool attachHipODMParts = true;
        [Tooltip("Cria âncoras de jato de gás (l_nozzle / r_nozzle) diretamente no osso mixamorig:Hips.")]
        public bool createGasNozzleAnchors = true;
        [Tooltip("Detecta automaticamente SkinnedMeshRenderers de osso único (sem pesos) e prende ao osso correto.")]
        public bool autoBindSingleBoneSMR = true;

        [Header("Inclinação Dinâmica em Voo (ODMVisualRigHelper)")]
        public bool enableFlightLean = true;
        [Range(0f, 35f)] public float maxPitchLean = 9f;
        [Range(0f, 35f)] public float maxRollLean = 14f;
        [Range(1f, 20f)] public float leanSmoothSpeed = 8f;

        [Header("Animator & Rig")]
        [Tooltip("Animator Controller gerado/atribuído para este personagem.")]
        public RuntimeAnimatorController animatorController;

        [Tooltip("Avatar opcional (somente quando o rig for Humanoid ou já possuir Avatar válido).")]
        public Avatar avatar;
    }

    [Serializable]
    public class AnimationStateBinding
    {
        [Tooltip("ID interno do estado (idle, walk, run, sprint, fly, fall, salute, attack1..3, reload, hit).")]
        public string stateId = "idle";

        [Tooltip("Nome amigável exibido na janela ODM Tools.")]
        public string displayLabel = "Repouso";

        [Tooltip("Nome esperado do arquivo .anim original (ex.: idle_1, run2, fall2, reloadGas).")]
        public string sourceClipHint = "idle_1";

        [Tooltip("Nome do estado dentro do Animator Controller.")]
        public string animatorStateName = "Idle";

        [Tooltip("Clip atribuído (preenchido automaticamente ou arrastado manualmente).")]
        public AnimationClip clip;

        public bool enabled = true;
        public bool loop = true;
        public bool isOneShot = false;

        [Range(0.2f, 3.0f)]
        public float playbackSpeed = 1.0f;

        [Range(0.02f, 0.6f)]
        public float transitionDuration = 0.18f;

        [Tooltip("Preserva apenas o balanço vertical relativo (dy) do Hips, evitando flutuar +11m.")]
        public bool enableHipsBob = false;

        [Range(0f, 0.25f)]
        public float hipsBobClampMeters = 0.10f;

        [Tooltip("Remove offsets altos de cena no eixo Y do Hips (como +11.03m em idle_1 e +10.84m em walk).")]
        public bool stripSceneHeightOffset = true;

        [Tooltip("Tecla opcional para disparar este estado diretamente no runtime (None = automático).")]
        public KeyCode hotkey = KeyCode.None;
    }

    [Serializable]
    public class EnvironmentPrefabRule
    {
        public string meshKeyword;
        public string category = "Building";
        public bool addMeshCollider = true;
        public bool isHookable = true;
        public bool isStatic = true;
        [Tooltip("Se > 0 e o mesh original estiver em centímetros (<0.5m), escala automaticamente para esta altura/largura em metros.")]
        public float targetRealSizeMeters = 0f;
        public float uniformScale = 1f;
        [Tooltip("Rotação corretiva opcional (ex.: X=-90 para meshes exportados Z-up do Blender).")]
        public Vector3 eulerOffset = Vector3.zero;
        [Tooltip("Se true, adiciona LODGroup apenas com Screen Relative Transition (sem inventar meshes falsos).")]
        public bool addDistanceCullLodGroup = false;
        [Tooltip("Chaves PBR sugeridas por submesh (ex.: plaster, bricks, planks, roof_2, thatch, wood, beam).")]
        public string[] submeshMaterialKeys;
        public float spawnWeight = 1f;
        public float minSpacing = 12f;
    }

    /// <summary>
    /// Armazena as preferências de automação e referências geradas pelo ODM Project Manager.
    /// Pode ficar em Assets/ sem incluir dependências de UnityEditor no build.
    /// </summary>
    [CreateAssetMenu(
        fileName = "ODMProjectProfile",
        menuName = "ODM Tools/Project Profile",
        order = 1)]
    public class ODMProjectProfile : ScriptableObject
    {
        [Header("Pastas de Saída (Assets/...)")]
        public string generatedRootFolder = "Assets/ODM_Generated";
        public string materialsFolder = "Assets/ODM_Generated/Materials";
        public string convertedClipsFolder = "Assets/ODM_Generated/Animations/Mecanim";
        public string controllersFolder = "Assets/ODM_Generated/Animators";
        public string characterPrefabsFolder = "Assets/ODM_Generated/Prefabs/Characters";
        public string environmentPrefabsFolder = "Assets/ODM_Generated/Prefabs/Environment";

        [Header("Render Pipeline & Materiais")]
        public RenderPipelineMode pipelineMode = RenderPipelineMode.AutoDetect;
        public bool fixNormalMapImportSettings = true;
        public bool createMissingMaterials = true;
        public bool preserveExistingMaterials = true;
        public bool autoAssignMaterialsToPrefabs = true;

        [Header("Personagem & ODM")]
        public string hookableLayerName = "Hookable";
        public string playerLayerName = "Player";
        public string playerTag = "Player";
        public float characterTargetHeight = 1.75f;
        public bool removeMissingScriptsOnConfigure = true;
        public bool enforceCharacterControllerPhysics = true;
        public List<CharacterBindingConfig> characters = new List<CharacterBindingConfig>();

        [Header("Animações & Animator")]
        public AnimationRigTarget rigTarget = AnimationRigTarget.Generic;
        public bool convertLegacyCopiesOnly = true;
        public bool applyRootMotion = false;
        public float locomotionTransitionDuration = 0.16f;
        public float airTransitionDuration = 0.14f;
        public bool enableAttackLayer = true;
        public RuntimeAnimatorController primaryPlayerController;

        [Header("Máquina de Estados & Controles de Animação (Runtime Bridge)")]
        public bool enableAutomaticStateMachine = true;
        [Range(0.1f, 3f)] public float walkSpeedThreshold = 0.45f;
        [Range(1f, 12f)] public float runSpeedThreshold = 2.8f;
        [Range(1f, 2f)] public float sprintSpeedMultiplier = 1.15f;
        [Range(-10f, 0f)] public float fallVerticalThreshold = -1.5f;
        [Range(5f, 35f)] public float hardLandingHitSpeed = 15.0f;
        [Range(0.5f, 1.0f)] public float attackComboDurationFactor = 0.92f;
        public KeyCode attackHotkey = KeyCode.F;
        public KeyCode saluteHotkey = KeyCode.G;
        public KeyCode reloadHotkey = KeyCode.X;
        public bool sanitizeBoneNamesOnValidate = true;

        [Tooltip("Os 12 estados reais de animação Mixamo configuráveis.")]
        public List<AnimationStateBinding> animationBindings = new List<AnimationStateBinding>();

        [Header("Cenários & Geração Procedural")]
        public bool addMeshCollidersToBuildings = true;
        public bool markBuildingsStatic = true;
        public bool autoScaleCentimeterBuildings = true;
        public float environmentGlobalScale = 1f;
        public List<EnvironmentPrefabRule> environmentRules = new List<EnvironmentPrefabRule>()
        {
            new EnvironmentPrefabRule
            {
                meshKeyword = "bakery", category = "Building", targetRealSizeMeters = 10f,
                eulerOffset = new Vector3(-90f, 0f, 0f), addDistanceCullLodGroup = true,
                submeshMaterialKeys = new[] { "plaster", "bricks", "planks", "roof_2", "wood", "beam", "buildings" },
                spawnWeight = 1.0f, minSpacing = 18f
            },
            new EnvironmentPrefabRule
            {
                meshKeyword = "barrack", category = "Building", targetRealSizeMeters = 12f,
                eulerOffset = new Vector3(-90f, 0f, 0f), addDistanceCullLodGroup = true,
                submeshMaterialKeys = new[] { "buildings", "bricks", "planks", "roof_2", "beam" },
                spawnWeight = 0.8f, minSpacing = 22f
            },
            new EnvironmentPrefabRule
            {
                meshKeyword = "dom", category = "Building", targetRealSizeMeters = 9.5f,
                eulerOffset = new Vector3(-90f, 0f, 0f), addDistanceCullLodGroup = true,
                submeshMaterialKeys = new[] { "plaster", "bricks", "wood", "roof_2", "planks" },
                spawnWeight = 1.4f, minSpacing = 16f
            },
            new EnvironmentPrefabRule
            {
                meshKeyword = "ironworks", category = "Building", targetRealSizeMeters = 11f,
                eulerOffset = new Vector3(-90f, 0f, 0f), addDistanceCullLodGroup = true,
                submeshMaterialKeys = new[] { "buildings_2", "bricks", "wood", "roof_2" },
                spawnWeight = 0.6f, minSpacing = 22f
            },
            new EnvironmentPrefabRule
            {
                meshKeyword = "marketpace", category = "Building", targetRealSizeMeters = 10f,
                eulerOffset = new Vector3(-90f, 0f, 0f), addDistanceCullLodGroup = true,
                submeshMaterialKeys = new[] { "planks", "thatch", "wood" },
                spawnWeight = 0.9f, minSpacing = 20f
            },
            new EnvironmentPrefabRule
            {
                meshKeyword = "quarry", category = "Industrial", targetRealSizeMeters = 12f,
                eulerOffset = new Vector3(-90f, 0f, 0f), addDistanceCullLodGroup = true,
                submeshMaterialKeys = new[] { "bricks", "wood", "planks" },
                spawnWeight = 0.5f, minSpacing = 24f
            },
            new EnvironmentPrefabRule
            {
                meshKeyword = "sawmill", category = "Industrial", targetRealSizeMeters = 10f,
                eulerOffset = new Vector3(-90f, 0f, 0f), addDistanceCullLodGroup = true,
                submeshMaterialKeys = new[] { "planks", "wood", "beam", "roof_2", "bricks" },
                spawnWeight = 0.6f, minSpacing = 22f
            },
            new EnvironmentPrefabRule
            {
                meshKeyword = "smith", category = "Building", targetRealSizeMeters = 9f,
                eulerOffset = new Vector3(-90f, 0f, 0f), addDistanceCullLodGroup = true,
                submeshMaterialKeys = new[] { "buildings_2", "bricks", "wood", "planks", "roof_2", "beam" },
                spawnWeight = 0.8f, minSpacing = 18f
            },
            new EnvironmentPrefabRule
            {
                meshKeyword = "warehouse", category = "Building", targetRealSizeMeters = 12f,
                eulerOffset = new Vector3(-90f, 0f, 0f), addDistanceCullLodGroup = true,
                submeshMaterialKeys = new[] { "buildings_3", "planks_2", "wood", "bricks", "roof_2", "beam" },
                spawnWeight = 1.1f, minSpacing = 20f
            },
            new EnvironmentPrefabRule
            {
                meshKeyword = "windmill", category = "Landmark", targetRealSizeMeters = 18f,
                eulerOffset = new Vector3(-90f, 0f, 0f), addDistanceCullLodGroup = true,
                submeshMaterialKeys = new[] { "plaster2", "wood", "planks", "thatch", "beam" },
                spawnWeight = 0.4f, minSpacing = 28f
            },
            new EnvironmentPrefabRule
            {
                meshKeyword = "Great_Wall_01", category = "Wall", targetRealSizeMeters = 0f,
                uniformScale = 1f, eulerOffset = Vector3.zero, addDistanceCullLodGroup = false,
                submeshMaterialKeys = new[] { "bricks" },
                spawnWeight = 0.2f, minSpacing = 90f
            },
            new EnvironmentPrefabRule
            {
                meshKeyword = "fan", category = "Prop", addMeshCollider = false, isHookable = false,
                targetRealSizeMeters = 8f, eulerOffset = new Vector3(-90f, 0f, 0f),
                submeshMaterialKeys = new[] { "wood", "planks" },
                spawnWeight = 0.2f, minSpacing = 12f
            },
        };

        [Header("Diagnóstico")]
        public float maxSuspiciousScale = 500f;
        public float minSuspiciousScale = 0.001f;

        [Header("Último Snapshot (Somente Leitura)")]
        [TextArea(2, 8)]
        public string lastScanSummary;

        public void EnsureDefaultCharactersIfEmpty()
        {
            if (characters == null)
                characters = new List<CharacterBindingConfig>();
            if (characters.Count == 0)
                PopulateRealCharacterPresets(overwriteExisting: false);
        }

        public void PopulateRealCharacterPresets(bool overwriteExisting)
        {
            if (characters == null) characters = new List<CharacterBindingConfig>();
            if (overwriteExisting) characters.Clear();

            AddOrUpdatePreset("eren", "Eren", 1.70f, overwriteExisting);
            AddOrUpdatePreset("mikasa", "Mikasa", 1.68f, overwriteExisting);
            AddOrUpdatePreset("levi", "Levi", 1.62f, overwriteExisting);
            AddOrUpdatePreset("erwin", "Erwin", 1.78f, overwriteExisting);
        }

        private void AddOrUpdatePreset(string key, string displayName, float height, bool overwrite)
        {
            CharacterBindingConfig existing = characters.Find(c =>
                c != null && (string.Equals(c.characterKey, key, StringComparison.OrdinalIgnoreCase) ||
                              string.Equals(c.characterName, displayName, StringComparison.OrdinalIgnoreCase)));

            if (existing != null)
            {
                if (!overwrite) return;
                existing.characterKey = key;
                existing.characterName = displayName;
                existing.targetHeightMeters = height;
                existing.forceRepeatWrapping = true;
                existing.useDoubleSidedMaterials = true;
                return;
            }

            characters.Add(new CharacterBindingConfig
            {
                characterKey = key,
                characterName = displayName,
                targetHeightMeters = height,
                forceRepeatWrapping = true,
                useDoubleSidedMaterials = true,
                attachRigidHeadParts = true,
                attachNeckParts = true,
                attachHandBlades = true,
                attachHipODMParts = true,
                createGasNozzleAnchors = true,
                autoBindSingleBoneSMR = true,
                enableFlightLean = true,
                maxPitchLean = 9f,
                maxRollLean = 14f,
                leanSmoothSpeed = 8f
            });
        }

        public void EnsureDefaultAnimationsIfEmpty()
        {
            if (animationBindings == null)
                animationBindings = new List<AnimationStateBinding>();
            if (animationBindings.Count == 0)
                PopulateDefaultAnimationBindings(overwriteExisting: false);
        }

        public void PopulateDefaultAnimationBindings(bool overwriteExisting)
        {
            if (animationBindings == null) animationBindings = new List<AnimationStateBinding>();
            if (overwriteExisting) animationBindings.Clear();

            AnimationStateBinding[] defaults =
            {
                new AnimationStateBinding { stateId = "idle",    displayLabel = "Repouso (Idle)",       sourceClipHint = "idle_1",    animatorStateName = "Idle",       loop = true,  isOneShot = false, playbackSpeed = 1.0f, transitionDuration = 0.18f, enableHipsBob = true,  hipsBobClampMeters = 0.08f, stripSceneHeightOffset = true, hotkey = KeyCode.None },
                new AnimationStateBinding { stateId = "walk",    displayLabel = "Andar",                sourceClipHint = "walk",      animatorStateName = "Walk",       loop = true,  isOneShot = false, playbackSpeed = 1.0f, transitionDuration = 0.18f, enableHipsBob = false, hipsBobClampMeters = 0.08f, stripSceneHeightOffset = true, hotkey = KeyCode.None },
                new AnimationStateBinding { stateId = "run",     displayLabel = "Correr",               sourceClipHint = "run",       animatorStateName = "Run",        loop = true,  isOneShot = false, playbackSpeed = 1.0f, transitionDuration = 0.18f, enableHipsBob = true,  hipsBobClampMeters = 0.08f, stripSceneHeightOffset = true, hotkey = KeyCode.None },
                new AnimationStateBinding { stateId = "sprint",  displayLabel = "Arrancada (Sprint)",   sourceClipHint = "run2",      animatorStateName = "Sprint",     loop = true,  isOneShot = false, playbackSpeed = 1.0f, transitionDuration = 0.16f, enableHipsBob = true,  hipsBobClampMeters = 0.08f, stripSceneHeightOffset = true, hotkey = KeyCode.None },
                new AnimationStateBinding { stateId = "fly",     displayLabel = "Voo ODM",              sourceClipHint = "fly",       animatorStateName = "ODM_Fly",    loop = true,  isOneShot = false, playbackSpeed = 1.0f, transitionDuration = 0.16f, enableHipsBob = false, hipsBobClampMeters = 0.06f, stripSceneHeightOffset = true, hotkey = KeyCode.None },
                new AnimationStateBinding { stateId = "fall",    displayLabel = "Queda",                sourceClipHint = "fall2",     animatorStateName = "Fall",       loop = true,  isOneShot = false, playbackSpeed = 1.0f, transitionDuration = 0.16f, enableHipsBob = false, hipsBobClampMeters = 0.06f, stripSceneHeightOffset = true, hotkey = KeyCode.None },
                new AnimationStateBinding { stateId = "salute",  displayLabel = "Saudação",             sourceClipHint = "salute",    animatorStateName = "Salute",     loop = true,  isOneShot = false, playbackSpeed = 1.0f, transitionDuration = 0.20f, enableHipsBob = false, hipsBobClampMeters = 0.05f, stripSceneHeightOffset = true, hotkey = KeyCode.G },
                new AnimationStateBinding { stateId = "attack1", displayLabel = "Ataque 1",             sourceClipHint = "attack1",   animatorStateName = "Attack_1",   loop = false, isOneShot = true,  playbackSpeed = 1.0f, transitionDuration = 0.08f, enableHipsBob = true,  hipsBobClampMeters = 0.05f, stripSceneHeightOffset = true, hotkey = KeyCode.F },
                new AnimationStateBinding { stateId = "attack2", displayLabel = "Ataque 2",             sourceClipHint = "attack2",   animatorStateName = "Attack_2",   loop = false, isOneShot = true,  playbackSpeed = 1.0f, transitionDuration = 0.08f, enableHipsBob = true,  hipsBobClampMeters = 0.05f, stripSceneHeightOffset = true, hotkey = KeyCode.F },
                new AnimationStateBinding { stateId = "attack3", displayLabel = "Ataque 3",             sourceClipHint = "attack3",   animatorStateName = "Attack_3",   loop = false, isOneShot = true,  playbackSpeed = 1.0f, transitionDuration = 0.08f, enableHipsBob = true,  hipsBobClampMeters = 0.05f, stripSceneHeightOffset = true, hotkey = KeyCode.F },
                new AnimationStateBinding { stateId = "reload",  displayLabel = "Recarregar Gás",       sourceClipHint = "reloadGas", animatorStateName = "Reload_Gas", loop = false, isOneShot = true,  playbackSpeed = 1.0f, transitionDuration = 0.14f, enableHipsBob = false, hipsBobClampMeters = 0.05f, stripSceneHeightOffset = true, hotkey = KeyCode.X },
                new AnimationStateBinding { stateId = "hit",     displayLabel = "Impacto / Queda Forte",sourceClipHint = "hit",       animatorStateName = "Hit",        loop = false, isOneShot = true,  playbackSpeed = 1.0f, transitionDuration = 0.08f, enableHipsBob = false, hipsBobClampMeters = 0.05f, stripSceneHeightOffset = true, hotkey = KeyCode.None },
            };

            foreach (AnimationStateBinding d in defaults)
            {
                AnimationStateBinding existing = animationBindings.Find(a =>
                    a != null && string.Equals(a.stateId, d.stateId, StringComparison.OrdinalIgnoreCase));
                if (existing == null)
                {
                    animationBindings.Add(d);
                }
                else if (overwriteExisting)
                {
                    existing.displayLabel = d.displayLabel;
                    existing.sourceClipHint = d.sourceClipHint;
                    existing.animatorStateName = d.animatorStateName;
                    existing.loop = d.loop;
                    existing.isOneShot = d.isOneShot;
                    existing.playbackSpeed = d.playbackSpeed;
                    existing.transitionDuration = d.transitionDuration;
                    existing.enableHipsBob = d.enableHipsBob;
                    existing.hipsBobClampMeters = d.hipsBobClampMeters;
                    existing.stripSceneHeightOffset = d.stripSceneHeightOffset;
                    existing.hotkey = d.hotkey;
                }
            }
        }

        public AnimationStateBinding GetAnimationBinding(string stateId)
        {
            if (animationBindings == null || string.IsNullOrEmpty(stateId)) return null;
            return animationBindings.Find(a =>
                a != null && string.Equals(a.stateId, stateId, StringComparison.OrdinalIgnoreCase));
        }

        public CharacterBindingConfig GetCharacterConfig(string keyOrName)
        {
            if (characters == null || string.IsNullOrEmpty(keyOrName)) return null;
            return characters.Find(c =>
                c != null && (string.Equals(c.characterKey, keyOrName, StringComparison.OrdinalIgnoreCase) ||
                              string.Equals(c.characterName, keyOrName, StringComparison.OrdinalIgnoreCase)));
        }
    }
}
