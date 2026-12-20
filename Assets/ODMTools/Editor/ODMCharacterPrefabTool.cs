#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;

namespace ODMTools.Editor
{
    public static class ODMCharacterPrefabTool
    {
        public static GameObject CreateOrUpdateConfiguredPlayerPrefab(
            ODMProjectProfile profile,
            CharacterBindingConfig config,
            out List<string> log)
        {
            log = new List<string>();
            if (profile == null) return null;

            string charName = config != null && !string.IsNullOrWhiteSpace(config.characterName)
                ? config.characterName.Trim()
                : "Player";
            string variantSuffix = config != null ? config.textureVariantSuffix : "";
            float targetHeight = config != null && config.targetHeightMeters > 0.2f
                ? config.targetHeightMeters
                : profile.characterTargetHeight;

            ODMAssetCatalog.EnsureFolderPath(profile.characterPrefabsFolder);
            ODMAssetCatalog.EnsureTagExists(profile.playerTag);
            int playerLayer = ODMAssetCatalog.EnsureLayerExists(profile.playerLayerName);
            int hookableLayer = ODMAssetCatalog.EnsureLayerExists(profile.hookableLayerName);

            // Garante prefab de cabo reutilizável
            LineRenderer cablePrefab = EnsureCablePrefab(profile, log);

            // Cria instância temporária a partir do prefab original (se existir) ou raiz vazia
            GameObject source = config != null ? config.sourcePrefab : null;
            if (source == null)
                source = FindDefaultPlayerSourcePrefab();

            GameObject root = new GameObject($"ODM_{charName}");
            root.tag = profile.playerTag;
            if (playerLayer >= 0) root.layer = playerLayer;

            GameObject modelInstance = null;
            if (source != null)
            {
                modelInstance = (GameObject)PrefabUtility.InstantiatePrefab(source);
                if (modelInstance == null)
                    modelInstance = UnityEngine.Object.Instantiate(source);

                PrefabUtility.UnpackPrefabInstance(modelInstance, PrefabUnpackMode.Completely, InteractionMode.AutomatedAction);
                modelInstance.name = "CharacterModel_" + charName;
                modelInstance.transform.SetParent(root.transform, false);
                modelInstance.transform.localPosition = Vector3.zero;
                modelInstance.transform.localRotation = Quaternion.identity;
                log.Add($"Modelo base instanciado de: {AssetDatabase.GetAssetPath(source)}");
            }
            else
            {
                log.Add("AVISO: Nenhum prefab fonte encontrado (ex.: player.prefab). Criada hierarquia pronta para acoplar o modelo.");
            }

            // Limpeza segura de Missing Scripts e colliders internos conflitantes
            if (modelInstance != null)
            {
                if (profile.removeMissingScriptsOnConfigure)
                {
                    int removed = RemoveMissingScriptsRecursive(modelInstance);
                    if (removed > 0) log.Add($"Removidos {removed} Missing Scripts herdados do prefab original.");
                }

                // Remove CharacterController/Rigidbody duplicados internos no modelo e Legacy Animation conflitante
                RemoveDuplicatePhysicsInsideModel(modelInstance, log);
                foreach (Animation legacyAnim in modelInstance.GetComponentsInChildren<Animation>(true))
                    UnityEngine.Object.DestroyImmediate(legacyAnim);
                foreach (SkinnedMeshRenderer smr in modelInstance.GetComponentsInChildren<SkinnedMeshRenderer>(true))
                    smr.updateWhenOffscreen = true;

                // Aplica materiais gerados apenas onde faltar material ou houver shader quebrado
                if (profile.autoAssignMaterialsToPrefabs)
                {
                    int mats = ODMMaterialAutomation.AutoAssignMaterialsToHierarchy(modelInstance, profile, variantSuffix, onlyMissing: true);
                    log.Add($"Materiais atribuídos/corrigidos no modelo: {mats}");
                }

                // Normaliza escala usando bounds reais dos renderers
                NormalizeCharacterScale(modelInstance, targetHeight, log);
            }

            // Física: CharacterController (evita conflito com Rigidbody dinâmico)
            CharacterController cc = root.GetComponent<CharacterController>();
            if (cc == null) cc = root.AddComponent<CharacterController>();
            cc.height = Mathf.Clamp(targetHeight, 1.4f, 2.2f);
            cc.radius = Mathf.Clamp(targetHeight * 0.2f, 0.25f, 0.45f);
            cc.center = new Vector3(0f, cc.height * 0.5f, 0f);
            cc.slopeLimit = 45f;
            cc.stepOffset = 0.35f;
            cc.skinWidth = 0.06f;

            // Pontos de referência (aproveita l_tip / r_tip / camFollow / mixamorig:Head reais quando existirem!)
            Transform leftHookOrigin = FindOrCreateAnchor(
                root.transform, modelInstance != null ? modelInstance.transform : null,
                new[] { "l_tip", "LeftHookOrigin", "left_tip" },
                "LeftHookOrigin", new Vector3(-0.34f, targetHeight * 0.65f, 0.14f), log);

            Transform rightHookOrigin = FindOrCreateAnchor(
                root.transform, modelInstance != null ? modelInstance.transform : null,
                new[] { "r_tip", "RightHookOrigin", "right_tip" },
                "RightHookOrigin", new Vector3(0.34f, targetHeight * 0.65f, 0.14f), log);

            Transform eyeAnchor = FindOrCreateAnchor(
                root.transform, modelInstance != null ? modelInstance.transform : null,
                new[] { "FirstPersonAnchor", "mixamorig:Head", "camFollow", "look" },
                "FirstPersonAnchor", new Vector3(0f, targetHeight * 0.9f, 0.08f), log);

            // Câmera principal (reaproveita ou cria filha organizada)
            GameObject camObj = FindExistingChildCamera(root.transform);
            if (camObj == null)
            {
                camObj = new GameObject("PlayerCamera");
                camObj.transform.SetParent(root.transform, false);
                camObj.transform.localPosition = new Vector3(0f, targetHeight + 0.8f, -3.5f);
            }
            camObj.tag = "MainCamera";
            Camera cam = EnsureComponent<Camera>(camObj);
            cam.nearClipPlane = 0.05f;
            cam.farClipPlane = 1200f;
            if (camObj.GetComponent<AudioListener>() == null) camObj.AddComponent<AudioListener>();

            // Integração dinâmica com scripts existentes (sem duplicar e sem travar namespace!)
            Component movement = EnsureRuntimeComponent(root, "PlayerMovement", log);
            Component playerCam = EnsureRuntimeComponent(camObj, "PlayerCamera", log);
            Component odm = EnsureRuntimeComponent(root, "ODMController", log);
            Component gas = EnsureRuntimeComponent(root, "ODMGasSystem", log);
            Component health = EnsureRuntimeComponent(root, "PlayerHealth", log);
            Component animCtrl = EnsureRuntimeComponent(root, "AnimationController", log);
            Component audioFb = EnsureRuntimeComponent(root, "ODMAudioFeedback", log);
            Component vfxCtrl = EnsureRuntimeComponent(root, "ODMVFXController", log);

            // Configura Animator exatamente no pai direto de mixamorig:Hips (sempre com Apply Root Motion = false)
            Transform rigTarget = null;
            if (modelInstance != null)
            {
                rigTarget = modelInstance.transform;
                foreach (Transform t in modelInstance.GetComponentsInChildren<Transform>(true))
                {
                    if (string.Equals(t.name, "mixamorig:Hips", StringComparison.OrdinalIgnoreCase) && t.parent != null)
                    {
                        rigTarget = t.parent;
                        break;
                    }
                }
            }
            Animator animator = rigTarget != null ? rigTarget.GetComponent<Animator>() : null;
            if (animator == null && rigTarget != null)
                animator = rigTarget.gameObject.AddComponent<Animator>();

            if (animator != null)
            {
                animator.applyRootMotion = profile.applyRootMotion;
                animator.updateMode = AnimatorUpdateMode.Normal;
                animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;

                RuntimeAnimatorController rac = config != null && config.animatorController != null
                    ? config.animatorController
                    : profile.primaryPlayerController;
                if (rac != null)
                {
                    animator.runtimeAnimatorController = rac;
                    log.Add($"Animator Controller atribuído em '{rigTarget.name}': {rac.name}");
                }
                if (config != null && config.avatar != null)
                    animator.avatar = config.avatar;
            }

            // Preenchimento das referências serializadas via SerializedObject
            int collisionMask = ~(1 << 2);
            if (playerLayer >= 0) collisionMask &= ~(1 << playerLayer);

            if (movement != null)
            {
                SetObjRef(movement, "cameraTransform", camObj.transform);
            }

            if (playerCam != null)
            {
                SetObjRef(playerCam, "target", root.transform);
                SetObjRef(playerCam, "firstPersonAnchor", eyeAnchor);
                SetLayerMask(playerCam, "collisionMask", collisionMask);
            }

            if (odm != null)
            {
                SetObjRef(odm, "playerMovement", movement);
                SetObjRef(odm, "playerCamera", playerCam);
                SetObjRef(odm, "gasSystem", gas);
                if (hookableLayer >= 0)
                    SetLayerMask(odm, "hookableLayers", 1 << hookableLayer);
                else
                    SetLayerMask(odm, "hookableLayers", collisionMask);

                SerializedObject odmSO = new SerializedObject(odm);
                ConfigureHookProperty(odmSO.FindProperty("leftHook"), leftHookOrigin, cablePrefab);
                ConfigureHookProperty(odmSO.FindProperty("rightHook"), rightHookOrigin, cablePrefab);
                odmSO.ApplyModifiedPropertiesWithoutUndo();
            }

            if (animCtrl != null)
            {
                SetObjRef(animCtrl, "animator", animator);
                SetObjRef(animCtrl, "movement", movement);
                SetObjRef(animCtrl, "odmController", odm);
                SetObjRef(animCtrl, "gasSystem", gas);
            }

            if (health != null)
            {
                SetObjRef(health, "playerMovement", movement);
                SetObjRef(health, "odmController", odm);
            }

            if (audioFb != null)
            {
                SetObjRef(audioFb, "odmController", odm);
                SetObjRef(audioFb, "playerMovement", movement);
                SetObjRef(audioFb, "gasSystem", gas);
            }

            if (vfxCtrl != null)
            {
                SetObjRef(vfxCtrl, "odmController", odm);
                SetObjRef(vfxCtrl, "playerMovement", movement);
                SetObjRef(vfxCtrl, "gasSystem", gas);
            }

            string savePath = $"{profile.characterPrefabsFolder}/ODM_{charName}.prefab";
            GameObject savedPrefab = PrefabUtility.SaveAsPrefabAsset(root, savePath);
            UnityEngine.Object.DestroyImmediate(root);

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            log.Add($"Prefab configurado salvo em: {savePath}");
            Selection.activeObject = savedPrefab;
            return savedPrefab;
        }

        public static LineRenderer EnsureCablePrefab(ODMProjectProfile profile, List<string> log)
        {
            string cablePath = $"{profile.characterPrefabsFolder}/ODM_Cable.prefab";
            GameObject existing = AssetDatabase.LoadAssetAtPath<GameObject>(cablePath);
            if (existing != null)
            {
                LineRenderer existingLR = existing.GetComponent<LineRenderer>();
                if (existingLR != null) return existingLR;
            }

            RenderPipelineMode mode = ODMMaterialAutomation.ResolvePipeline(profile);
            Material cableMat = ODMMaterialAutomation.EnsureCableMaterial(profile, mode);

            GameObject go = new GameObject("ODM_Cable");
            LineRenderer lr = go.AddComponent<LineRenderer>();
            lr.useWorldSpace = true;
            lr.positionCount = 2;
            lr.startWidth = 0.025f;
            lr.endWidth = 0.015f;
            lr.material = cableMat;
            lr.numCapVertices = 4;
            lr.numCornerVertices = 2;
            lr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            lr.receiveShadows = false;
            lr.enabled = false;

            GameObject prefab = PrefabUtility.SaveAsPrefabAsset(go, cablePath);
            UnityEngine.Object.DestroyImmediate(go);
            log?.Add($"Prefab de cabo criado: {cablePath}");
            return prefab.GetComponent<LineRenderer>();
        }

        public static int RemoveMissingScriptsRecursive(GameObject root)
        {
            if (root == null) return 0;
            int total = 0;
            Transform[] all = root.GetComponentsInChildren<Transform>(true);
            for (int i = 0; i < all.Length; i++)
                total += GameObjectUtility.RemoveMonoBehavioursWithMissingScript(all[i].gameObject);
            return total;
        }

        private static void RemoveDuplicatePhysicsInsideModel(GameObject modelRoot, List<string> log)
        {
            foreach (CharacterController cc in modelRoot.GetComponentsInChildren<CharacterController>(true))
            {
                UnityEngine.Object.DestroyImmediate(cc);
                log.Add("Removido CharacterController duplicado dentro do modelo visual.");
            }
            foreach (Rigidbody rb in modelRoot.GetComponentsInChildren<Rigidbody>(true))
            {
                string objName = rb.gameObject.name;
                UnityEngine.Object.DestroyImmediate(rb);
                log.Add($"Removido Rigidbody interno conflitante em '{objName}'.");
            }
        }

        private static void NormalizeCharacterScale(GameObject modelRoot, float targetHeight, List<string> log)
        {
            Renderer[] renderers = modelRoot.GetComponentsInChildren<Renderer>(true);
            Bounds combined = new Bounds();
            bool hasBounds = false;

            foreach (Renderer r in renderers)
            {
                if (r is ParticleSystemRenderer || r is TrailRenderer || r is LineRenderer) continue;
                if (!hasBounds) { combined = r.bounds; hasBounds = true; }
                else combined.Encapsulate(r.bounds);
            }

            if (!hasBounds || combined.size.y < 0.05f) return;

            float ratio = targetHeight / combined.size.y;
            if (ratio < 0.85f || ratio > 1.15f)
            {
                modelRoot.transform.localScale *= ratio;
                log.Add($"Escala ajustada automaticamente (altura original: {combined.size.y:F2}m -> alvo: {targetHeight:F2}m, fator: {ratio:F3}).");
            }
            else
            {
                log.Add($"Escala validada: {combined.size.y:F2}m (dentro da faixa esperada para {targetHeight:F2}m).");
            }
        }

        private static Transform FindOrCreateAnchor(
            Transform playerRoot,
            Transform modelRoot,
            string[] candidateNames,
            string fallbackName,
            Vector3 fallbackLocalPos,
            List<string> log)
        {
            if (modelRoot != null && candidateNames != null)
            {
                Transform[] all = modelRoot.GetComponentsInChildren<Transform>(true);
                foreach (string name in candidateNames)
                {
                    foreach (Transform t in all)
                    {
                        if (string.Equals(t.name, name, StringComparison.OrdinalIgnoreCase))
                        {
                            log.Add($"Âncora '{fallbackName}' conectada ao osso/transform real '{t.name}'.");
                            return t;
                        }
                    }
                }
            }

            Transform existing = playerRoot.Find(fallbackName);
            if (existing != null) return existing;

            GameObject go = new GameObject(fallbackName);
            go.transform.SetParent(playerRoot, false);
            go.transform.localPosition = fallbackLocalPos;
            log.Add($"Âncora '{fallbackName}' criada na posição padrão {fallbackLocalPos}.");
            return go.transform;
        }

        private static GameObject FindExistingChildCamera(Transform root)
        {
            Camera cam = root.GetComponentInChildren<Camera>(true);
            return cam != null ? cam.gameObject : null;
        }

        private static GameObject FindDefaultPlayerSourcePrefab()
        {
            string[] guids = AssetDatabase.FindAssets("player t:Prefab", new[] { "Assets" });
            foreach (string guid in guids)
            {
                string path = AssetDatabase.GUIDToAssetPath(guid);
                if (path.Contains("/ODM_Generated/")) continue;
                GameObject go = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                if (go != null && string.Equals(go.name, "player", StringComparison.OrdinalIgnoreCase))
                    return go;
            }
            return null;
        }

        private static Component EnsureRuntimeComponent(GameObject target, string typeName, List<string> log)
        {
            Type t = ODMAssetCatalog.FindComponentType(typeName, "ODMStarter");
            if (t == null)
            {
                log.Add($"[INFO] Script '{typeName}.cs' não encontrado no projeto — etapa ignorada sem erro.");
                return null;
            }

            Component existing = target.GetComponent(t);
            if (existing != null) return existing;
            return target.AddComponent(t);
        }

        private static T EnsureComponent<T>(GameObject go) where T : Component
        {
            T c = go.GetComponent<T>();
            return c != null ? c : go.AddComponent<T>();
        }

        private static void ConfigureHookProperty(SerializedProperty hookProp, Transform origin, LineRenderer cablePrefab)
        {
            if (hookProp == null) return;
            SerializedProperty launchProp = hookProp.FindPropertyRelative("launchPoint");
            if (launchProp != null) launchProp.objectReferenceValue = origin;
            SerializedProperty linePrefabProp = hookProp.FindPropertyRelative("linePrefab");
            if (linePrefabProp != null) linePrefabProp.objectReferenceValue = cablePrefab;
        }

        private static void SetObjRef(Component target, string propName, UnityEngine.Object value)
        {
            if (target == null || value == null) return;
            SerializedObject so = new SerializedObject(target);
            SerializedProperty prop = so.FindProperty(propName);
            if (prop != null && prop.propertyType == SerializedPropertyType.ObjectReference)
            {
                prop.objectReferenceValue = value;
                so.ApplyModifiedPropertiesWithoutUndo();
            }
        }

        private static void SetLayerMask(Component target, string propName, int maskValue)
        {
            if (target == null) return;
            SerializedObject so = new SerializedObject(target);
            SerializedProperty prop = so.FindProperty(propName);
            if (prop != null && prop.propertyType == SerializedPropertyType.LayerMask)
            {
                prop.intValue = maskValue;
                so.ApplyModifiedPropertiesWithoutUndo();
            }
        }
    }
}
#endif
