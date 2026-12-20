#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace ODMTools.Editor
{
    public static class ODMEnvironmentAutomation
    {
        public static List<GameObject> BuildEnvironmentPrefabs(
            ODMProjectProfile profile,
            ODMAssetSnapshot snapshot,
            out List<string> log)
        {
            log = new List<string>();
            List<GameObject> createdPrefabs = new List<GameObject>();
            if (profile == null) return createdPrefabs;

            ODMAssetCatalog.EnsureFolderPath(profile.environmentPrefabsFolder);
            int hookableLayer = ODMAssetCatalog.EnsureLayerExists(profile.hookableLayerName);

            List<MeshEntry> envMeshes = (snapshot != null && snapshot.meshes.Count > 0)
                ? snapshot.meshes.Where(m => m.category == "Building" || m.category == "Wall" || m.category == "Prop").ToList()
                : new List<MeshEntry>();

            if (envMeshes.Count == 0)
            {
                log.Add("Nenhum mesh ambiental encontrado. Execute 'Escanear Projeto' primeiro.");
                return createdPrefabs;
            }

            try
            {
                for (int i = 0; i < envMeshes.Count; i++)
                {
                    MeshEntry entry = envMeshes[i];
                    if (entry.mesh == null) continue;
                    // Ignora cubos genéricos de cena
                    if (string.Equals(entry.meshName, "Cube", StringComparison.OrdinalIgnoreCase) ||
                        entry.meshName.StartsWith("Cube_", StringComparison.OrdinalIgnoreCase))
                        continue;

                    EditorUtility.DisplayProgressBar(
                        "ODM Project Manager",
                        $"Criando prefab ambiental ({i + 1}/{envMeshes.Count}): {entry.meshName}",
                        (float)i / Mathf.Max(1, envMeshes.Count));

                    EnvironmentPrefabRule rule = FindRuleForMesh(profile, entry.meshName);
                    string categoryFolder = rule != null ? rule.category : entry.category;
                    string folder = $"{profile.environmentPrefabsFolder}/{categoryFolder}";
                    ODMAssetCatalog.EnsureFolderPath(folder);

                    GameObject go = new GameObject("Env_" + SanitizeFileName(entry.meshName));
                    MeshFilter mf = go.AddComponent<MeshFilter>();
                    mf.sharedMesh = entry.mesh;

                    MeshRenderer mr = go.AddComponent<MeshRenderer>();
                    Material mat = ODMMaterialAutomation.FindBestMaterialForName(entry.meshName, "", profile);
                    if (mat != null)
                        mr.sharedMaterial = mat;
                    else
                        log.Add($"[AVISO] Material automático não encontrado para '{entry.meshName}' — gere os materiais na aba Materiais.");

                    bool addCol = rule != null ? rule.addMeshCollider : profile.addMeshCollidersToBuildings;
                    bool isHookable = rule != null ? rule.isHookable : true;
                    bool isStatic = rule != null ? rule.isStatic : profile.markBuildingsStatic;
                    float scale = (rule != null ? rule.uniformScale : 1f) * profile.environmentGlobalScale;

                    go.transform.localScale = Vector3.one * Mathf.Max(0.01f, scale);

                    if (addCol)
                    {
                        MeshCollider mc = go.AddComponent<MeshCollider>();
                        mc.sharedMesh = entry.mesh;
                        mc.convex = false;
                    }

                    if (isHookable && hookableLayer >= 0)
                        go.layer = hookableLayer;

                    if (isStatic)
                        GameObjectUtility.SetStaticEditorFlags(go, StaticEditorFlags.BatchingStatic | StaticEditorFlags.ContributeGI | StaticEditorFlags.OccludeeStatic | StaticEditorFlags.OccluderStatic);

                    string savePath = $"{folder}/Env_{SanitizeFileName(entry.meshName)}.prefab";
                    GameObject saved = PrefabUtility.SaveAsPrefabAsset(go, savePath);
                    UnityEngine.Object.DestroyImmediate(go);

                    if (saved != null)
                    {
                        createdPrefabs.Add(saved);
                        log.Add($"Prefab ambiental salvo: {savePath} (Layer: {(isHookable && hookableLayer >= 0 ? profile.hookableLayerName : "Default")})");
                    }
                }
            }
            finally
            {
                EditorUtility.ClearProgressBar();
            }

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            return createdPrefabs;
        }

        /// <summary>
        /// Preenche automaticamente o ProceduralTerrainConfig (caso exista no projeto)
        /// com os prefabs ambientais recém-criados, preservando a arquitetura procedural existente.
        /// </summary>
        public static int PopulateProceduralTerrainConfigs(ODMProjectProfile profile, List<GameObject> envPrefabs, out List<string> log)
        {
            log = new List<string>();
            if (envPrefabs == null || envPrefabs.Count == 0)
            {
                log.Add("Nenhum prefab ambiental disponível para popular a geração procedural.");
                return 0;
            }

            string[] guids = AssetDatabase.FindAssets("t:ProceduralTerrainConfig", new[] { "Assets" });
            if (guids == null || guids.Length == 0)
            {
                log.Add("[INFO] Nenhum asset ProceduralTerrainConfig encontrado no projeto. Prefabs prontos em " + profile.environmentPrefabsFolder);
                return 0;
            }

            int updatedConfigs = 0;
            foreach (string guid in guids)
            {
                string path = AssetDatabase.GUIDToAssetPath(guid);
                UnityEngine.Object config = AssetDatabase.LoadMainAssetAtPath(path);
                if (config == null) continue;

                SerializedObject so = new SerializedObject(config);
                SerializedProperty listProp = so.FindProperty("spawnablePrefabs");
                if (listProp == null || !listProp.isArray)
                {
                    log.Add($"[AVISO] Propriedade 'spawnablePrefabs' não encontrada em {path}.");
                    continue;
                }

                // Coleta prefabs já existentes para não duplicar
                HashSet<GameObject> existing = new HashSet<GameObject>();
                for (int i = 0; i < listProp.arraySize; i++)
                {
                    SerializedProperty elem = listProp.GetArrayElementAtIndex(i);
                    SerializedProperty pRef = elem.FindPropertyRelative("prefab");
                    if (pRef != null && pRef.objectReferenceValue is GameObject g)
                        existing.Add(g);
                }

                int added = 0;
                foreach (GameObject prefab in envPrefabs)
                {
                    if (existing.Contains(prefab)) continue;
                    EnvironmentPrefabRule rule = FindRuleForMesh(profile, prefab.name);

                    int idx = listProp.arraySize;
                    listProp.InsertArrayElementAtIndex(idx);
                    SerializedProperty elem = listProp.GetArrayElementAtIndex(idx);

                    SetRelativeObj(elem, "prefab", prefab);
                    SetRelativeString(elem, "label", prefab.name);
                    SetRelativeFloat(elem, "weight", rule != null ? rule.spawnWeight : 1f);
                    SetRelativeFloat(elem, "minSpacing", rule != null ? rule.minSpacing : 14f);
                    SetRelativeBool(elem, "alignToNormal", false);
                    added++;
                }

                if (added > 0)
                {
                    so.ApplyModifiedProperties();
                    EditorUtility.SetDirty(config);
                    updatedConfigs++;
                    log.Add($"Atualizado {path}: +{added} prefabs ambientais adicionados à geração procedural.");
                }
                else
                {
                    log.Add($"{path} já continha todos os prefabs ambientais.");
                }
            }

            if (updatedConfigs > 0) AssetDatabase.SaveAssets();
            return updatedConfigs;
        }

        /// <summary>
        /// Organiza a hierarquia da cena ativa sem quebrar relações pai/filho críticas.
        /// </summary>
        public static void OrganizeActiveSceneHierarchy(out List<string> log)
        {
            log = new List<string>();
            Scene scene = SceneManager.GetActiveScene();
            if (!scene.IsValid())
            {
                log.Add("Nenhuma cena ativa válida.");
                return;
            }

            string[] sectionNames =
            {
                "Environment",
                "Procedural Terrain",
                "Lighting",
                "Audio",
                "UI"
            };

            Dictionary<string, Transform> sections = new Dictionary<string, Transform>();
            foreach (string sName in sectionNames)
                sections[sName] = GetOrCreateRootGroup(scene, sName);

            GameObject[] roots = scene.GetRootGameObjects();
            int moved = 0;

            foreach (GameObject go in roots)
            {
                if (sections.Values.Any(t => t.gameObject == go)) continue;
                string lower = go.name.ToLowerInvariant();

                // Não reparenta o Player ou a Câmera principal caso já tenham hierarquia própria
                if (go.CompareTag("Player") || lower.Contains("odm_player"))
                    continue;
                if (go.CompareTag("MainCamera") || go.GetComponent<Camera>() != null)
                    continue;

                if (go.GetComponent<Light>() != null || lower.Contains("probe") || lower.Contains("volume"))
                {
                    Undo.SetTransformParent(go.transform, sections["Lighting"], "Organize Scene");
                    moved++;
                }
                else if (go.GetComponent<Canvas>() != null || lower.Contains("eventsystem") || lower.Contains("hud"))
                {
                    Undo.SetTransformParent(go.transform, sections["UI"], "Organize Scene");
                    moved++;
                }
                else if (go.GetComponent<AudioSource>() != null || lower.Contains("audio"))
                {
                    Undo.SetTransformParent(go.transform, sections["Audio"], "Organize Scene");
                    moved++;
                }
                else if (lower.Contains("terrain") || lower.Contains("procedural"))
                {
                    Undo.SetTransformParent(go.transform, sections["Procedural Terrain"], "Organize Scene");
                    moved++;
                }
                else if (lower.StartsWith("env_") || lower.Contains("wall") || lower.Contains("building") || lower.Contains("scenario"))
                {
                    Undo.SetTransformParent(go.transform, sections["Environment"], "Organize Scene");
                    moved++;
                }
            }

            EditorSceneManager.MarkSceneDirty(scene);
            log.Add($"Hierarquia organizada ({moved} objetos agrupados). Grupos garantidos: Environment, Procedural Terrain, Lighting, Audio, UI.");
        }

        private static Transform GetOrCreateRootGroup(Scene scene, string name)
        {
            foreach (GameObject go in scene.GetRootGameObjects())
                if (string.Equals(go.name, name, StringComparison.OrdinalIgnoreCase))
                    return go.transform;

            GameObject group = new GameObject(name);
            Undo.RegisterCreatedObjectUndo(group, "Create Scene Group " + name);
            return group.transform;
        }

        private static EnvironmentPrefabRule FindRuleForMesh(ODMProjectProfile profile, string meshName)
        {
            string lower = (meshName ?? "").ToLowerInvariant();
            return profile.environmentRules.FirstOrDefault(r =>
                !string.IsNullOrEmpty(r.meshKeyword) &&
                lower.Contains(r.meshKeyword.ToLowerInvariant()));
        }

        private static string SanitizeFileName(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return "Mesh";
            foreach (char c in System.IO.Path.GetInvalidFileNameChars())
                raw = raw.Replace(c, '_');
            return raw.Replace(' ', '_');
        }

        private static void SetRelativeObj(SerializedProperty parent, string field, UnityEngine.Object value)
        {
            SerializedProperty p = parent.FindPropertyRelative(field);
            if (p != null && p.propertyType == SerializedPropertyType.ObjectReference)
                p.objectReferenceValue = value;
        }

        private static void SetRelativeString(SerializedProperty parent, string field, string value)
        {
            SerializedProperty p = parent.FindPropertyRelative(field);
            if (p != null && p.propertyType == SerializedPropertyType.String)
                p.stringValue = value;
        }

        private static void SetRelativeFloat(SerializedProperty parent, string field, float value)
        {
            SerializedProperty p = parent.FindPropertyRelative(field);
            if (p != null && p.propertyType == SerializedPropertyType.Float)
                p.floatValue = value;
        }

        private static void SetRelativeBool(SerializedProperty parent, string field, bool value)
        {
            SerializedProperty p = parent.FindPropertyRelative(field);
            if (p != null && p.propertyType == SerializedPropertyType.Boolean)
                p.boolValue = value;
        }
    }
}
#endif
