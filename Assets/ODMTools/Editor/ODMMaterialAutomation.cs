#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;

namespace ODMTools.Editor
{
    public class MaterialTextureSet
    {
        public string key;
        public string category; // Environment, Character, ODM, NumericPair, Other
        public string confidence = "Exato"; // Exato, Inferido
        public Texture2D albedo;
        public Texture2D normalMap;
        public Texture2D metallicOrRoughness;
        public Texture2D ao;
        public Texture2D mask;
        public bool isRoughnessMap;
        public bool hasDimensionMismatch;
        public string dimensionNote = "";
    }

    public static class ODMMaterialAutomation
    {
        public static RenderPipelineMode DetectActivePipeline()
        {
            RenderPipelineAsset rp = GraphicsSettings.currentRenderPipeline;
            if (rp == null) rp = GraphicsSettings.defaultRenderPipeline;
            if (rp == null) return RenderPipelineMode.BuiltIn;

            string typeName = rp.GetType().Name;
            if (typeName.IndexOf("Universal", StringComparison.OrdinalIgnoreCase) >= 0)
                return RenderPipelineMode.URP;
            if (typeName.IndexOf("HD", StringComparison.OrdinalIgnoreCase) >= 0)
                return RenderPipelineMode.HDRP;
            return RenderPipelineMode.BuiltIn;
        }

        public static RenderPipelineMode ResolvePipeline(ODMProjectProfile profile)
        {
            if (profile != null && profile.pipelineMode != RenderPipelineMode.AutoDetect)
                return profile.pipelineMode;
            return DetectActivePipeline();
        }

        public static Shader GetLitShader(RenderPipelineMode mode)
        {
            Shader s = null;
            switch (mode)
            {
                case RenderPipelineMode.URP:
                    s = Shader.Find("Universal Render Pipeline/Lit");
                    break;
                case RenderPipelineMode.HDRP:
                    s = Shader.Find("HDRP/Lit");
                    break;
            }
            if (s == null) s = Shader.Find("Standard");
            if (s == null) s = Shader.Find("Universal Render Pipeline/Simple Lit");
            return s;
        }

        /// <summary>
        /// Agrupa texturas PBR reais do repositório verificando dimensões e canais,
        /// incluindo variações reais de nome (metallness, __normals, roughness, _ao, pares _1/_11).
        /// </summary>
        public static List<MaterialTextureSet> DiscoverTextureSets(ODMAssetSnapshot snapshot)
        {
            Dictionary<string, MaterialTextureSet> sets = new Dictionary<string, MaterialTextureSet>(StringComparer.OrdinalIgnoreCase);

            IEnumerable<string> texPaths = snapshot != null && snapshot.texturePaths.Count > 0
                ? snapshot.texturePaths
                : AssetDatabase.FindAssets("t:Texture2D", new[] { "Assets" }).Select(AssetDatabase.GUIDToAssetPath);

            foreach (string path in texPaths)
            {
                string fileName = Path.GetFileNameWithoutExtension(path);
                if (string.IsNullOrEmpty(fileName)) continue;
                if (ShouldIgnoreTexture(fileName)) continue;

                Texture2D tex = AssetDatabase.LoadAssetAtPath<Texture2D>(path);
                if (tex == null) continue;

                string lower = fileName.ToLowerInvariant();
                string baseKey = ExtractBaseKey(lower, out string role, out bool isRoughness, out string confidence);
                if (string.IsNullOrEmpty(baseKey)) continue;

                if (!sets.TryGetValue(baseKey, out MaterialTextureSet set))
                {
                    set = new MaterialTextureSet
                    {
                        key = baseKey,
                        category = ClassifyTextureCategory(baseKey),
                        confidence = confidence
                    };
                    sets[baseKey] = set;
                }
                else if (confidence == "Inferido")
                {
                    set.confidence = "Inferido";
                }

                switch (role)
                {
                    case "albedo":
                        if (set.albedo == null) set.albedo = tex;
                        break;
                    case "normal":
                        if (set.normalMap == null) set.normalMap = tex;
                        break;
                    case "metallic":
                        if (set.metallicOrRoughness == null)
                        {
                            set.metallicOrRoughness = tex;
                            set.isRoughnessMap = isRoughness;
                        }
                        break;
                    case "ao":
                        if (set.ao == null) set.ao = tex;
                        break;
                    case "mask":
                        if (set.mask == null) set.mask = tex;
                        break;
                }
            }

            List<MaterialTextureSet> results = sets.Values
                .Where(s => s.albedo != null)
                .OrderBy(s => s.category)
                .ThenBy(s => s.key)
                .ToList();

            foreach (MaterialTextureSet set in results)
            {
                int w = set.albedo.width;
                int h = set.albedo.height;
                set.dimensionNote = $"{w}x{h}";
                if (set.normalMap != null && (set.normalMap.width != w || set.normalMap.height != h))
                {
                    set.hasDimensionMismatch = true;
                    set.dimensionNote += $" (Normal: {set.normalMap.width}x{set.normalMap.height})";
                }
                if (set.metallicOrRoughness != null && (set.metallicOrRoughness.width != w || set.metallicOrRoughness.height != h))
                {
                    set.hasDimensionMismatch = true;
                    set.dimensionNote += $" (Metal/Rough: {set.metallicOrRoughness.width}x{set.metallicOrRoughness.height})";
                }
            }

            return results;
        }

        private static bool ShouldIgnoreTexture(string fileName)
        {
            string l = fileName.ToLowerInvariant();
            if (l == "0853_1_highlight") return false; // Textura real do rosto/cabelo do Erwin!
            return l.StartsWith("ldr_lll1") ||
                   l.StartsWith("splatalpha") ||
                   l.Contains("areatex") ||
                   l.Contains("searchtex") ||
                   l.Contains("dropdownarrow") ||
                   l.Contains("inputfieldbackground") ||
                   l.Contains("knob") ||
                   l.Contains("particle") ||
                   l.Contains("spark") ||
                   l.Contains("shockwave") ||
                   l.Contains("lightning") ||
                   l.Contains("smokepuff") ||
                   l.Contains("bloodparticle") ||
                   l.Contains("spherenormal") ||
                   l.Contains("rollerball") ||
                   l.Contains("highlight") ||
                   l.Contains("logo");
        }

        private static string ExtractBaseKey(string lowerName, out string role, out bool isRoughness, out string confidence)
        {
            isRoughness = false;
            confidence = "Exato";

            // Normal maps (inclui typo real 'buildings_3__normals')
            if (lowerName.EndsWith("__normals")) { role = "normal"; return lowerName.Substring(0, lowerName.Length - 9); }
            if (lowerName.EndsWith("_normals")) { role = "normal"; return lowerName.Substring(0, lowerName.Length - 8); }
            if (lowerName.EndsWith("_normal")) { role = "normal"; return lowerName.Substring(0, lowerName.Length - 7); }
            if (lowerName.EndsWith("_n")) { role = "normal"; return lowerName.Substring(0, lowerName.Length - 2); }

            // Metallic / Smoothness / Roughness (inclui typo real 'buildings_3_metallness_smoothness')
            if (lowerName.EndsWith("_metalness_smoothness")) { role = "metallic"; return lowerName.Substring(0, lowerName.Length - 21); }
            if (lowerName.EndsWith("_metallness_smoothness")) { role = "metallic"; return lowerName.Substring(0, lowerName.Length - 22); }
            if (lowerName.EndsWith("_metalness_roughness")) { role = "metallic"; isRoughness = true; return lowerName.Substring(0, lowerName.Length - 20); }
            if (lowerName.EndsWith("_metallic")) { role = "metallic"; return lowerName.Substring(0, lowerName.Length - 9); }
            if (lowerName.EndsWith("_spec")) { role = "metallic"; return lowerName.Substring(0, lowerName.Length - 5); }

            // AO & Mask
            if (lowerName.EndsWith("_ao")) { role = "ao"; return lowerName.Substring(0, lowerName.Length - 3); }
            if (lowerName == "odm_mask") { role = "mask"; confidence = "Inferido"; return "blade"; }
            if (lowerName.EndsWith("_mask")) { role = "mask"; return lowerName.Substring(0, lowerName.Length - 5); }

            // Albedo explícito
            if (lowerName.EndsWith("_albedo")) { role = "albedo"; return lowerName.Substring(0, lowerName.Length - 7); }

            // Atlases humanos REAIS verificados (NÃO são Normal Maps!)
            if (lowerName == "0698_1") { role = "albedo"; return "char_head_eren"; }
            if (lowerName == "0698_11") { role = "albedo"; return "char_shirt_eren"; }
            if (lowerName == "0703_1") { role = "albedo"; return "char_head_mikasa"; }
            if (lowerName == "0703_11") { role = "albedo"; return "char_shirt_mikasa"; }
            if (lowerName == "0843_1") { role = "albedo"; return "char_head_levi"; }
            if (lowerName == "0843_11") { role = "albedo"; return "char_shirt_levi"; }
            if (lowerName == "0853_1_highlight") { role = "albedo"; return "char_head_erwin"; }
            if (lowerName == "0853_11") { role = "albedo"; return "char_shirt_erwin"; }
            if (lowerName == "908_0") { role = "albedo"; return "odm_gear"; }
            if (lowerName == "0908_5") { role = "albedo"; return "odm_blade_spare"; }

            // Pares numéricos desconhecidos restantes
            if (System.Text.RegularExpressions.Regex.IsMatch(lowerName, @"^\d{4}_1$"))
            {
                role = "albedo";
                confidence = "Inferido";
                return "tex_" + lowerName.Substring(0, 4);
            }
            if (System.Text.RegularExpressions.Regex.IsMatch(lowerName, @"^\d{4}_11$"))
            {
                role = "albedo";
                confidence = "Inferido";
                return "tex_" + lowerName.Substring(0, 4) + "_alt";
            }

            // Texturas conhecidas sem sufixo (personagens, ODM, cenários genéricos)
            if (lowerName.StartsWith("body") || lowerName.StartsWith("clothes") || lowerName.StartsWith("face") ||
                lowerName.StartsWith("hair") || lowerName.StartsWith("survey") || lowerName.StartsWith("blade") ||
                lowerName == "texture" || lowerName == "recrie" || lowerName.StartsWith("recon"))
            {
                role = "albedo";
                return lowerName;
            }

            role = "albedo";
            return null;
        }

        private static string ClassifyTextureCategory(string key)
        {
            if (key.StartsWith("char_") || key.StartsWith("clothes") || key.StartsWith("survey") ||
                key == "recrie" || key.StartsWith("recon"))
                return "Character";
            if (key.StartsWith("body") || key.StartsWith("face") || key.StartsWith("hair"))
                return "Titan";
            if (key.StartsWith("blade") || key.StartsWith("odm"))
                return "ODM";
            if (key.StartsWith("beam") || key.StartsWith("brick") || key.StartsWith("building") ||
                key.StartsWith("plank") || key.StartsWith("plaster") || key.StartsWith("roof") ||
                key.StartsWith("thatch") || key.StartsWith("wood") || key == "texture")
                return "Environment";
            if (key.StartsWith("tex_"))
                return "NumericPair";
            return "Other";
        }

        public static int GenerateMaterials(ODMProjectProfile profile, ODMAssetSnapshot snapshot, out List<string> log)
        {
            log = new List<string>();
            if (profile == null) return 0;

            RenderPipelineMode mode = ResolvePipeline(profile);
            Shader litShader = GetLitShader(mode);
            if (litShader == null)
            {
                log.Add("ERRO: Nenhum shader PBR compatível encontrado (URP/Lit, HDRP/Lit ou Standard).");
                return 0;
            }

            ODMAssetCatalog.EnsureFolderPath(profile.materialsFolder);
            List<MaterialTextureSet> sets = DiscoverTextureSets(snapshot);
            int created = 0;
            int updated = 0;

            try
            {
                for (int i = 0; i < sets.Count; i++)
                {
                    MaterialTextureSet set = sets[i];
                    EditorUtility.DisplayProgressBar(
                        "ODM Project Manager",
                        $"Criando material ({i + 1}/{sets.Count}): {set.key}",
                        (float)i / Mathf.Max(1, sets.Count));

                    if (profile.fixNormalMapImportSettings && set.normalMap != null)
                        EnsureNormalMapImporter(set.normalMap);

                    string subFolder = $"{profile.materialsFolder}/{set.category}";
                    ODMAssetCatalog.EnsureFolderPath(subFolder);
                    string matPath = $"{subFolder}/Mat_{set.key}.mat";

                    Material mat = AssetDatabase.LoadAssetAtPath<Material>(matPath);
                    bool isNew = mat == null;

                    if (!isNew && profile.preserveExistingMaterials)
                    {
                        if (mat.shader == null || mat.shader.name == "Hidden/InternalErrorShader")
                        {
                            mat.shader = litShader;
                            ApplyTextureSetToMaterial(mat, set, mode);
                            EditorUtility.SetDirty(mat);
                            updated++;
                            log.Add($"Corrigido shader rosa: {matPath} -> {litShader.name}");
                        }
                        continue;
                    }

                    if (isNew)
                    {
                        if (!profile.createMissingMaterials) continue;
                        mat = new Material(litShader) { name = "Mat_" + set.key };
                        ApplyTextureSetToMaterial(mat, set, mode);
                        AssetDatabase.CreateAsset(mat, matPath);
                        created++;
                        log.Add($"Criado: {matPath} ({litShader.name})");
                    }
                    else
                    {
                        mat.shader = litShader;
                        ApplyTextureSetToMaterial(mat, set, mode);
                        EditorUtility.SetDirty(mat);
                        updated++;
                        log.Add($"Atualizado: {matPath}");
                    }
                }
            }
            finally
            {
                EditorUtility.ClearProgressBar();
            }

            // Garante material do cabo ODM
            EnsureCableMaterial(profile, mode);

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            log.Add($"Concluído ({mode}). Criados: {created} | Atualizados: {updated}");
            return created + updated;
        }

        public static void EnsureNormalMapImporter(Texture2D normalTex)
        {
            string path = AssetDatabase.GetAssetPath(normalTex);
            if (string.IsNullOrEmpty(path)) return;

            TextureImporter importer = AssetImporter.GetAtPath(path) as TextureImporter;
            if (importer == null) return;

            if (importer.textureType != TextureImporterType.NormalMap)
            {
                importer.textureType = TextureImporterType.NormalMap;
                importer.SaveAndReimport();
            }
        }

        public static void ApplyTextureSetToMaterial(Material mat, MaterialTextureSet set, RenderPipelineMode mode)
        {
            if (mat == null || set == null) return;

            if (mode == RenderPipelineMode.URP)
            {
                if (set.albedo != null && mat.HasProperty("_BaseMap")) mat.SetTexture("_BaseMap", set.albedo);
                if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", Color.white);
                if (set.normalMap != null && mat.HasProperty("_BumpMap"))
                {
                    mat.SetTexture("_BumpMap", set.normalMap);
                    mat.EnableKeyword("_NORMALMAP");
                }
                if (set.metallicOrRoughness != null && mat.HasProperty("_MetallicGlossMap"))
                {
                    mat.SetTexture("_MetallicGlossMap", set.metallicOrRoughness);
                    mat.EnableKeyword("_METALLICSPECGLOSSMAP");
                    if (mat.HasProperty("_Smoothness"))
                        mat.SetFloat("_Smoothness", set.isRoughnessMap ? 0.35f : 0.7f);
                }
                if (set.ao != null && mat.HasProperty("_OcclusionMap"))
                    mat.SetTexture("_OcclusionMap", set.ao);
            }
            else if (mode == RenderPipelineMode.HDRP)
            {
                if (set.albedo != null && mat.HasProperty("_BaseColorMap")) mat.SetTexture("_BaseColorMap", set.albedo);
                if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", Color.white);
                if (set.normalMap != null && mat.HasProperty("_NormalMap"))
                {
                    mat.SetTexture("_NormalMap", set.normalMap);
                    mat.EnableKeyword("_NORMALMAP");
                }
                if (set.metallicOrRoughness != null && mat.HasProperty("_MaskMap"))
                    mat.SetTexture("_MaskMap", set.metallicOrRoughness);
            }
            else
            {
                if (set.albedo != null && mat.HasProperty("_MainTex")) mat.SetTexture("_MainTex", set.albedo);
                if (mat.HasProperty("_Color")) mat.SetColor("_Color", Color.white);
                if (set.normalMap != null && mat.HasProperty("_BumpMap"))
                {
                    mat.SetTexture("_BumpMap", set.normalMap);
                    mat.EnableKeyword("_NORMALMAP");
                }
                if (set.metallicOrRoughness != null && mat.HasProperty("_MetallicGlossMap"))
                {
                    mat.SetTexture("_MetallicGlossMap", set.metallicOrRoughness);
                    mat.EnableKeyword("_METALLICGLOSSMAP");
                }
                if (set.ao != null && mat.HasProperty("_OcclusionMap"))
                    mat.SetTexture("_OcclusionMap", set.ao);
            }
        }

        public static Material EnsureCableMaterial(ODMProjectProfile profile, RenderPipelineMode mode)
        {
            string path = $"{profile.materialsFolder}/ODM/Mat_ODM_Cable.mat";
            ODMAssetCatalog.EnsureFolderPath($"{profile.materialsFolder}/ODM");
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (mat != null) return mat;

            Shader shader = mode == RenderPipelineMode.URP
                ? Shader.Find("Universal Render Pipeline/Unlit")
                : Shader.Find("Sprites/Default");
            if (shader == null) shader = Shader.Find("Unlit/Color");

            mat = new Material(shader) { name = "Mat_ODM_Cable" };
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", new Color(0.08f, 0.09f, 0.11f));
            if (mat.HasProperty("_Color")) mat.SetColor("_Color", new Color(0.08f, 0.09f, 0.11f));
            AssetDatabase.CreateAsset(mat, path);
            return mat;
        }

        public static int FixBrokenShadersInProject(ODMProjectProfile profile, out List<string> log)
        {
            log = new List<string>();
            RenderPipelineMode mode = ResolvePipeline(profile);
            Shader litShader = GetLitShader(mode);
            if (litShader == null) return 0;

            int fixedCount = 0;
            string[] guids = AssetDatabase.FindAssets("t:Material", new[] { "Assets" });
            foreach (string guid in guids)
            {
                string path = AssetDatabase.GUIDToAssetPath(guid);
                Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
                if (mat == null) continue;

                if (mat.shader == null || mat.shader.name == "Hidden/InternalErrorShader")
                {
                    mat.shader = litShader;
                    EditorUtility.SetDirty(mat);
                    fixedCount++;
                    log.Add($"Shader corrigido: {path} -> {litShader.name}");
                }
            }

            if (fixedCount > 0) AssetDatabase.SaveAssets();
            return fixedCount;
        }

        /// <summary>
        /// Preenche automaticamente as texturas humanas reais verificadas (nunca usa texturas de Titã).
        /// </summary>
        public static int AutoPopulateCharacterTextures(CharacterBindingConfig config, ODMAssetSnapshot snapshot, bool overwriteExisting = false)
        {
            if (config == null) return 0;
            string key = (string.IsNullOrEmpty(config.characterKey) ? config.characterName : config.characterKey ?? "eren")
                .Trim().ToLowerInvariant();

            string headFile = "0698_1";
            string shirtFile = "0698_11";
            if (key.Contains("mikasa")) { headFile = "0703_1"; shirtFile = "0703_11"; }
            else if (key.Contains("levi")) { headFile = "0843_1"; shirtFile = "0843_11"; }
            else if (key.Contains("erwin")) { headFile = "0853_1_highlight"; shirtFile = "0853_11"; }

            int filled = 0;
            if (overwriteExisting || config.headSkinHairTexture == null)
            {
                Texture2D t = FindTextureByFileName(headFile, snapshot);
                if (t != null) { config.headSkinHairTexture = t; filled++; }
            }
            if (overwriteExisting || config.shirtAccessoryTexture == null)
            {
                Texture2D t = FindTextureByFileName(shirtFile, snapshot);
                if (t != null) { config.shirtAccessoryTexture = t; filled++; }
            }
            if (overwriteExisting || config.clothesTexture == null)
            {
                Texture2D t = FindTextureByFileName("clothes", snapshot);
                if (t != null) { config.clothesTexture = t; filled++; }
            }
            if (overwriteExisting || config.emblemTexture == null)
            {
                Texture2D t = FindTextureByFileName("survey", snapshot);
                if (t != null) { config.emblemTexture = t; filled++; }
            }
            if (overwriteExisting || config.bladeTexture == null)
            {
                Texture2D t = FindTextureByFileName("blade", snapshot);
                if (t != null) { config.bladeTexture = t; filled++; }
            }
            if (overwriteExisting || config.odmGearTexture == null)
            {
                Texture2D t = FindTextureByFileName("908_0", snapshot);
                if (t != null) { config.odmGearTexture = t; filled++; }
            }
            if (overwriteExisting || config.odmSpareBladesTexture == null)
            {
                Texture2D t = FindTextureByFileName("0908_5", snapshot);
                if (t != null) { config.odmSpareBladesTexture = t; filled++; }
            }

            if (config.forceRepeatWrapping)
            {
                EnsureRepeatWrap(config.headSkinHairTexture);
                EnsureRepeatWrap(config.shirtAccessoryTexture);
                EnsureRepeatWrap(config.clothesTexture);
                EnsureRepeatWrap(config.emblemTexture);
                EnsureRepeatWrap(config.bladeTexture);
                EnsureRepeatWrap(config.odmGearTexture);
                EnsureRepeatWrap(config.odmSpareBladesTexture);
            }
            return filled;
        }

        public static void EnsureRepeatWrap(Texture2D tex)
        {
            if (tex == null) return;
            string path = AssetDatabase.GetAssetPath(tex);
            if (string.IsNullOrEmpty(path)) return;
            TextureImporter importer = AssetImporter.GetAtPath(path) as TextureImporter;
            if (importer == null) return;
            if (importer.wrapMode != TextureWrapMode.Repeat)
            {
                importer.wrapMode = TextureWrapMode.Repeat;
                importer.SaveAndReimport();
            }
        }

        private static Texture2D FindTextureByFileName(string nameNoExt, ODMAssetSnapshot snapshot)
        {
            if (string.IsNullOrEmpty(nameNoExt)) return null;
            if (snapshot != null && snapshot.texturePaths.Count > 0)
            {
                for (int i = 0; i < snapshot.texturePaths.Count; i++)
                {
                    string p = snapshot.texturePaths[i];
                    if (string.Equals(Path.GetFileNameWithoutExtension(p), nameNoExt, StringComparison.OrdinalIgnoreCase))
                        return AssetDatabase.LoadAssetAtPath<Texture2D>(p);
                }
            }

            string[] guids = AssetDatabase.FindAssets($"{nameNoExt} t:Texture2D", new[] { "Assets" });
            for (int i = 0; i < guids.Length; i++)
            {
                string p = AssetDatabase.GUIDToAssetPath(guids[i]);
                if (string.Equals(Path.GetFileNameWithoutExtension(p), nameNoExt, StringComparison.OrdinalIgnoreCase))
                    return AssetDatabase.LoadAssetAtPath<Texture2D>(p);
            }
            return null;
        }

        public static Material EnsureCharacterMaterial(
            ODMProjectProfile profile,
            string matName,
            Texture2D albedo,
            float roughness,
            float metalness,
            bool doubleSided,
            bool repeatWrap)
        {
            if (profile == null || albedo == null) return null;
            if (repeatWrap) EnsureRepeatWrap(albedo);

            RenderPipelineMode mode = ResolvePipeline(profile);
            Shader litShader = GetLitShader(mode);
            if (litShader == null) return null;

            string folder = $"{profile.materialsFolder}/Character";
            ODMAssetCatalog.EnsureFolderPath(folder);
            string path = $"{folder}/{matName}.mat";

            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (mat == null)
            {
                mat = new Material(litShader) { name = matName };
                AssetDatabase.CreateAsset(mat, path);
            }
            else if (mat.shader != litShader)
            {
                mat.shader = litShader;
            }

            if (mode == RenderPipelineMode.URP)
            {
                if (mat.HasProperty("_BaseMap")) mat.SetTexture("_BaseMap", albedo);
                if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", Color.white);
                if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", Mathf.Clamp01(1f - roughness));
                if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", Mathf.Clamp01(metalness));
                if (doubleSided && mat.HasProperty("_Cull")) mat.SetFloat("_Cull", 0f);
            }
            else
            {
                if (mat.HasProperty("_MainTex")) mat.SetTexture("_MainTex", albedo);
                if (mat.HasProperty("_Color")) mat.SetColor("_Color", Color.white);
                if (mat.HasProperty("_Glossiness")) mat.SetFloat("_Glossiness", Mathf.Clamp01(1f - roughness));
                if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", Mathf.Clamp01(metalness));
                if (doubleSided && mat.HasProperty("_Cull")) mat.SetFloat("_Cull", 0f);
            }

            EditorUtility.SetDirty(mat);
            return mat;
        }

        public static string ClassifyCharacterMaterialSlot(string objectOrMeshName)
        {
            string lower = (objectOrMeshName ?? "").ToLowerInvariant();
            if (lower.Contains("emblem") || lower.Contains("logo") || lower.Contains("survey")) return "survey";
            if (lower.Contains("blade left") || lower.Contains("blade right")) return "blade";
            if (lower.Contains("+odm blade")) return "odm_blade_spare";
            if (lower.Contains("odm") || lower.Contains("gas tank") || lower.Contains("holder") || lower.Contains("winch") || lower.Contains("nut")) return "odm";
            if (lower.Contains("hair") || lower.Contains("bang") || lower.Contains("pupil") || lower.Contains("eye") ||
                lower.Contains("eyebrow") || lower.Contains("teeth") || lower.Contains("cheek") || lower.Contains("face") ||
                lower.Contains("head") || lower.Contains("hand"))
                return "head";
            if (lower.Contains("shirt") || lower.Contains("scarf") || lower.Contains("ascot") || lower.Contains("necklace"))
                return "shirt";
            return "clothes";
        }

        public static int AutoAssignMaterialsFromCharacterConfig(
            GameObject root,
            ODMProjectProfile profile,
            CharacterBindingConfig config,
            bool onlyMissing = false)
        {
            if (root == null || profile == null || config == null) return 0;

            string charTag = string.IsNullOrEmpty(config.characterKey) ? "eren" : config.characterKey.ToLowerInvariant();
            Material mHead = EnsureCharacterMaterial(profile, $"Mat_{charTag}_HeadSkinHair", config.headSkinHairTexture, config.skinRoughness, 0.02f, config.useDoubleSidedMaterials, config.forceRepeatWrapping);
            Material mShirt = EnsureCharacterMaterial(profile, $"Mat_{charTag}_Shirt", config.shirtAccessoryTexture, config.clothesRoughness, 0.02f, config.useDoubleSidedMaterials, config.forceRepeatWrapping);
            Material mClothes = EnsureCharacterMaterial(profile, "Mat_Human_Clothes", config.clothesTexture, config.clothesRoughness, 0.04f, config.useDoubleSidedMaterials, config.forceRepeatWrapping);
            Material mSurvey = EnsureCharacterMaterial(profile, "Mat_Human_SurveyEmblem", config.emblemTexture, 0.76f, 0.05f, config.useDoubleSidedMaterials, config.forceRepeatWrapping);
            Material mBlade = EnsureCharacterMaterial(profile, "Mat_ODM_SwordBlade", config.bladeTexture, 0.24f, config.bladeMetalness, config.useDoubleSidedMaterials, config.forceRepeatWrapping);
            Material mOdm = EnsureCharacterMaterial(profile, "Mat_ODM_Gear", config.odmGearTexture, 0.38f, config.odmMetalness, config.useDoubleSidedMaterials, config.forceRepeatWrapping);
            Material mSpare = EnsureCharacterMaterial(profile, "Mat_ODM_SpareBlades", config.odmSpareBladesTexture, 0.30f, config.odmMetalness, config.useDoubleSidedMaterials, config.forceRepeatWrapping);

            int assigned = 0;
            Renderer[] renderers = root.GetComponentsInChildren<Renderer>(true);
            foreach (Renderer r in renderers)
            {
                if (r is LineRenderer || r is TrailRenderer || r is ParticleSystemRenderer) continue;
                Material[] mats = r.sharedMaterials;
                bool needsWork = mats == null || mats.Length == 0 || !onlyMissing ||
                                 mats.Any(m => m == null || m.shader == null || m.shader.name == "Hidden/InternalErrorShader");
                if (!needsWork) continue;

                string slot = ClassifyCharacterMaterialSlot(r.gameObject.name);
                Material pick = mClothes;
                switch (slot)
                {
                    case "head": pick = mHead ?? mClothes; break;
                    case "shirt": pick = mShirt ?? mClothes; break;
                    case "survey": pick = mSurvey ?? mClothes; break;
                    case "blade": pick = mBlade ?? mOdm; break;
                    case "odm_blade_spare": pick = mSpare ?? mBlade; break;
                    case "odm": pick = mOdm ?? mBlade; break;
                }
                if (pick == null) continue;

                if (mats == null || mats.Length == 0)
                {
                    r.sharedMaterial = pick;
                    assigned++;
                }
                else
                {
                    for (int i = 0; i < mats.Length; i++)
                    {
                        if (!onlyMissing || mats[i] == null || mats[i].shader == null || mats[i].shader.name == "Hidden/InternalErrorShader")
                        {
                            mats[i] = pick;
                            assigned++;
                        }
                    }
                    r.sharedMaterials = mats;
                }
                EditorUtility.SetDirty(r);
            }
            return assigned;
        }

        public static Material FindBestMaterialForName(string objectOrMeshName, string variantSuffix, ODMProjectProfile profile)
        {
            string lower = (objectOrMeshName ?? "").ToLowerInvariant();
            string suf = (variantSuffix ?? "").Trim();

            string preferredKey = null;
            if (lower.Contains("survey") || lower.Contains("logo") || lower.Contains("emblem")) preferredKey = "survey";
            else if (lower.Contains("blade left") || lower.Contains("blade right")) preferredKey = "blade";
            else if (lower.Contains("+odm blade")) preferredKey = "odm_blade_spare";
            else if (lower.Contains("odm") || lower.Contains("gas tank") || lower.Contains("holder") || lower.Contains("winch") || lower.Contains("nut"))
                preferredKey = "odm_gear";
            else if (lower.Contains("hair") || lower.Contains("bangs") || lower.Contains("face") || lower.Contains("eyebrow") ||
                     lower.Contains("pupil") || lower.Contains("eye") || lower.Contains("cheek") || lower.Contains("hand"))
            {
                if (suf == "_0") preferredKey = "char_head_mikasa";
                else if (suf == "_1") preferredKey = "char_head_levi";
                else if (suf == "_erwin") preferredKey = "char_head_erwin";
                else preferredKey = "char_head_eren";
            }
            else if (lower.Contains("shirt") || lower.Contains("scarf") || lower.Contains("ascot") || lower.Contains("necklace"))
            {
                if (suf == "_0") preferredKey = "char_shirt_mikasa";
                else if (suf == "_1") preferredKey = "char_shirt_levi";
                else if (suf == "_erwin") preferredKey = "char_shirt_erwin";
                else preferredKey = "char_shirt_eren";
            }
            else if (lower.Contains("jacket") || lower.Contains("skirt") || lower.Contains("waist") ||
                     lower.Contains("legs") || lower.Contains("boot") || lower.Contains("strap") ||
                     lower.Contains("buckle") || lower.Contains("plate") || lower.Contains("cleaning") ||
                     lower.Contains("clothes"))
                preferredKey = "clothes";
            else if (lower.Contains("roof") || lower.Contains("windmill"))
                preferredKey = "roof_2";
            else if (lower.Contains("thatch"))
                preferredKey = "thatch";
            else if (lower.Contains("wall") || lower.Contains("great_wall") || lower.Contains("brick") || lower.Contains("quarry"))
                preferredKey = "bricks";
            else if (lower.Contains("sawmill") || lower.Contains("wood") || lower.Contains("plank"))
                preferredKey = "planks";
            else if (lower.Contains("bakery") || lower.Contains("dom") || lower.Contains("barrack") || lower.Contains("marketpace"))
                preferredKey = "buildings";
            else if (lower.Contains("smith") || lower.Contains("ironworks"))
                preferredKey = "buildings_2";
            else if (lower.Contains("warehouse"))
                preferredKey = "buildings_3";

            if (string.IsNullOrEmpty(preferredKey)) return null;

            Material exact = FindGeneratedMaterial(profile, preferredKey);
            if (exact != null) return exact;

            return FindGeneratedMaterial(profile, "clothes");
        }

        private static Material FindGeneratedMaterial(ODMProjectProfile profile, string key)
        {
            string[] candidates =
            {
                $"{profile.materialsFolder}/Character/Mat_{key}.mat",
                $"{profile.materialsFolder}/ODM/Mat_{key}.mat",
                $"{profile.materialsFolder}/Environment/Mat_{key}.mat",
                $"{profile.materialsFolder}/NumericPair/Mat_{key}.mat",
                $"{profile.materialsFolder}/Other/Mat_{key}.mat",
            };

            for (int i = 0; i < candidates.Length; i++)
            {
                Material m = AssetDatabase.LoadAssetAtPath<Material>(candidates[i]);
                if (m != null) return m;
            }
            return null;
        }

        public static int AutoAssignMaterialsToHierarchy(GameObject root, ODMProjectProfile profile, string variantSuffix, bool onlyMissing)
        {
            if (root == null || profile == null) return 0;
            int assigned = 0;
            Renderer[] renderers = root.GetComponentsInChildren<Renderer>(true);
            foreach (Renderer r in renderers)
            {
                if (r is LineRenderer || r is TrailRenderer || r is ParticleSystemRenderer) continue;

                Material[] mats = r.sharedMaterials;
                bool changed = false;

                if (mats == null || mats.Length == 0)
                {
                    Material found = FindBestMaterialForName(r.gameObject.name, variantSuffix, profile);
                    if (found != null)
                    {
                        r.sharedMaterial = found;
                        assigned++;
                    }
                    continue;
                }

                for (int i = 0; i < mats.Length; i++)
                {
                    bool needsReplace = mats[i] == null || mats[i].shader == null || mats[i].shader.name == "Hidden/InternalErrorShader";
                    if (onlyMissing && !needsReplace) continue;

                    Material candidate = FindBestMaterialForName(r.gameObject.name, variantSuffix, profile);
                    if (candidate == null && r is MeshRenderer mr)
                    {
                        MeshFilter mf = mr.GetComponent<MeshFilter>();
                        if (mf != null && mf.sharedMesh != null)
                            candidate = FindBestMaterialForName(mf.sharedMesh.name, variantSuffix, profile);
                    }
                    else if (candidate == null && r is SkinnedMeshRenderer smr && smr.sharedMesh != null)
                    {
                        candidate = FindBestMaterialForName(smr.sharedMesh.name, variantSuffix, profile);
                    }

                    if (candidate != null)
                    {
                        mats[i] = candidate;
                        changed = true;
                        assigned++;
                    }
                }

                if (changed)
                {
                    r.sharedMaterials = mats;
                    EditorUtility.SetDirty(r);
                }
            }
            return assigned;
        }
    }
}
#endif
