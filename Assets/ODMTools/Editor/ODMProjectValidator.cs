#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace ODMTools.Editor
{
    public enum IssueSeverity
    {
        Info,
        Warning,
        Error
    }

    public class ValidationIssue
    {
        public IssueSeverity severity;
        public string category;
        public string message;
        public UnityEngine.Object targetObject;
        public string assetPath;
    }

    public static class ODMProjectValidator
    {
        public static List<ValidationIssue> RunFullValidation(ODMProjectProfile profile, ODMAssetSnapshot snapshot)
        {
            List<ValidationIssue> issues = new List<ValidationIssue>();

            if (snapshot == null)
                snapshot = ODMAssetCatalog.ScanProject();

            // 1. Camadas e tags configuradas
            if (profile != null)
            {
                if (LayerMask.NameToLayer(profile.hookableLayerName) < 0)
                {
                    issues.Add(new ValidationIssue
                    {
                        severity = IssueSeverity.Warning,
                        category = "Layers",
                        message = $"Layer '{profile.hookableLayerName}' ainda não existe no TagManager (será criada automaticamente ao gerar prefabs ambientais/player)."
                    });
                }
                if (LayerMask.NameToLayer(profile.playerLayerName) < 0)
                {
                    issues.Add(new ValidationIssue
                    {
                        severity = IssueSeverity.Info,
                        category = "Layers",
                        message = $"Layer '{profile.playerLayerName}' ainda não existe no TagManager."
                    });
                }
            }

            // 2. Ponteiros Git LFS não baixados
            foreach (string lfsPath in snapshot.lfsPointerPaths)
            {
                issues.Add(new ValidationIssue
                {
                    severity = IssueSeverity.Error,
                    category = "Git LFS",
                    message = $"Arquivo é um ponteiro Git LFS (não baixado): {lfsPath}. Execute 'git lfs pull' se precisar desse conteúdo.",
                    assetPath = lfsPath
                });
            }

            // 3. .meta órfãos (ex.: meshes/texturas referenciados sem o arquivo correspondente)
            foreach (string metaPath in snapshot.orphanedMetaPaths)
            {
                issues.Add(new ValidationIssue
                {
                    severity = IssueSeverity.Warning,
                    category = ".meta Órfão",
                    message = $"Arquivo .meta sem asset correspondente: {metaPath}",
                    assetPath = metaPath
                });
            }

            // 4. Animações Legacy
            int legacyMixamo = 0;
            foreach (AnimationClipEntry anim in snapshot.animations)
            {
                if (anim.isLegacy && anim.category == ClipUsageCategory.CharacterMixamo)
                    legacyMixamo++;
            }
            if (legacyMixamo > 0)
            {
                issues.Add(new ValidationIssue
                {
                    severity = IssueSeverity.Warning,
                    category = "Animações",
                    message = $"{legacyMixamo} AnimationClips Mixamo estão marcados como Legacy (m_Legacy: 1). Use a aba 'Animações' para converter cópias Mecanim Generic."
                });
            }

            // 5. Prefabs: Missing Scripts, shaders quebrados e escalas suspeitas
            foreach (PrefabEntry p in snapshot.prefabs)
            {
                if (p.missingScriptCount > 0)
                {
                    issues.Add(new ValidationIssue
                    {
                        severity = IssueSeverity.Error,
                        category = "Missing Script",
                        message = $"Prefab '{p.prefabName}' possui {p.missingScriptCount} Missing Script(s) ({p.assetPath}).",
                        targetObject = p.prefab,
                        assetPath = p.assetPath
                    });
                }

                if (p.missingMaterialCount > 0)
                {
                    issues.Add(new ValidationIssue
                    {
                        severity = IssueSeverity.Error,
                        category = "Material/Shader",
                        message = $"Prefab '{p.prefabName}' possui {p.missingMaterialCount} slot(s) de material ausente ou rosa ({p.assetPath}).",
                        targetObject = p.prefab,
                        assetPath = p.assetPath
                    });
                }

                if (p.prefab != null)
                {
                    ValidateSerializedReferences(p.prefab, p.assetPath, issues);
                    ValidateScale(p.prefab, profile, p.assetPath, issues);
                }
            }

            // 6. Materiais com erro de shader
            foreach (string matPath in snapshot.materialPaths)
            {
                Material m = AssetDatabase.LoadAssetAtPath<Material>(matPath);
                if (m != null && (m.shader == null || m.shader.name == "Hidden/InternalErrorShader"))
                {
                    issues.Add(new ValidationIssue
                    {
                        severity = IssueSeverity.Error,
                        category = "Shader Rosa",
                        message = $"Material com shader inválido/quebrado: {matPath}",
                        targetObject = m,
                        assetPath = matPath
                    });
                }
            }

            // 7. Cena ativa: verifica referências e duplicatas
            ValidateActiveScene(profile, issues);

            return issues;
        }

        private static void ValidateActiveScene(ODMProjectProfile profile, List<ValidationIssue> issues)
        {
            Scene scene = SceneManager.GetActiveScene();
            if (!scene.IsValid()) return;

            int sceneMissingScripts = 0;
            int mainCameras = 0;
            int playerMovements = 0;
            int odmControllers = 0;

            Type movementType = ODMAssetCatalog.FindComponentType("PlayerMovement", "ODMStarter");
            Type odmType = ODMAssetCatalog.FindComponentType("ODMController", "ODMStarter");

            foreach (GameObject root in scene.GetRootGameObjects())
            {
                foreach (Transform t in root.GetComponentsInChildren<Transform>(true))
                {
                    sceneMissingScripts += GameObjectUtility.GetMonoBehavioursWithMissingScriptCount(t.gameObject);
                    if (t.CompareTag("MainCamera") && t.GetComponent<Camera>() != null) mainCameras++;
                    if (movementType != null && t.GetComponent(movementType) != null) playerMovements++;
                    if (odmType != null && t.GetComponent(odmType) != null) odmControllers++;

                    ValidateSerializedReferences(t.gameObject, scene.path, issues, onlyLocalObject: true);
                }
            }

            if (sceneMissingScripts > 0)
            {
                issues.Add(new ValidationIssue
                {
                    severity = IssueSeverity.Error,
                    category = "Cena",
                    message = $"Cena ativa '{scene.name}' contém {sceneMissingScripts} Missing Script(s)."
                });
            }
            if (mainCameras > 1)
            {
                issues.Add(new ValidationIssue
                {
                    severity = IssueSeverity.Warning,
                    category = "Cena",
                    message = $"Foram encontradas {mainCameras} câmeras com tag MainCamera na cena ativa."
                });
            }
            if (playerMovements > 1)
            {
                issues.Add(new ValidationIssue
                {
                    severity = IssueSeverity.Warning,
                    category = "Duplicata",
                    message = $"Foram encontrados {playerMovements} componentes PlayerMovement ativos na cena."
                });
            }
            if (odmControllers > 1)
            {
                issues.Add(new ValidationIssue
                {
                    severity = IssueSeverity.Warning,
                    category = "Duplicata",
                    message = $"Foram encontrados {odmControllers} componentes ODMController ativos na cena."
                });
            }
        }

        private static void ValidateSerializedReferences(GameObject root, string assetPath, List<ValidationIssue> issues, bool onlyLocalObject = false)
        {
            string[] criticalTypes =
            {
                "ODMController",
                "PlayerMovement",
                "PlayerCamera",
                "AnimationController",
                "ODMGasSystem",
                "PlayerHealth"
            };

            string[] criticalFields =
            {
                "playerMovement",
                "playerCamera",
                "cameraTransform",
                "target",
                "animator",
                "movement",
                "odmController"
            };

            Transform[] targets = onlyLocalObject
                ? new[] { root.transform }
                : root.GetComponentsInChildren<Transform>(true);

            foreach (Transform t in targets)
            {
                MonoBehaviour[] behaviours = t.GetComponents<MonoBehaviour>();
                foreach (MonoBehaviour mb in behaviours)
                {
                    if (mb == null) continue;
                    string typeName = mb.GetType().Name;
                    bool isCritical = false;
                    for (int i = 0; i < criticalTypes.Length; i++)
                    {
                        if (typeName == criticalTypes[i]) { isCritical = true; break; }
                    }
                    if (!isCritical) continue;

                    SerializedObject so = new SerializedObject(mb);
                    for (int f = 0; f < criticalFields.Length; f++)
                    {
                        SerializedProperty prop = so.FindProperty(criticalFields[f]);
                        if (prop != null &&
                            prop.propertyType == SerializedPropertyType.ObjectReference &&
                            prop.objectReferenceValue == null)
                        {
                            issues.Add(new ValidationIssue
                            {
                                severity = IssueSeverity.Warning,
                                category = "Referência Vazia",
                                message = $"{root.name} ({typeName}): campo '{criticalFields[f]}' está nulo.",
                                targetObject = mb,
                                assetPath = assetPath
                            });
                        }
                    }
                }
            }
        }

        private static void ValidateScale(GameObject root, ODMProjectProfile profile, string assetPath, List<ValidationIssue> issues)
        {
            float maxS = profile != null ? profile.maxSuspiciousScale : 500f;
            float minS = profile != null ? profile.minSuspiciousScale : 0.001f;
            Vector3 s = root.transform.localScale;
            float maxAxis = Mathf.Max(Mathf.Abs(s.x), Mathf.Abs(s.y), Mathf.Abs(s.z));
            float minAxis = Mathf.Min(Mathf.Abs(s.x), Mathf.Abs(s.y), Mathf.Abs(s.z));

            if (maxAxis > maxS || minAxis < minS)
            {
                issues.Add(new ValidationIssue
                {
                    severity = IssueSeverity.Warning,
                    category = "Escala",
                    message = $"Escala suspeita em '{root.name}': {s} ({assetPath}).",
                    targetObject = root,
                    assetPath = assetPath
                });
            }
        }
    }
}
#endif
