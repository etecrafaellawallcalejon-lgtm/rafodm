#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;

namespace ODMTools.Editor
{
    public class RigCompatibilityReport
    {
        public string clipName;
        public int totalBindings;
        public int matchedBindings;
        public List<string> missingPaths = new List<string>();
        public float MatchRatio => totalBindings > 0 ? (float)matchedBindings / totalBindings : 0f;
    }

    public static class ODMAnimationAutomation
    {
        private static readonly string[] ExpectedGameplayActions =
        {
            "Idle",
            "Walk",
            "Run",
            "Jump (ausente no pacote padrão)",
            "Fall",
            "Land (ausente no pacote padrão)",
            "Crouch (ausente no pacote padrão)",
            "ODM_Fly",
            "Hook_Fire (ausente no pacote padrão)",
            "Hook_Release (ausente no pacote padrão)",
            "Attack_1",
            "Attack_2",
            "Attack_3",
            "Reload_Gas",
            "Salute",
            "Hit",
            "Down",
            "Die"
        };

        /// <summary>
        /// Converte clips Legacy de personagem (ex.: mixamorig:Hips) em cópias Mecanim Generic
        /// dentro de Assets/ODM_Generated/Animations/Mecanim/, preservando os originais e seus .meta.
        /// </summary>
        public static List<AnimationClip> ConvertLegacyCharacterClips(
            ODMProjectProfile profile,
            ODMAssetSnapshot snapshot,
            out List<string> log)
        {
            log = new List<string>();
            List<AnimationClip> readyClips = new List<AnimationClip>();
            if (profile == null) return readyClips;

            ODMAssetCatalog.EnsureFolderPath(profile.convertedClipsFolder);

            List<AnimationClipEntry> candidates = snapshot != null && snapshot.animations.Count > 0
                ? snapshot.animations
                : new List<AnimationClipEntry>();

            int convertedCount = 0;
            int reusedCount = 0;

            try
            {
                for (int i = 0; i < candidates.Count; i++)
                {
                    AnimationClipEntry entry = candidates[i];
                    if (entry.clip == null) continue;
                    if (entry.category == ClipUsageCategory.UI || entry.category == ClipUsageCategory.CameraOrVfx)
                    {
                        log.Add($"Ignorado (UI/Câmera): {entry.clipName} (root: {entry.rootPath})");
                        continue;
                    }
                    if (entry.category == ClipUsageCategory.Unknown)
                    {
                        log.Add($"Ignorado (sem root de esqueleto): {entry.clipName}");
                        continue;
                    }

                    EditorUtility.DisplayProgressBar(
                        "ODM Project Manager",
                        $"Preparando animação ({i + 1}/{candidates.Count}): {entry.clipName}",
                        (float)i / Mathf.Max(1, candidates.Count));

                    // Já é Mecanim
                    if (!entry.isLegacy)
                    {
                        readyClips.Add(entry.clip);
                        reusedCount++;
                        continue;
                    }

                    string safeName = entry.clipName.Replace(" ", "_");
                    if (profile.convertLegacyCopiesOnly)
                    {
                        string targetPath = $"{profile.convertedClipsFolder}/{safeName}_Mecanim.anim";
                        AnimationClip existing = AssetDatabase.LoadAssetAtPath<AnimationClip>(targetPath);
                        if (existing != null && !existing.legacy)
                        {
                            readyClips.Add(existing);
                            reusedCount++;
                            continue;
                        }

                        AnimationClip clone = UnityEngine.Object.Instantiate(entry.clip);
                        clone.name = safeName + "_Mecanim";
                        clone.legacy = false;
                        ApplyRecommendedClipSettings(clone, entry.suggestedState);

                        if (existing != null)
                        {
                            EditorUtility.CopySerialized(clone, existing);
                            EditorUtility.SetDirty(existing);
                            UnityEngine.Object.DestroyImmediate(clone);
                            readyClips.Add(existing);
                        }
                        else
                        {
                            AssetDatabase.CreateAsset(clone, targetPath);
                            readyClips.Add(clone);
                        }

                        convertedCount++;
                        log.Add($"Convertido (cópia Mecanim): {entry.clipName} -> {targetPath}");
                    }
                    else
                    {
                        // Conversão in-place (mantém o GUID original!)
                        SerializedObject so = new SerializedObject(entry.clip);
                        SerializedProperty legacyProp = so.FindProperty("m_Legacy");
                        if (legacyProp != null)
                        {
                            legacyProp.boolValue = false;
                            so.ApplyModifiedProperties();
                        }
                        ApplyRecommendedClipSettings(entry.clip, entry.suggestedState);
                        EditorUtility.SetDirty(entry.clip);
                        readyClips.Add(entry.clip);
                        convertedCount++;
                        log.Add($"Convertido in-place (GUID preservado): {entry.assetPath}");
                    }
                }
            }
            finally
            {
                EditorUtility.ClearProgressBar();
            }

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            log.Add($"Resumo: {convertedCount} convertidos | {reusedCount} reaproveitados.");
            return readyClips;
        }

        /// <summary>
        /// Preenche automaticamente os 12 estados reais Mixamo no ODMProjectProfile usando os clips encontrados.
        /// </summary>
        public static int AutoPopulateAnimationBindings(
            ODMProjectProfile profile,
            ODMAssetSnapshot snapshot,
            bool overwriteExisting = false)
        {
            if (profile == null) return 0;
            profile.EnsureDefaultAnimationsIfEmpty();

            List<AnimationClipEntry> source = snapshot != null && snapshot.animations.Count > 0
                ? snapshot.animations
                : new List<AnimationClipEntry>();

            int filled = 0;
            foreach (AnimationStateBinding binding in profile.animationBindings)
            {
                if (binding == null) continue;
                if (binding.clip != null && !overwriteExisting) continue;

                AnimationClip found = FindBestClipForHint(binding.sourceClipHint, binding.stateId, source);
                if (found != null)
                {
                    binding.clip = found;
                    filled++;
                }
            }

            EditorUtility.SetDirty(profile);
            return filled;
        }

        private static AnimationClip FindBestClipForHint(string hint, string stateId, List<AnimationClipEntry> snapshotClips)
        {
            string h = (hint ?? "").Trim();
            if (!string.IsNullOrEmpty(h))
            {
                // 1. Prefere cópia Mecanim já gerada no snapshot
                foreach (AnimationClipEntry e in snapshotClips)
                {
                    if (e.clip == null) continue;
                    string clean = e.clipName.Replace("_Mecanim", "");
                    if (string.Equals(clean, h, StringComparison.OrdinalIgnoreCase) && !e.isLegacy)
                        return e.clip;
                }
                // 2. Correspondência exata do nome original
                foreach (AnimationClipEntry e in snapshotClips)
                {
                    if (e.clip == null) continue;
                    if (string.Equals(e.clipName, h, StringComparison.OrdinalIgnoreCase))
                        return e.clip;
                }
                // 3. Busca direta via AssetDatabase caso não tenha rodado Scan completo ainda
                string[] guids = AssetDatabase.FindAssets($"{h} t:AnimationClip", new[] { "Assets" });
                for (int i = 0; i < guids.Length; i++)
                {
                    string path = AssetDatabase.GUIDToAssetPath(guids[i]);
                    string fn = Path.GetFileNameWithoutExtension(path).Replace("_Mecanim", "");
                    if (string.Equals(fn, h, StringComparison.OrdinalIgnoreCase))
                    {
                        AnimationClip c = AssetDatabase.LoadAssetAtPath<AnimationClip>(path);
                        if (c != null) return c;
                    }
                }
            }

            // Fallback por stateId (ex.: idle_1 -> idle)
            string sid = (stateId ?? "").ToLowerInvariant();
            foreach (AnimationClipEntry e in snapshotClips)
            {
                if (e.clip == null || e.category != ClipUsageCategory.CharacterMixamo) continue;
                string cn = e.clipName.ToLowerInvariant().Replace("_mecanim", "");
                if (cn == sid || (sid == "sprint" && cn == "run2") || (sid == "reload" && cn == "reloadgas"))
                    return e.clip;
            }
            return null;
        }

        private static void ApplyRecommendedClipSettings(AnimationClip clip, bool shouldLoop)
        {
            if (clip == null) return;
            AnimationClipSettings settings = AnimationUtility.GetAnimationClipSettings(clip);
            settings.loopTime = shouldLoop;
            settings.loopBlend = shouldLoop;
            AnimationUtility.SetAnimationClipSettings(clip, settings);
        }

        private static void ApplyRecommendedClipSettings(AnimationClip clip, string suggestedState)
        {
            bool shouldLoop = suggestedState == "Idle" ||
                              suggestedState == "Walk" ||
                              suggestedState == "Run" ||
                              suggestedState == "Sprint" ||
                              suggestedState == "ODM_Fly" ||
                              suggestedState == "Fall" ||
                              suggestedState == "Salute";
            ApplyRecommendedClipSettings(clip, shouldLoop);
        }

        /// <summary>
        /// Corrige o offset de cena Mixamo (+11.03m em idle_1 / +10.84m em walk) removendo a média de Hips.y
        /// e preservando apenas o balanço vertical relativo (dy) limitado por clampMeters.
        /// </summary>
        public static bool StripMixamoHipsHeightOffset(AnimationClip clip, bool keepRelativeBob, float clampMeters, out float removedOffset)
        {
            removedOffset = 0f;
            if (clip == null) return false;

            EditorCurveBinding[] bindings = AnimationUtility.GetCurveBindings(clip);
            bool modified = false;

            foreach (EditorCurveBinding b in bindings)
            {
                if (!b.propertyName.Equals("m_LocalPosition.y", StringComparison.Ordinal)) continue;
                if (!b.path.EndsWith("mixamorig:Hips", StringComparison.OrdinalIgnoreCase)) continue;

                AnimationCurve curve = AnimationUtility.GetEditorCurve(clip, b);
                if (curve == null || curve.length == 0) continue;

                Keyframe[] keys = curve.keys;
                float sum = 0f;
                for (int i = 0; i < keys.Length; i++) sum += keys[i].value;
                float mean = sum / keys.Length;

                // Se houver offset alto (> 2.0m ou se keepRelativeBob for solicitado)
                if (Mathf.Abs(mean) > 2.0f || !keepRelativeBob)
                {
                    removedOffset = mean;
                    float targetBase = Mathf.Abs(mean) > 2.0f ? 0.86f : mean;
                    for (int i = 0; i < keys.Length; i++)
                    {
                        float dy = keepRelativeBob ? Mathf.Clamp(keys[i].value - mean, -clampMeters, clampMeters) : 0f;
                        keys[i].value = targetBase + dy;
                        keys[i].inTangent = 0f;
                        keys[i].outTangent = 0f;
                    }
                    curve.keys = keys;
                    AnimationUtility.SetEditorCurve(clip, b, curve);
                    modified = true;
                }
            }
            return modified;
        }

        public static List<AnimationClip> ConvertConfiguredBindingsToMecanim(
            ODMProjectProfile profile,
            out List<string> log)
        {
            log = new List<string>();
            List<AnimationClip> results = new List<AnimationClip>();
            if (profile == null) return results;

            profile.EnsureDefaultAnimationsIfEmpty();
            ODMAssetCatalog.EnsureFolderPath(profile.convertedClipsFolder);

            foreach (AnimationStateBinding binding in profile.animationBindings)
            {
                if (binding == null || !binding.enabled || binding.clip == null) continue;

                string safeName = binding.clip.name.Replace(" ", "_").Replace("_Mecanim", "");
                string targetPath = $"{profile.convertedClipsFolder}/{safeName}_Mecanim.anim";
                AnimationClip existing = AssetDatabase.LoadAssetAtPath<AnimationClip>(targetPath);

                AnimationClip working;
                if (!binding.clip.legacy && !binding.stripSceneHeightOffset)
                {
                    results.Add(binding.clip);
                    continue;
                }

                AnimationClip clone = UnityEngine.Object.Instantiate(binding.clip);
                clone.name = safeName + "_Mecanim";
                clone.legacy = false;
                ApplyRecommendedClipSettings(clone, binding.loop);

                if (binding.stripSceneHeightOffset &&
                    StripMixamoHipsHeightOffset(clone, binding.enableHipsBob, binding.hipsBobClampMeters, out float removedY))
                {
                    log.Add($"[{binding.stateId}] Offset Hips.y corrigido (média removida: {removedY:F2}m, bob={(binding.enableHipsBob ? "ON" : "OFF")}).");
                }

                if (existing != null)
                {
                    EditorUtility.CopySerialized(clone, existing);
                    EditorUtility.SetDirty(existing);
                    UnityEngine.Object.DestroyImmediate(clone);
                    working = existing;
                }
                else
                {
                    AssetDatabase.CreateAsset(clone, targetPath);
                    working = clone;
                }

                binding.clip = working;
                results.Add(working);
                log.Add($"[OK] {binding.displayLabel} -> {targetPath} (loop={binding.loop}, speed={binding.playbackSpeed:F2})");
            }

            EditorUtility.SetDirty(profile);
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            return results;
        }

        public static AnimatorController BuildPlayerAnimatorController(
            ODMProjectProfile profile,
            ODMAssetSnapshot snapshot,
            out List<string> report)
        {
            report = new List<string>();
            if (profile == null) return null;

            profile.EnsureDefaultAnimationsIfEmpty();
            AutoPopulateAnimationBindings(profile, snapshot, overwriteExisting: false);

            // Converte os 12 estados configurados (removendo offset +11m de idle_1/walk!)
            List<AnimationClip> mecanimClips = ConvertConfiguredBindingsToMecanim(profile, out List<string> convLog);
            report.AddRange(convLog);

            // Também garante fallback para quaisquer outros clips legados encontrados
            if (mecanimClips.Count == 0)
            {
                mecanimClips = ConvertLegacyCharacterClips(profile, snapshot, out List<string> fallbackLog);
                report.AddRange(fallbackLog);
            }

            ODMAssetCatalog.EnsureFolderPath(profile.controllersFolder);
            string controllerPath = $"{profile.controllersFolder}/ODM_PlayerController.controller";

            AnimatorController controller = AssetDatabase.LoadAssetAtPath<AnimatorController>(controllerPath);
            if (controller == null)
            {
                controller = AnimatorController.CreateAnimatorControllerAtPath(controllerPath);
            }
            else
            {
                while (controller.layers.Length > 1)
                    controller.RemoveLayer(controller.layers.Length - 1);
                AnimatorStateMachine existingBase = controller.layers[0].stateMachine;
                foreach (var st in existingBase.states.ToArray())
                    existingBase.RemoveState(st.state);
                foreach (var tr in existingBase.anyStateTransitions.ToArray())
                    existingBase.RemoveAnyStateTransition(tr);
            }

            // Parâmetros sincronizados com ODMCharacterAnimationBridge + scripts existentes
            EnsureParameter(controller, "Speed", AnimatorControllerParameterType.Float);
            EnsureParameter(controller, "VerticalSpeed", AnimatorControllerParameterType.Float);
            EnsureParameter(controller, "IsGrounded", AnimatorControllerParameterType.Bool);
            EnsureParameter(controller, "IsRunning", AnimatorControllerParameterType.Bool);
            EnsureParameter(controller, "IsSprinting", AnimatorControllerParameterType.Bool);
            EnsureParameter(controller, "IsFlying", AnimatorControllerParameterType.Bool);
            EnsureParameter(controller, "IsFalling", AnimatorControllerParameterType.Bool);
            EnsureParameter(controller, "IsCrouching", AnimatorControllerParameterType.Bool);
            EnsureParameter(controller, "LeftHookActive", AnimatorControllerParameterType.Bool);
            EnsureParameter(controller, "RightHookActive", AnimatorControllerParameterType.Bool);
            EnsureParameter(controller, "IsBoosting", AnimatorControllerParameterType.Bool);
            EnsureParameter(controller, "SaluteActive", AnimatorControllerParameterType.Bool);
            EnsureParameter(controller, "TiltX", AnimatorControllerParameterType.Float);
            EnsureParameter(controller, "TiltZ", AnimatorControllerParameterType.Float);
            EnsureParameter(controller, "Jump", AnimatorControllerParameterType.Trigger);
            EnsureParameter(controller, "Attack", AnimatorControllerParameterType.Trigger);
            EnsureParameter(controller, "AttackIndex", AnimatorControllerParameterType.Int);
            EnsureParameter(controller, "ReloadGas", AnimatorControllerParameterType.Trigger);
            EnsureParameter(controller, "Salute", AnimatorControllerParameterType.Trigger);
            EnsureParameter(controller, "Hit", AnimatorControllerParameterType.Trigger);
            EnsureParameter(controller, "Die", AnimatorControllerParameterType.Trigger);

            // Monta mapa a partir de profile.animationBindings (fonte de verdade configurável!)
            Dictionary<string, AnimationClip> mapped = MapClipsToStates(mecanimClips);
            Dictionary<string, AnimationStateBinding> bindingByState = new Dictionary<string, AnimationStateBinding>(StringComparer.OrdinalIgnoreCase);

            foreach (AnimationStateBinding b in profile.animationBindings)
            {
                if (b == null || !b.enabled) continue;
                bindingByState[b.animatorStateName] = b;
                if (b.clip != null)
                    mapped[b.animatorStateName] = b.clip;
            }

            float SpeedOf(string stateName) =>
                bindingByState.TryGetValue(stateName, out var b) ? Mathf.Max(0.1f, b.playbackSpeed) : 1f;
            float FadeOf(string stateName, float fallback) =>
                bindingByState.TryGetValue(stateName, out var b) ? Mathf.Max(0.02f, b.transitionDuration) : fallback;

            AnimatorStateMachine baseSM = controller.layers[0].stateMachine;
            AnimatorState locomotionState = BuildLocomotionState(controller, baseSM, mapped, bindingByState, report);
            baseSM.defaultState = locomotionState;

            // Estados aéreos (ODM_Fly & Fall)
            AnimatorState flyState = CreateStateIfClipExists(baseSM, "ODM_Fly", mapped, new Vector3(480, 0, 0), report);
            if (flyState != null) flyState.speed = SpeedOf("ODM_Fly");

            AnimatorState fallState = CreateStateIfClipExists(baseSM, "Fall", mapped, new Vector3(480, 110, 0), report);
            if (fallState != null) fallState.speed = SpeedOf("Fall");

            // Estado de Saudação (toggle via G / SaluteActive)
            AnimatorState saluteState = CreateStateIfClipExists(baseSM, "Salute", mapped, new Vector3(-40, 100, 0), report);
            if (saluteState != null)
            {
                saluteState.speed = SpeedOf("Salute");
                var toSalute = locomotionState.AddTransition(saluteState);
                toSalute.hasExitTime = false;
                toSalute.duration = FadeOf("Salute", 0.2f);
                toSalute.AddCondition(AnimatorConditionMode.If, 0f, "SaluteActive");

                var fromSalute = saluteState.AddTransition(locomotionState);
                fromSalute.hasExitTime = false;
                fromSalute.duration = 0.16f;
                fromSalute.AddCondition(AnimatorConditionMode.IfNot, 0f, "SaluteActive");
            }

            // Estados preparados sem clip (não inventa AnimationClips)
            AnimatorState jumpPlaceholder = CreatePreparedEmptyState(baseSM, "Jump [SEM CLIP]", new Vector3(220, -100, 0), report);
            AnimatorState landPlaceholder = CreatePreparedEmptyState(baseSM, "Land [SEM CLIP]", new Vector3(480, -100, 0), report);

            if (jumpPlaceholder != null)
            {
                var toJump = locomotionState.AddTransition(jumpPlaceholder);
                toJump.hasExitTime = false;
                toJump.duration = 0.05f;
                toJump.AddCondition(AnimatorConditionMode.If, 0f, "Jump");

                var jumpToAir = jumpPlaceholder.AddTransition(fallState != null ? fallState : locomotionState);
                jumpToAir.hasExitTime = true;
                jumpToAir.exitTime = 0.9f;
                jumpToAir.duration = 0.08f;
            }

            if (landPlaceholder != null && fallState != null)
            {
                var fallToLand = fallState.AddTransition(landPlaceholder);
                fallToLand.hasExitTime = false;
                fallToLand.duration = 0.06f;
                fallToLand.AddCondition(AnimatorConditionMode.If, 0f, "IsGrounded");

                var landToLoco = landPlaceholder.AddTransition(locomotionState);
                landToLoco.hasExitTime = true;
                landToLoco.exitTime = 0.85f;
                landToLoco.duration = profile.locomotionTransitionDuration;
            }

            if (flyState != null)
            {
                var toFly = locomotionState.AddTransition(flyState);
                toFly.hasExitTime = false;
                toFly.duration = FadeOf("ODM_Fly", profile.airTransitionDuration);
                toFly.AddCondition(AnimatorConditionMode.If, 0f, "IsFlying");

                var toFlyL = locomotionState.AddTransition(flyState);
                toFlyL.hasExitTime = false;
                toFlyL.duration = FadeOf("ODM_Fly", profile.airTransitionDuration);
                toFlyL.AddCondition(AnimatorConditionMode.If, 0f, "LeftHookActive");

                var toFlyR = locomotionState.AddTransition(flyState);
                toFlyR.hasExitTime = false;
                toFlyR.duration = FadeOf("ODM_Fly", profile.airTransitionDuration);
                toFlyR.AddCondition(AnimatorConditionMode.If, 0f, "RightHookActive");

                var flyToGround = flyState.AddTransition(locomotionState);
                flyToGround.hasExitTime = false;
                flyToGround.duration = profile.locomotionTransitionDuration;
                flyToGround.AddCondition(AnimatorConditionMode.If, 0f, "IsGrounded");
                flyToGround.AddCondition(AnimatorConditionMode.IfNot, 0f, "IsFlying");
                flyToGround.AddCondition(AnimatorConditionMode.IfNot, 0f, "LeftHookActive");
                flyToGround.AddCondition(AnimatorConditionMode.IfNot, 0f, "RightHookActive");

                if (fallState != null)
                {
                    var flyToFall = flyState.AddTransition(fallState);
                    flyToFall.hasExitTime = false;
                    flyToFall.duration = FadeOf("Fall", profile.airTransitionDuration);
                    flyToFall.AddCondition(AnimatorConditionMode.If, 0f, "IsFalling");
                    flyToFall.AddCondition(AnimatorConditionMode.IfNot, 0f, "LeftHookActive");
                    flyToFall.AddCondition(AnimatorConditionMode.IfNot, 0f, "RightHookActive");
                }
            }

            if (fallState != null)
            {
                var toFall = locomotionState.AddTransition(fallState);
                toFall.hasExitTime = false;
                toFall.duration = FadeOf("Fall", profile.airTransitionDuration);
                toFall.AddCondition(AnimatorConditionMode.IfNot, 0f, "IsGrounded");
                toFall.AddCondition(AnimatorConditionMode.IfNot, 0f, "LeftHookActive");
                toFall.AddCondition(AnimatorConditionMode.IfNot, 0f, "RightHookActive");

                var fallToGround = fallState.AddTransition(locomotionState);
                fallToGround.hasExitTime = false;
                fallToGround.duration = profile.locomotionTransitionDuration;
                fallToGround.AddCondition(AnimatorConditionMode.If, 0f, "IsGrounded");

                if (flyState != null)
                {
                    var fallToFly = fallState.AddTransition(flyState);
                    fallToFly.hasExitTime = false;
                    fallToFly.duration = FadeOf("ODM_Fly", profile.airTransitionDuration);
                    fallToFly.AddCondition(AnimatorConditionMode.If, 0f, "IsFlying");
                }
            }

            // Estados de ação (Attack_1/2/3, Reload_Gas, Hit, Die) com velocidades & crossfades do profile
            if (profile.enableAttackLayer)
            {
                BuildActionStatesOnBaseLayer(baseSM, locomotionState, mapped, bindingByState, report);
            }

            report.Add("--- Verificação dos 12 estados configuráveis ---");
            foreach (AnimationStateBinding b in profile.animationBindings)
            {
                if (b == null) continue;
                if (b.clip != null)
                    report.Add($"[OK] {b.displayLabel} ({b.animatorStateName}) -> {b.clip.name} | speed={b.playbackSpeed:F2} | fade={b.transitionDuration:F2}s");
                else
                    report.Add($"[AUSENTE] {b.displayLabel} ({b.animatorStateName}) — esperado: {b.sourceClipHint}.anim");
            }

            profile.primaryPlayerController = controller;
            EditorUtility.SetDirty(controller);
            EditorUtility.SetDirty(profile);
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            return controller;
        }

        private static AnimatorState BuildLocomotionState(
            AnimatorController controller,
            AnimatorStateMachine sm,
            Dictionary<string, AnimationClip> mapped,
            Dictionary<string, AnimationStateBinding> bindings,
            List<string> report)
        {
            BlendTree tree = new BlendTree
            {
                name = "Locomotion_BlendTree",
                blendType = BlendTreeType.Simple1D,
                blendParameter = "Speed",
                useAutomaticThresholds = false
            };
            AssetDatabase.AddObjectToAsset(tree, controller);

            if (mapped.TryGetValue("Idle", out AnimationClip idleClip))
                tree.AddChild(idleClip, 0f);
            else
                report.Add("[AVISO] Clip 'Idle' não encontrado para Locomotion BlendTree.");

            if (mapped.TryGetValue("Walk", out AnimationClip walkClip))
                tree.AddChild(walkClip, 1.8f);

            if (mapped.TryGetValue("Run", out AnimationClip runClip))
                tree.AddChild(runClip, 4.8f);

            if (mapped.TryGetValue("Sprint", out AnimationClip sprintClip))
                tree.AddChild(sprintClip, 8.2f);

            AnimatorState state = sm.AddState("Locomotion", new Vector3(220, 40, 0));
            state.motion = tree;
            if (bindings != null && bindings.TryGetValue("Idle", out var ib))
                state.speed = Mathf.Max(0.1f, ib.playbackSpeed);
            return state;
        }

        private static AnimatorState CreateStateIfClipExists(
            AnimatorStateMachine sm,
            string stateKey,
            Dictionary<string, AnimationClip> mapped,
            Vector3 pos,
            List<string> report)
        {
            if (!mapped.TryGetValue(stateKey, out AnimationClip clip) || clip == null)
                return null;

            AnimatorState st = sm.AddState(stateKey, pos);
            st.motion = clip;
            return st;
        }

        private static AnimatorState CreatePreparedEmptyState(
            AnimatorStateMachine sm,
            string stateName,
            Vector3 pos,
            List<string> report)
        {
            AnimatorState st = sm.AddState(stateName, pos);
            st.motion = null;
            report?.Add($"[PREPARADO] Estado '{stateName}' criado sem clip (aguardando AnimationClip futuro).");
            return st;
        }

        private static void BuildActionStatesOnBaseLayer(
            AnimatorStateMachine sm,
            AnimatorState returnState,
            Dictionary<string, AnimationClip> mapped,
            Dictionary<string, AnimationStateBinding> bindings,
            List<string> report)
        {
            string[] attackKeys = { "Attack_1", "Attack_2", "Attack_3" };
            for (int i = 0; i < attackKeys.Length; i++)
            {
                AnimatorState st = CreateStateIfClipExists(sm, attackKeys[i], mapped, new Vector3(220 + i * 200, 220, 0), report);
                if (st == null) continue;

                float fade = 0.08f;
                if (bindings != null && bindings.TryGetValue(attackKeys[i], out var ab))
                {
                    st.speed = Mathf.Max(0.1f, ab.playbackSpeed);
                    fade = Mathf.Max(0.02f, ab.transitionDuration);
                }

                var tr = sm.AddAnyStateTransition(st);
                tr.hasExitTime = false;
                tr.duration = fade;
                tr.canTransitionToSelf = false;
                tr.AddCondition(AnimatorConditionMode.If, 0f, "Attack");
                tr.AddCondition(AnimatorConditionMode.Equals, i + 1, "AttackIndex");

                var exit = st.AddTransition(returnState);
                exit.hasExitTime = true;
                exit.exitTime = 0.90f;
                exit.duration = 0.12f;
            }

            AddTriggerOneShot(sm, returnState, mapped, bindings, "Reload_Gas", "ReloadGas", new Vector3(-40, 220, 0), report);
            AddTriggerOneShot(sm, returnState, mapped, bindings, "Hit", "Hit", new Vector3(220, 310, 0), report);

            AnimatorState dieState = CreateStateIfClipExists(sm, "Die", mapped, new Vector3(440, 310, 0), report);
            if (dieState != null)
            {
                var dieTr = sm.AddAnyStateTransition(dieState);
                dieTr.hasExitTime = false;
                dieTr.duration = 0.08f;
                dieTr.canTransitionToSelf = false;
                dieTr.AddCondition(AnimatorConditionMode.If, 0f, "Die");
            }
        }

        private static void AddTriggerOneShot(
            AnimatorStateMachine sm,
            AnimatorState returnState,
            Dictionary<string, AnimationClip> mapped,
            Dictionary<string, AnimationStateBinding> bindings,
            string stateKey,
            string triggerParam,
            Vector3 pos,
            List<string> report)
        {
            AnimatorState st = CreateStateIfClipExists(sm, stateKey, mapped, pos, report);
            if (st == null) return;

            float fade = 0.08f;
            if (bindings != null && bindings.TryGetValue(stateKey, out var b))
            {
                st.speed = Mathf.Max(0.1f, b.playbackSpeed);
                fade = Mathf.Max(0.02f, b.transitionDuration);
            }

            var tr = sm.AddAnyStateTransition(st);
            tr.hasExitTime = false;
            tr.duration = fade;
            tr.canTransitionToSelf = false;
            tr.AddCondition(AnimatorConditionMode.If, 0f, triggerParam);

            var exit = st.AddTransition(returnState);
            exit.hasExitTime = true;
            exit.exitTime = 0.90f;
            exit.duration = 0.12f;
        }

        private static Dictionary<string, AnimationClip> MapClipsToStates(List<AnimationClip> clips)
        {
            Dictionary<string, AnimationClip> map = new Dictionary<string, AnimationClip>(StringComparer.OrdinalIgnoreCase);

            // Ordena para priorizar nomes exatos (ex.: 'idle' antes de 'idle_0', 'run' antes de 'run_0')
            var ordered = clips
                .Where(c => c != null)
                .OrderBy(c => c.name.Replace("_Mecanim", "").Length)
                .ThenBy(c => c.name, StringComparer.OrdinalIgnoreCase);

            foreach (AnimationClip clip in ordered)
            {
                string cleanName = clip.name.Replace("_Mecanim", "");
                string state = ODMAssetCatalog.SuggestAnimatorState(cleanName, ClipUsageCategory.CharacterMixamo);
                if (string.IsNullOrEmpty(state) || state == "Extra" || state.StartsWith("(")) continue;
                if (!map.ContainsKey(state))
                    map[state] = clip;
            }
            return map;
        }

        private static void EnsureParameter(AnimatorController controller, string name, AnimatorControllerParameterType type)
        {
            foreach (var p in controller.parameters)
                if (p.name == name) return;
            controller.AddParameter(name, type);
        }

        public static RigCompatibilityReport CheckClipRigCompatibility(AnimationClip clip, Transform characterRoot)
        {
            RigCompatibilityReport report = new RigCompatibilityReport
            {
                clipName = clip != null ? clip.name : "<null>"
            };
            if (clip == null || characterRoot == null) return report;

            HashSet<string> uniquePaths = new HashSet<string>();
            EditorCurveBinding[] bindings = AnimationUtility.GetCurveBindings(clip);
            for (int i = 0; i < bindings.Length; i++)
            {
                if (!string.IsNullOrEmpty(bindings[i].path))
                    uniquePaths.Add(bindings[i].path);
            }

            report.totalBindings = uniquePaths.Count;
            foreach (string path in uniquePaths)
            {
                if (characterRoot.Find(path) != null)
                    report.matchedBindings++;
                else
                    report.missingPaths.Add(path);
            }

            return report;
        }
    }
}
#endif
