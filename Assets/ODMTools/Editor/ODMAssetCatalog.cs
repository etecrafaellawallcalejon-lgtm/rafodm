#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using UnityEditor;
using UnityEngine;

namespace ODMTools.Editor
{
    public enum ClipUsageCategory
    {
        CharacterMixamo,
        CharacterOther,
        CameraOrVfx,
        UI,
        Unknown
    }

    public class AnimationClipEntry
    {
        public string assetPath;
        public string clipName;
        public AnimationClip clip;
        public bool isLegacy;
        public string rootPath;
        public float length;
        public bool isLooping;
        public ClipUsageCategory category;
        public string suggestedState;
    }

    public class MeshEntry
    {
        public string assetPath;
        public string meshName;
        public Mesh mesh;
        public int vertexCount;
        public Bounds bounds;
        public string category; // Character, ODM, Building, Wall, Prop, Combined, Other
    }

    public class PrefabEntry
    {
        public string assetPath;
        public string prefabName;
        public GameObject prefab;
        public int missingScriptCount;
        public int missingMaterialCount;
        public int rendererCount;
        public bool hasAnimator;
        public bool hasCharacterController;
        public bool hasRigidbody;
        public string category; // Player, Titan, VFX, Scenario, Generated, Other
    }

    public class ODMAssetSnapshot
    {
        public DateTime scanTimeUtc;
        public List<MeshEntry> meshes = new List<MeshEntry>();
        public List<string> texturePaths = new List<string>();
        public List<AnimationClipEntry> animations = new List<AnimationClipEntry>();
        public List<PrefabEntry> prefabs = new List<PrefabEntry>();
        public List<string> materialPaths = new List<string>();
        public List<string> scriptPaths = new List<string>();
        public List<string> audioPaths = new List<string>();
        public List<string> scenePaths = new List<string>();
        public List<string> controllerPaths = new List<string>();
        public List<string> orphanedMetaPaths = new List<string>();
        public List<string> lfsPointerPaths = new List<string>();

        public int LegacyClipCount => animations.Count(a => a.isLegacy);
        public int MecanimClipCount => animations.Count(a => !a.isLegacy);
        public int MixamoClipCount => animations.Count(a => a.category == ClipUsageCategory.CharacterMixamo);
        public int CharacterMeshCount => meshes.Count(m => m.category == "Character" || m.category == "ODM");
        public int EnvironmentMeshCount => meshes.Count(m => m.category == "Building" || m.category == "Wall" || m.category == "Prop");
        public int TotalMissingScriptsInPrefabs => prefabs.Sum(p => p.missingScriptCount);
        public int TotalMissingMaterialsInPrefabs => prefabs.Sum(p => p.missingMaterialCount);

        public string BuildSummaryText()
        {
            return
                $"Scan: {scanTimeUtc.ToLocalTime():yyyy-MM-dd HH:mm:ss}\n" +
                $"Meshes: {meshes.Count} (Personagem/ODM: {CharacterMeshCount}, Cenário: {EnvironmentMeshCount})\n" +
                $"Texturas: {texturePaths.Count} | Materiais: {materialPaths.Count} | Áudios: {audioPaths.Count}\n" +
                $"Animações: {animations.Count} (Legacy: {LegacyClipCount}, Mecanim: {MecanimClipCount}, Mixamo: {MixamoClipCount})\n" +
                $"Prefabs: {prefabs.Count} (Missing Scripts: {TotalMissingScriptsInPrefabs}, Materiais ausentes: {TotalMissingMaterialsInPrefabs})\n" +
                $"Scripts C#: {scriptPaths.Count} | Cenas: {scenePaths.Count} | Controllers: {controllerPaths.Count}\n" +
                $"Metas órfãos: {orphanedMetaPaths.Count} | Ponteiros Git LFS: {lfsPointerPaths.Count}";
        }
    }

    public static class ODMAssetCatalog
    {
        public const string DefaultProfilePath = "Assets/ODMTools/ODMProjectProfile.asset";

        public static ODMProjectProfile GetOrCreateDefaultProfile()
        {
            ODMProjectProfile profile = AssetDatabase.LoadAssetAtPath<ODMProjectProfile>(DefaultProfilePath);
            if (profile != null) return profile;

            string[] found = AssetDatabase.FindAssets("t:ODMProjectProfile");
            if (found != null && found.Length > 0)
            {
                string existingPath = AssetDatabase.GUIDToAssetPath(found[0]);
                profile = AssetDatabase.LoadAssetAtPath<ODMProjectProfile>(existingPath);
                if (profile != null) return profile;
            }

            EnsureFolderPath("Assets/ODMTools");
            profile = ScriptableObject.CreateInstance<ODMProjectProfile>();
            AssetDatabase.CreateAsset(profile, DefaultProfilePath);
            AssetDatabase.SaveAssets();
            return profile;
        }

        public static ODMAssetSnapshot ScanProject()
        {
            ODMAssetSnapshot snap = new ODMAssetSnapshot
            {
                scanTimeUtc = DateTime.UtcNow
            };

            try
            {
                EditorUtility.DisplayProgressBar("ODM Project Manager", "Catalogando meshes...", 0.1f);
                ScanMeshes(snap);

                EditorUtility.DisplayProgressBar("ODM Project Manager", "Catalogando texturas, materiais e áudios...", 0.3f);
                snap.texturePaths.AddRange(FindPaths("t:Texture2D"));
                snap.materialPaths.AddRange(FindPaths("t:Material"));
                snap.audioPaths.AddRange(FindPaths("t:AudioClip"));
                snap.scriptPaths.AddRange(FindPaths("t:MonoScript"));
                snap.scenePaths.AddRange(FindPaths("t:Scene"));
                snap.controllerPaths.AddRange(FindPaths("t:AnimatorController"));

                EditorUtility.DisplayProgressBar("ODM Project Manager", "Analisando animações...", 0.55f);
                ScanAnimations(snap);

                EditorUtility.DisplayProgressBar("ODM Project Manager", "Analisando prefabs...", 0.75f);
                ScanPrefabs(snap);

                EditorUtility.DisplayProgressBar("ODM Project Manager", "Verificando .meta órfãos e ponteiros Git LFS...", 0.9f);
                ScanFilesystemAnomalies(snap);
            }
            finally
            {
                EditorUtility.ClearProgressBar();
            }

            return snap;
        }

        private static List<string> FindPaths(string filter)
        {
            string[] guids = AssetDatabase.FindAssets(filter, new[] { "Assets" });
            List<string> results = new List<string>(guids.Length);
            for (int i = 0; i < guids.Length; i++)
            {
                string path = AssetDatabase.GUIDToAssetPath(guids[i]);
                if (!string.IsNullOrEmpty(path) && !path.StartsWith("Packages/", StringComparison.Ordinal))
                    results.Add(path);
            }
            results.Sort(StringComparer.OrdinalIgnoreCase);
            return results;
        }

        private static void ScanMeshes(ODMAssetSnapshot snap)
        {
            string[] guids = AssetDatabase.FindAssets("t:Mesh", new[] { "Assets" });
            HashSet<string> seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            foreach (string guid in guids)
            {
                string path = AssetDatabase.GUIDToAssetPath(guid);
                if (string.IsNullOrEmpty(path) || !seen.Add(path)) continue;

                Mesh mesh = AssetDatabase.LoadAssetAtPath<Mesh>(path);
                if (mesh == null) continue;

                snap.meshes.Add(new MeshEntry
                {
                    assetPath = path,
                    meshName = mesh.name,
                    mesh = mesh,
                    vertexCount = mesh.vertexCount,
                    bounds = mesh.bounds,
                    category = ClassifyMesh(path, mesh.name)
                });
            }

            snap.meshes.Sort((a, b) => string.Compare(a.meshName, b.meshName, StringComparison.OrdinalIgnoreCase));
        }

        public static string ClassifyMesh(string assetPath, string meshName)
        {
            string lower = (meshName ?? "").ToLowerInvariant();
            string pathLower = (assetPath ?? "").ToLowerInvariant();

            if (lower.Contains("combined mesh")) return "Combined";
            if (lower.Contains("odm") || lower.Contains("blade")) return "ODM";
            if (lower.StartsWith("24_") || lower.StartsWith("25_") || lower.StartsWith("26_") || lower.StartsWith("5_"))
                return "Character";
            if (lower.Contains("great_wall") || lower.Contains("wall")) return "Wall";
            if (lower.Contains("bakery") || lower.Contains("barrack") || lower.Contains("dom") ||
                lower.Contains("ironworks") || lower.Contains("marketpace") || lower.Contains("marketplace") ||
                lower.Contains("quarry") || lower.Contains("sawmill") || lower.Contains("smith") ||
                lower.Contains("warehouse") || lower.Contains("windmill"))
                return "Building";
            if (lower.Contains("fan") || lower.Contains("detale") || lower.Contains("cube"))
                return "Prop";
            if (pathLower.Contains("titan") || lower.Contains("titan"))
                return "Titan";
            return "Other";
        }

        private static void ScanAnimations(ODMAssetSnapshot snap)
        {
            string[] guids = AssetDatabase.FindAssets("t:AnimationClip", new[] { "Assets" });
            HashSet<string> seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            foreach (string guid in guids)
            {
                string path = AssetDatabase.GUIDToAssetPath(guid);
                if (string.IsNullOrEmpty(path) || !path.EndsWith(".anim", StringComparison.OrdinalIgnoreCase)) continue;
                if (!seen.Add(path)) continue;

                AnimationClip clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(path);
                if (clip == null) continue;

                string rootPath = ExtractPrimaryBoneRoot(clip);
                ClipUsageCategory cat = ClassifyAnimationClip(clip.name, rootPath);
                snap.animations.Add(new AnimationClipEntry
                {
                    assetPath = path,
                    clipName = clip.name,
                    clip = clip,
                    isLegacy = clip.legacy,
                    rootPath = rootPath,
                    length = clip.length,
                    isLooping = AnimationUtility.GetAnimationClipSettings(clip).loopTime,
                    category = cat,
                    suggestedState = SuggestAnimatorState(clip.name, cat)
                });
            }

            snap.animations.Sort((a, b) => string.Compare(a.clipName, b.clipName, StringComparison.OrdinalIgnoreCase));
        }

        public static string ExtractPrimaryBoneRoot(AnimationClip clip)
        {
            if (clip == null) return "<null>";
            EditorCurveBinding[] bindings = AnimationUtility.GetCurveBindings(clip);
            for (int i = 0; i < bindings.Length; i++)
            {
                string p = bindings[i].path;
                if (string.IsNullOrEmpty(p)) continue;
                int slash = p.IndexOf('/');
                return slash > 0 ? p.Substring(0, slash) : p;
            }
            return "<root>";
        }

        public static ClipUsageCategory ClassifyAnimationClip(string clipName, string rootPath)
        {
            string lower = (clipName ?? "").ToLowerInvariant();
            string rootLower = (rootPath ?? "").ToLowerInvariant();

            if (lower.Contains("ui") || lower.Contains("fade") || lower == "damage" || rootLower.Contains("title") || rootLower == "red")
                return ClipUsageCategory.UI;
            if (lower.Contains("camera") || lower.Contains("gascamera"))
                return ClipUsageCategory.CameraOrVfx;
            if (rootLower.StartsWith("mixamorig:"))
                return ClipUsageCategory.CharacterMixamo;
            if (rootLower != "<root>" && rootLower != "<null>")
                return ClipUsageCategory.CharacterOther;
            return ClipUsageCategory.Unknown;
        }

        public static string SuggestAnimatorState(string clipName, ClipUsageCategory category)
        {
            if (category == ClipUsageCategory.UI || category == ClipUsageCategory.CameraOrVfx)
                return "(Não usar no Animator do Player)";

            string lower = (clipName ?? "").ToLowerInvariant().Trim();
            if (lower == "idle" || lower == "idle_0" || lower == "idle_1") return "Idle";
            if (lower == "walk") return "Walk";
            if (lower == "run" || lower == "run_0" || lower == "run2" || lower == "run 2") return "Run";
            if (lower == "fly") return "ODM_Fly";
            if (lower == "fall2" || lower.StartsWith("fall")) return "Fall";
            if (lower.StartsWith("attack1")) return "Attack_1";
            if (lower.StartsWith("attack2")) return "Attack_2";
            if (lower.StartsWith("attack3")) return "Attack_3";
            if (lower == "attack") return "Attack";
            if (lower == "reloadgas") return "Reload_Gas";
            if (lower == "salute") return "Salute";
            if (lower == "hit") return "Hit";
            if (lower == "down") return "Down";
            if (lower == "die") return "Die";
            if (lower == "dietitan") return "Titan_Die";
            return "Extra";
        }

        private static void ScanPrefabs(ODMAssetSnapshot snap)
        {
            string[] guids = AssetDatabase.FindAssets("t:Prefab", new[] { "Assets" });
            foreach (string guid in guids)
            {
                string path = AssetDatabase.GUIDToAssetPath(guid);
                if (string.IsNullOrEmpty(path)) continue;

                GameObject prefab = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                if (prefab == null) continue;

                int missingScripts = 0;
                int missingMats = 0;
                int rendererCount = 0;
                bool hasAnimator = false;
                bool hasCC = false;
                bool hasRb = false;

                Transform[] transforms = prefab.GetComponentsInChildren<Transform>(true);
                foreach (Transform t in transforms)
                {
                    missingScripts += GameObjectUtility.GetMonoBehavioursWithMissingScriptCount(t.gameObject);
                    if (t.GetComponent<Animator>() != null) hasAnimator = true;
                    if (t.GetComponent<CharacterController>() != null) hasCC = true;
                    if (t.GetComponent<Rigidbody>() != null) hasRb = true;

                    Renderer r = t.GetComponent<Renderer>();
                    if (r != null)
                    {
                        rendererCount++;
                        Material[] mats = r.sharedMaterials;
                        for (int m = 0; m < mats.Length; m++)
                        {
                            if (mats[m] == null || mats[m].shader == null || mats[m].shader.name == "Hidden/InternalErrorShader")
                                missingMats++;
                        }
                    }
                }

                snap.prefabs.Add(new PrefabEntry
                {
                    assetPath = path,
                    prefabName = prefab.name,
                    prefab = prefab,
                    missingScriptCount = missingScripts,
                    missingMaterialCount = missingMats,
                    rendererCount = rendererCount,
                    hasAnimator = hasAnimator,
                    hasCharacterController = hasCC,
                    hasRigidbody = hasRb,
                    category = ClassifyPrefab(path, prefab.name)
                });
            }

            snap.prefabs.Sort((a, b) => string.Compare(a.prefabName, b.prefabName, StringComparison.OrdinalIgnoreCase));
        }

        private static string ClassifyPrefab(string path, string name)
        {
            string lower = (name ?? "").ToLowerInvariant();
            string pathLower = (path ?? "").ToLowerInvariant();

            if (pathLower.Contains("/odm_generated/")) return "Generated";
            if (lower.Contains("player") || lower.Contains("eren")) return "Player";
            if (lower.Contains("titan")) return "Titan";
            if (lower.Contains("blood") || lower.Contains("smoke") || lower.Contains("gas")) return "VFX";
            if (lower.Contains("scenario")) return "Scenario";
            return "Other";
        }

        private static void ScanFilesystemAnomalies(ODMAssetSnapshot snap)
        {
            string assetsDir = Application.dataPath;
            if (!Directory.Exists(assetsDir)) return;

            string[] metas = Directory.GetFiles(assetsDir, "*.meta", SearchOption.AllDirectories);
            for (int i = 0; i < metas.Length; i++)
            {
                string metaPath = metas[i];
                string target = metaPath.Substring(0, metaPath.Length - 5);
                if (!File.Exists(target) && !Directory.Exists(target))
                {
                    snap.orphanedMetaPaths.Add(ToAssetPath(metaPath));
                }
            }

            string projectRoot = Directory.GetParent(assetsDir)?.FullName;
            if (!string.IsNullOrEmpty(projectRoot))
            {
                CheckLfsPointersInDirectory(assetsDir, snap.lfsPointerPaths, true);
                string rootZip = Path.Combine(projectRoot, "Texture2D.zip");
                if (IsLfsPointerFile(rootZip))
                    snap.lfsPointerPaths.Add("Texture2D.zip (raiz do repositório)");
            }
        }

        private static void CheckLfsPointersInDirectory(string dir, List<string> results, bool asAssetPath)
        {
            string[] files = Directory.GetFiles(dir, "*", SearchOption.AllDirectories);
            for (int i = 0; i < files.Length; i++)
            {
                string f = files[i];
                if (f.EndsWith(".meta", StringComparison.OrdinalIgnoreCase)) continue;
                FileInfo info = new FileInfo(f);
                if (info.Length > 0 && info.Length < 512 && IsLfsPointerFile(f))
                {
                    results.Add(asAssetPath ? ToAssetPath(f) : f);
                }
            }
        }

        public static bool IsLfsPointerFile(string fullPath)
        {
            if (string.IsNullOrEmpty(fullPath) || !File.Exists(fullPath)) return false;
            try
            {
                FileInfo info = new FileInfo(fullPath);
                if (info.Length == 0 || info.Length > 512) return false;
                string head = File.ReadAllText(fullPath);
                return head.StartsWith("version https://git-lfs.github.com/spec/v1", StringComparison.Ordinal);
            }
            catch
            {
                return false;
            }
        }

        public static string ToAssetPath(string fullPath)
        {
            string normalized = fullPath.Replace('\\', '/');
            string dataPath = Application.dataPath.Replace('\\', '/');
            if (normalized.StartsWith(dataPath, StringComparison.OrdinalIgnoreCase))
                return "Assets" + normalized.Substring(dataPath.Length);
            return normalized;
        }

        public static void EnsureFolderPath(string assetFolderPath)
        {
            if (string.IsNullOrEmpty(assetFolderPath) || AssetDatabase.IsValidFolder(assetFolderPath))
                return;

            string[] parts = assetFolderPath.Replace('\\', '/').Split('/');
            string current = parts[0];
            for (int i = 1; i < parts.Length; i++)
            {
                string next = current + "/" + parts[i];
                if (!AssetDatabase.IsValidFolder(next))
                    AssetDatabase.CreateFolder(current, parts[i]);
                current = next;
            }
        }

        /// <summary>
        /// Localiza um tipo C# de runtime sem gerar dependência rígida de namespace
        /// (funciona tanto com scripts sem namespace quanto com namespace ODMStarter).
        /// </summary>
        public static Type FindComponentType(string typeName, params string[] preferredNamespaces)
        {
            foreach (Assembly asm in AppDomain.CurrentDomain.GetAssemblies())
            {
                if (preferredNamespaces != null)
                {
                    foreach (string ns in preferredNamespaces)
                    {
                        if (string.IsNullOrEmpty(ns)) continue;
                        Type t = asm.GetType(ns + "." + typeName, false);
                        if (t != null && typeof(Component).IsAssignableFrom(t)) return t;
                    }
                }

                Type rootType = asm.GetType(typeName, false);
                if (rootType != null && typeof(Component).IsAssignableFrom(rootType)) return rootType;
            }

            foreach (Assembly asm in AppDomain.CurrentDomain.GetAssemblies())
            {
                Type[] types;
                try { types = asm.GetTypes(); }
                catch { continue; }

                for (int i = 0; i < types.Length; i++)
                {
                    Type t = types[i];
                    if (t != null && t.Name == typeName && typeof(Component).IsAssignableFrom(t))
                        return t;
                }
            }

            return null;
        }

        public static int EnsureLayerExists(string layerName)
        {
            if (string.IsNullOrWhiteSpace(layerName)) return -1;
            int existing = LayerMask.NameToLayer(layerName);
            if (existing >= 0) return existing;

            UnityEngine.Object[] assets = AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/TagManager.asset");
            if (assets == null || assets.Length == 0) return -1;

            SerializedObject tagManager = new SerializedObject(assets[0]);
            SerializedProperty layersProp = tagManager.FindProperty("layers");
            if (layersProp == null) return -1;

            for (int i = 8; i < layersProp.arraySize; i++)
            {
                SerializedProperty sp = layersProp.GetArrayElementAtIndex(i);
                if (sp != null && string.IsNullOrEmpty(sp.stringValue))
                {
                    sp.stringValue = layerName;
                    tagManager.ApplyModifiedProperties();
                    Debug.Log($"[ODM Tools] Layer '{layerName}' criada no slot {i}.");
                    return i;
                }
            }

            Debug.LogWarning($"[ODM Tools] Não há slots livres no TagManager para criar a layer '{layerName}'.");
            return -1;
        }

        public static bool EnsureTagExists(string tagName)
        {
            if (string.IsNullOrWhiteSpace(tagName)) return false;
            if (tagName == "Player" || tagName == "MainCamera" || tagName == "Untagged") return true;

            UnityEngine.Object[] assets = AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/TagManager.asset");
            if (assets == null || assets.Length == 0) return false;

            SerializedObject tagManager = new SerializedObject(assets[0]);
            SerializedProperty tagsProp = tagManager.FindProperty("tags");
            if (tagsProp == null) return false;

            for (int i = 0; i < tagsProp.arraySize; i++)
            {
                if (tagsProp.GetArrayElementAtIndex(i).stringValue == tagName)
                    return true;
            }

            int index = tagsProp.arraySize;
            tagsProp.InsertArrayElementAtIndex(index);
            tagsProp.GetArrayElementAtIndex(index).stringValue = tagName;
            tagManager.ApplyModifiedProperties();
            return true;
        }
    }
}
#endif
