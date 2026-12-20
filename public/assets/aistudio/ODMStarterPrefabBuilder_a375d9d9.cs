#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;
using UnityEngine.UI;
using System.IO;

public static class ODMStarterPrefabBuilder
{
    private const string Root = "Assets/ODMStarter";
    private const string Scripts = Root + "/Scripts";
    private const string Prefabs = Root + "/Prefabs";
    private const string Materials = Root + "/Materials";

    [MenuItem("Tools/ODM/Create Configured Player Prefab")]
    public static void CreatePrefab()
    {
        EnsureFolders();

        // Create a reusable cable LineRenderer prefab.
        string cablePrefabPath = Prefabs + "/ODM_Cable.prefab";
        GameObject cableObject = new GameObject("ODM_Cable");
        LineRenderer cable = cableObject.AddComponent<LineRenderer>();
        cable.useWorldSpace = true;
        cable.positionCount = 2;
        cable.startWidth = 0.025f;
        cable.endWidth = 0.012f;
        cable.material = GetCableMaterial();
        cable.numCapVertices = 3;
        cable.numCornerVertices = 3;
        cable.enabled = false;
        PrefabUtility.SaveAsPrefabAsset(cableObject, cablePrefabPath);
        Object.DestroyImmediate(cableObject);

        GameObject player = new GameObject("ODM_Player");

        // Character controller and movement.
        CharacterController cc = player.AddComponent<CharacterController>();
        cc.height = 2f;
        cc.radius = 0.35f;
        cc.center = new Vector3(0f, 1f, 0f);
        cc.slopeLimit = 45f;
        cc.stepOffset = 0.3f;
        cc.skinWidth = 0.08f;
        PlayerMovement movement = player.AddComponent<PlayerMovement>();

        // Simple visible placeholder body. Replace this child with your own rigged model.
        GameObject visual = GameObject.CreatePrimitive(PrimitiveType.Capsule);
        visual.name = "Visual_ReplaceWithYourCharacter";
        visual.transform.SetParent(player.transform, false);
        visual.transform.localPosition = new Vector3(0f, 1f, 0f);
        visual.transform.localScale = new Vector3(0.68f, 1f, 0.68f);
        Collider visualCollider = visual.GetComponent<Collider>();
        if (visualCollider != null) Object.DestroyImmediate(visualCollider);

        // Hook launch points.
        Transform leftOrigin = CreateChild(player.transform, "LeftHookOrigin",
            new Vector3(-0.32f, 1.25f, 0.15f));
        Transform rightOrigin = CreateChild(player.transform, "RightHookOrigin",
            new Vector3(0.32f, 1.25f, 0.15f));

        // First-person eye anchor.
        Transform eyeAnchor = CreateChild(player.transform, "FirstPersonAnchor",
            new Vector3(0f, 1.65f, 0.08f));

        // Camera object.
        GameObject cameraObject = new GameObject("PlayerCamera");
        cameraObject.tag = "MainCamera";
        cameraObject.transform.SetParent(player.transform, false);
        cameraObject.transform.localPosition = new Vector3(0f, 2.8f, -3.5f);
        Camera camera = cameraObject.AddComponent<Camera>();
        camera.nearClipPlane = 0.05f;
        camera.farClipPlane = 1000f;
        camera.clearFlags = CameraClearFlags.Skybox;
        camera.cullingMask = ~(1 << 2);
        cameraObject.AddComponent<AudioListener>();

        PlayerCamera cameraController = cameraObject.AddComponent<PlayerCamera>();
        SetObjectReference(cameraController, "target", player.transform);
        SetObjectReference(cameraController, "firstPersonAnchor", eyeAnchor);
        SetFloat(cameraController, "startingDistance", 3.5f);
        SetFloat(cameraController, "maxDistance", 7f);
        SetFloat(cameraController, "minDistance", 0f);
        SetLayerMask(cameraController, "collisionMask", ~(1 << 2));

        SetObjectReference(movement, "cameraTransform", cameraObject.transform);

        // ODM component with both cable prefab references and origins.
        ODMController odm = player.AddComponent<ODMController>();
        SerializedObject odmSO = new SerializedObject(odm);
        odmSO.FindProperty("playerMovement").objectReferenceValue = movement;
        odmSO.FindProperty("playerCamera").objectReferenceValue = cameraController;
        SerializedProperty left = odmSO.FindProperty("leftHook");
        SerializedProperty right = odmSO.FindProperty("rightHook");
        ConfigureHook(left, leftOrigin, AssetDatabase.LoadAssetAtPath<LineRenderer>(cablePrefabPath));
        ConfigureHook(right, rightOrigin, AssetDatabase.LoadAssetAtPath<LineRenderer>(cablePrefabPath));
        odmSO.ApplyModifiedPropertiesWithoutUndo();

        // Generic animation bindings (empty list ready for user configuration).
        AnimationController animations = player.AddComponent<AnimationController>();

        // Crosshair canvas and centered reticle.
        GameObject canvasGO = new GameObject("HUD_Canvas", typeof(RectTransform), typeof(Canvas),
            typeof(CanvasScaler), typeof(GraphicRaycaster));
        canvasGO.transform.SetParent(player.transform, false);
        Canvas canvas = canvasGO.GetComponent<Canvas>();
        canvas.renderMode = RenderMode.ScreenSpaceOverlay;
        CanvasScaler scaler = canvasGO.GetComponent<CanvasScaler>();
        scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
        scaler.referenceResolution = new Vector2(1920, 1080);

        GameObject crosshairGO = new GameObject("Crosshair", typeof(RectTransform), typeof(Image));
        crosshairGO.transform.SetParent(canvasGO.transform, false);
        RectTransform rect = crosshairGO.GetComponent<RectTransform>();
        rect.anchorMin = new Vector2(0.5f, 0.5f);
        rect.anchorMax = new Vector2(0.5f, 0.5f);
        rect.anchoredPosition = Vector2.zero;
        rect.sizeDelta = new Vector2(8f, 8f);
        Image image = crosshairGO.GetComponent<Image>();
        image.color = Color.white;
        CrosshairController crosshair = crosshairGO.AddComponent<CrosshairController>();
        SetObjectReference(crosshair, "crosshairImage", image);

        // Save prefab asset.
        string playerPrefabPath = Prefabs + "/ODM_Player.prefab";
        PrefabUtility.SaveAsPrefabAsset(player, playerPrefabPath);
        Object.DestroyImmediate(player);

        AssetDatabase.SaveAssets();
        AssetDatabase.Refresh();

        EditorUtility.DisplayDialog(
            "ODM Player Prefab Created",
            "Prefab created at " + playerPrefabPath +
            "\n\nDrag ODM_Player.prefab into your scene. Replace the placeholder capsule mesh with your own character model.",
            "OK");

        Selection.activeObject = AssetDatabase.LoadAssetAtPath<GameObject>(playerPrefabPath);
    }

    private static void ConfigureHook(SerializedProperty hook, Transform origin, LineRenderer linePrefab)
    {
        hook.FindPropertyRelative("launchPoint").objectReferenceValue = origin;
        hook.FindPropertyRelative("linePrefab").objectReferenceValue = linePrefab;
        hook.FindPropertyRelative("cableColor").colorValue = Color.black;
    }

    private static Transform CreateChild(Transform parent, string name, Vector3 localPosition)
    {
        GameObject child = new GameObject(name);
        child.transform.SetParent(parent, false);
        child.transform.localPosition = localPosition;
        return child.transform;
    }

    private static void SetObjectReference(Object target, string property, Object value)
    {
        SerializedObject so = new SerializedObject(target);
        so.FindProperty(property).objectReferenceValue = value;
        so.ApplyModifiedPropertiesWithoutUndo();
    }

    private static void SetFloat(Object target, string property, float value)
    {
        SerializedObject so = new SerializedObject(target);
        so.FindProperty(property).floatValue = value;
        so.ApplyModifiedPropertiesWithoutUndo();
    }

    private static void SetLayerMask(Object target, string property, LayerMask value)
    {
        SerializedObject so = new SerializedObject(target);
        so.FindProperty(property).intValue = value.value;
        so.ApplyModifiedPropertiesWithoutUndo();
    }

    private static Material GetCableMaterial()
    {
        string path = Materials + "/ODM_Cable.mat";
        Material existing = AssetDatabase.LoadAssetAtPath<Material>(path);
        if (existing != null) return existing;

        Shader shader = Shader.Find("Sprites/Default");
        if (shader == null) shader = Shader.Find("Unlit/Color");
        Material material = new Material(shader);
        material.color = Color.black;
        AssetDatabase.CreateAsset(material, path);
        return material;
    }

    private static void EnsureFolders()
    {
        if (!AssetDatabase.IsValidFolder(Root))
            AssetDatabase.CreateFolder("Assets", "ODMStarter");
        if (!AssetDatabase.IsValidFolder(Scripts))
            AssetDatabase.CreateFolder(Root, "Scripts");
        if (!AssetDatabase.IsValidFolder(Prefabs))
            AssetDatabase.CreateFolder(Root, "Prefabs");
        if (!AssetDatabase.IsValidFolder(Materials))
            AssetDatabase.CreateFolder(Root, "Materials");
    }
}
#endif
