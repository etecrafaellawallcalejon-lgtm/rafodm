export const ORIGINAL_FILES: Record<string, string> = {
  ODMController: `using UnityEngine;

[DefaultExecutionOrder(-200)]
public class ODMController : MonoBehaviour
{
    [Header("References")]
    [SerializeField] private PlayerMovement playerMovement;
    [SerializeField] private PlayerCamera playerCamera;
    [SerializeField] private ODMHook leftHook = new ODMHook();
    [SerializeField] private ODMHook rightHook = new ODMHook();

    [Header("Hook Settings")]
    [SerializeField, Min(1f)] private float maxRange = 80f;
    [SerializeField] private float pullAcceleration = 48f;
    [SerializeField] private float maxHookSpeed = 34f;
    [SerializeField] private float ropeSlack = 0.35f;
    [SerializeField] private float ropeTension = 5.5f;
    [SerializeField] private float radialDamping = 2.2f;
    [SerializeField] private float releaseMomentumMultiplier = 0.96f;
    [SerializeField] private LayerMask hookableLayers = ~0;

    [Header("Smooth Dash")]
    [SerializeField] private float attachDashImpulse = 8f;
    [SerializeField] private float switchDashImpulse = 5f;
    [SerializeField] private float dashBlendTime = 0.22f;
    [SerializeField] private AnimationCurve dashCurve = new AnimationCurve(
        new Keyframe(0f, 1f), new Keyframe(1f, 0f));

    [Header("Options")]
    [SerializeField] private bool allowHookWhileGrounded = true;
    [SerializeField] private bool drawDebugRay;

    private Vector3 odmVelocity;
    private Vector3 dashDirection;
    private float dashTimer;

    public bool LeftAttached => leftHook.attached;
    public bool RightAttached => rightHook.attached;

    private void Awake()
    {
        if (playerMovement == null) playerMovement = GetComponent<PlayerMovement>();
        leftHook.Initialize(transform);
        rightHook.Initialize(transform);
    }

    private void Update()
    {
        if (playerMovement == null || playerCamera == null) return;

        if (Input.GetKeyDown(KeyCode.Q)) FireHook(leftHook);
        if (Input.GetKeyDown(KeyCode.E)) FireHook(rightHook);
        if (Input.GetKeyDown(KeyCode.R))
        {
            FireHook(leftHook);
            FireHook(rightHook);
        }

        if (Input.GetKeyUp(KeyCode.Q)) leftHook.Release();
        if (Input.GetKeyUp(KeyCode.E)) rightHook.Release();
        if (Input.GetKeyUp(KeyCode.R)) ReleaseAll();

        UpdateRopePhysics(Time.deltaTime);
    }

    private void LateUpdate()
    {
        leftHook.UpdateVisual(transform.position);
        rightHook.UpdateVisual(transform.position);
    }

    private void FireHook(ODMHook hook)
    {
        if (!allowHookWhileGrounded && playerMovement.IsGrounded) return;

        Ray ray = playerCamera.GetCenterRay();
        if (drawDebugRay) Debug.DrawRay(ray.origin, ray.direction * maxRange, Color.cyan, 1f);

        if (!Physics.Raycast(ray, out RaycastHit hit, maxRange, hookableLayers,
            QueryTriggerInteraction.Ignore)) return;

        bool switching = leftHook.attached || rightHook.attached;
        Vector3 direction = (hit.point - transform.position).normalized;

        hook.Attach(hit, Vector3.Distance(transform.position, hit.point) + ropeSlack);

        dashDirection = direction;
        dashTimer = dashBlendTime;
        float impulse = switching ? switchDashImpulse : attachDashImpulse;
        playerMovement.AddExternalImpulse(direction * impulse);
        odmVelocity = Vector3.ClampMagnitude(odmVelocity + direction * impulse, maxHookSpeed);
    }

    private void UpdateRopePhysics(float dt)
    {
        Vector3 acceleration = Vector3.zero;
        int count = 0;
        AccumulateHookForce(leftHook, ref acceleration, ref count);
        AccumulateHookForce(rightHook, ref acceleration, ref count);

        bool hasHook = count > 0;
        if (hasHook)
        {
            acceleration /= count;
            if (dashTimer > 0f)
            {
                float t = 1f - dashTimer / Mathf.Max(0.01f, dashBlendTime);
                acceleration += dashDirection * (attachDashImpulse * 2.5f * dashCurve.Evaluate(t));
                dashTimer -= dt;
            }

            odmVelocity += acceleration * dt;
            odmVelocity = Vector3.ClampMagnitude(odmVelocity, maxHookSpeed);
            playerMovement.SetExternalVelocity(odmVelocity);
        }
        else
        {
            odmVelocity = Vector3.Lerp(odmVelocity, Vector3.zero, (1f - releaseMomentumMultiplier) * dt * 8f);
            playerMovement.SetExternalVelocity(odmVelocity);
        }
    }

    private void AccumulateHookForce(ODMHook hook, ref Vector3 total, ref int count)
    {
        if (!hook.attached) return;

        Vector3 anchor = hook.GetCurrentPoint();
        Vector3 offset = anchor - transform.position;
        float distance = offset.magnitude;
        if (distance < 0.01f) return;

        Vector3 direction = offset / distance;
        float distanceFactor = Mathf.Clamp(distance / 10f, 0.25f, 1f);
        float radialSpeed = Vector3.Dot(odmVelocity, direction);
        float damping = Mathf.Clamp(radialSpeed * radialDamping, -pullAcceleration * 0.35f, pullAcceleration * 0.5f);
        float pull = Mathf.Clamp(pullAcceleration * distanceFactor - damping, 0f, pullAcceleration);
        total += direction * pull;
        count++;
    }

    public void ReleaseAll()
    {
        leftHook.Release();
        rightHook.Release();
    }
}`,

  ODMHook: `using UnityEngine;

[System.Serializable]
public class ODMHook
{
    [HideInInspector] public bool attached;
    [HideInInspector] public Vector3 hitPoint;
    [HideInInspector] public Vector3 localHitPoint;
    [HideInInspector] public Transform hitTransform;
    [HideInInspector] public float ropeLength;
    [HideInInspector] public LineRenderer line;

    [Header("Cable")]
    public Transform launchPoint;
    public LineRenderer linePrefab;
    public Color cableColor = Color.black;
    [Min(0.002f)] public float cableWidth = 0.025f;

    public void Initialize(Transform owner)
    {
        if (line == null)
        {
            if (linePrefab != null)
                line = Object.Instantiate(linePrefab, owner);
            else
            {
                GameObject cable = new GameObject("ODM Cable");
                cable.transform.SetParent(owner, false);
                line = cable.AddComponent<LineRenderer>();
                Shader shader = Shader.Find("Sprites/Default");
                if (shader != null)
                    line.material = new Material(shader);
            }
        }

        line.useWorldSpace = true;
        line.positionCount = 2;
        line.startWidth = cableWidth;
        line.endWidth = cableWidth;
        line.startColor = cableColor;
        line.endColor = cableColor;
        line.alignment = LineAlignment.View;
        line.textureMode = LineTextureMode.Stretch;
        line.numCapVertices = 4;
        line.numCornerVertices = 2;
        line.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        line.receiveShadows = false;
        line.enabled = false;
    }

    public void Attach(RaycastHit hit, float initialRopeLength)
    {
        attached = true;
        hitPoint = hit.point;
        hitTransform = hit.transform;
        localHitPoint = hitTransform != null
            ? hitTransform.InverseTransformPoint(hit.point)
            : hit.point;
        ropeLength = Mathf.Max(0.1f, initialRopeLength);
        if (line != null)
        {
            line.enabled = true;
            line.positionCount = 2;
        }
    }

    public void Release()
    {
        attached = false;
        hitTransform = null;
        if (line != null) line.enabled = false;
    }

    public Vector3 GetCurrentPoint()
    {
        return hitTransform != null ? hitTransform.TransformPoint(localHitPoint) : hitPoint;
    }

    public void UpdateVisual(Vector3 fallbackOrigin)
    {
        if (line == null || !attached) return;

        Vector3 origin = launchPoint != null ? launchPoint.position : fallbackOrigin;
        Vector3 target = GetCurrentPoint();
        line.SetPosition(0, origin);
        line.SetPosition(1, target);
    }
}`,

  PlayerMovement: `using UnityEngine;

[DefaultExecutionOrder(100)]
[RequireComponent(typeof(CharacterController))]
public class PlayerMovement : MonoBehaviour
{
    [Header("Movement")]
    [SerializeField] private float walkSpeed = 5f;
    [SerializeField] private float runSpeed = 8f;
    [SerializeField] private float crouchSpeed = 2.5f;
    [SerializeField] private float acceleration = 18f;
    [SerializeField] private float airControl = 0.45f;

    [Header("Jump and Gravity")]
    [SerializeField] private float jumpHeight = 1.5f;
    [SerializeField] private float gravity = -25f;
    [SerializeField] private float groundedForce = -2f;

    [Header("Crouch")]
    [SerializeField] private float crouchHeight = 1.1f;
    [SerializeField] private float crouchTransitionSpeed = 12f;

    [Header("References")]
    [SerializeField] private Transform cameraTransform;

    [Header("Runtime (read only)")]
    [SerializeField] private bool isGrounded;
    [SerializeField] private bool isRunning;
    [SerializeField] private bool isCrouching;

    private CharacterController controller;
    private Vector3 planarVelocity;
    private Vector3 externalVelocity;
    private float verticalVelocity;
    private float standingHeight;
    private Vector3 standingCenter;

    public bool IsGrounded => isGrounded;
    public bool IsRunning => isRunning;
    public bool IsCrouching => isCrouching;
    public float CurrentPlanarSpeed => planarVelocity.magnitude;
    public CharacterController Controller => controller;

    private void Awake()
    {
        controller = GetComponent<CharacterController>();
        standingHeight = controller.height;
        standingCenter = controller.center;

        if (cameraTransform == null && Camera.main != null)
            cameraTransform = Camera.main.transform;
    }

    private void Update()
    {
        float dt = Time.deltaTime;
        isGrounded = controller.isGrounded;

        HandleCrouch(dt);
        HandleMovement(dt);
        HandleJumpAndGravity(dt);

        Vector3 totalVelocity = planarVelocity + externalVelocity;
        totalVelocity.y = verticalVelocity + externalVelocity.y;

        controller.Move(totalVelocity * dt);

        externalVelocity = Vector3.Lerp(externalVelocity, Vector3.zero, 0.35f * dt);
    }

    private void HandleMovement(float dt)
    {
        float x = Input.GetAxisRaw("Horizontal");
        float z = Input.GetAxisRaw("Vertical");

        Vector3 input = Vector3.ClampMagnitude(new Vector3(x, 0f, z), 1f);
        Transform basis = cameraTransform != null ? cameraTransform : transform;
        Vector3 forward = Vector3.ProjectOnPlane(basis.forward, Vector3.up).normalized;
        Vector3 right = Vector3.ProjectOnPlane(basis.right, Vector3.up).normalized;
        Vector3 direction = (forward * input.z + right * input.x).normalized;

        isRunning = Input.GetKey(KeyCode.LeftShift) && !isCrouching;
        float targetSpeed = isCrouching ? crouchSpeed : (isRunning ? runSpeed : walkSpeed);
        Vector3 targetVelocity = direction * targetSpeed;

        float control = isGrounded ? 1f : airControl;
        planarVelocity = Vector3.MoveTowards(
            planarVelocity, targetVelocity, acceleration * control * dt);
    }

    private void HandleJumpAndGravity(float dt)
    {
        if (isGrounded && verticalVelocity < 0f)
            verticalVelocity = groundedForce;

        if (isGrounded && Input.GetButtonDown("Jump") && !isCrouching)
            verticalVelocity = Mathf.Sqrt(jumpHeight * -2f * gravity);

        verticalVelocity += gravity * dt;
    }

    private void HandleCrouch(float dt)
    {
        isCrouching = Input.GetKey(KeyCode.LeftControl) || Input.GetKey(KeyCode.C);

        float targetHeight = isCrouching ? crouchHeight : standingHeight;
        controller.height = Mathf.Lerp(controller.height, targetHeight, crouchTransitionSpeed * dt);

        float centerY = standingCenter.y - (standingHeight - controller.height) * 0.5f;
        controller.center = new Vector3(standingCenter.x, centerY, standingCenter.z);
    }

    public void AddExternalAcceleration(Vector3 accelerationVector, float deltaTime)
    {
        externalVelocity += accelerationVector * deltaTime;
    }

    public void SetExternalVelocity(Vector3 velocity)
    {
        externalVelocity = velocity;
    }

    public void AddExternalImpulse(Vector3 impulse)
    {
        externalVelocity += impulse;
    }

    public void SetCameraTransform(Transform target)
    {
        cameraTransform = target;
    }
}`,

  PlayerCamera: `using UnityEngine;

[DefaultExecutionOrder(-50)]
public class PlayerCamera : MonoBehaviour
{
    [Header("References")]
    [SerializeField] private Transform target;
    [SerializeField] private Transform firstPersonAnchor;

    [Header("Camera Distance")]
    [SerializeField] private float minDistance = 0f;
    [SerializeField] private float maxDistance = 5f;
    [SerializeField] private float startingDistance = 3.5f;
    [SerializeField] private float zoomSpeed = 1.5f;
    [SerializeField] private float firstPersonThreshold = 0.35f;

    [Header("Look")]
    [SerializeField] private float sensitivity = 2.5f;
    [SerializeField] private float minPitch = -70f;
    [SerializeField] private float maxPitch = 80f;
    [SerializeField] private float positionSmooth = 15f;
    [SerializeField] private float rotationSmooth = 18f;

    [Header("Collision")]
    [SerializeField] private LayerMask collisionMask = ~0;
    [SerializeField] private float collisionRadius = 0.2f;

    [Header("Cursor")]
    [SerializeField] private bool lockCursorOnStart = true;

    private float distance;
    private float yaw;
    private float pitch;
    private Camera cam;

    public Camera Camera => cam;
    public bool IsFirstPerson => distance <= firstPersonThreshold;
    public float Distance => distance;

    private void Awake()
    {
        cam = GetComponent<Camera>();
        if (cam == null) cam = GetComponentInChildren<Camera>();

        distance = Mathf.Clamp(startingDistance, minDistance, maxDistance);

        if (target != null)
            yaw = target.eulerAngles.y;

        if (lockCursorOnStart)
            SetCursorLocked(true);
    }

    private void LateUpdate()
    {
        if (target == null || cam == null) return;

        if (Input.GetKeyDown(KeyCode.Escape))
            SetCursorLocked(Cursor.lockState != CursorLockMode.Locked);

        if (Cursor.lockState == CursorLockMode.Locked)
        {
            yaw += Input.GetAxis("Mouse X") * sensitivity;
            pitch -= Input.GetAxis("Mouse Y") * sensitivity;
            pitch = Mathf.Clamp(pitch, minPitch, maxPitch);
        }

        distance -= Input.GetAxis("Mouse ScrollWheel") * zoomSpeed;
        distance = Mathf.Clamp(distance, minDistance, maxDistance);

        Quaternion lookRotation = Quaternion.Euler(pitch, yaw, 0f);
        Vector3 desiredPosition;

        if (IsFirstPerson && firstPersonAnchor != null)
        {
            desiredPosition = firstPersonAnchor.position;
        }
        else
        {
            Vector3 pivot = target.position + Vector3.up * 1.5f;
            Vector3 backward = lookRotation * Vector3.back;
            float desiredDistance = Mathf.Max(distance, firstPersonThreshold + 0.05f);

            if (Physics.SphereCast(pivot, collisionRadius, backward, out RaycastHit hit,
                desiredDistance, collisionMask, QueryTriggerInteraction.Ignore))
            {
                desiredDistance = Mathf.Max(0.05f, hit.distance - collisionRadius);
            }

            desiredPosition = pivot + backward * desiredDistance;
        }

        transform.position = Vector3.Lerp(transform.position, desiredPosition,
            positionSmooth * Time.deltaTime);
        transform.rotation = Quaternion.Slerp(transform.rotation, lookRotation,
            rotationSmooth * Time.deltaTime);
    }

    public void SetCursorLocked(bool locked)
    {
        Cursor.lockState = locked ? CursorLockMode.Locked : CursorLockMode.None;
        Cursor.visible = !locked;
    }

    public Ray GetCenterRay()
    {
        return cam != null
            ? cam.ViewportPointToRay(new Vector3(0.5f, 0.5f, 0f))
            : new Ray(transform.position, transform.forward);
    }

    public void SetTarget(Transform newTarget)
    {
        target = newTarget;
    }
}`,

  CrosshairController: `using UnityEngine;
using UnityEngine.UI;

public class CrosshairController : MonoBehaviour
{
    [SerializeField] private Image crosshairImage;
    [SerializeField] private Color crosshairColor = Color.white;
    [SerializeField] private Vector2 size = new Vector2(12f, 12f);

    private void Awake()
    {
        if (crosshairImage == null)
            crosshairImage = GetComponent<Image>();

        if (crosshairImage != null)
        {
            crosshairImage.color = crosshairColor;
            crosshairImage.rectTransform.sizeDelta = size;
        }
    }

    private void OnValidate()
    {
        if (crosshairImage == null) return;
        crosshairImage.color = crosshairColor;
        crosshairImage.rectTransform.sizeDelta = size;
    }
}`,

  ODMStarterPrefabBuilder: `#if UNITY_EDITOR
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
        CharacterController cc = player.AddComponent<CharacterController>();
        cc.height = 2f;
        cc.radius = 0.35f;
        cc.center = new Vector3(0f, 1f, 0f);
        PlayerMovement movement = player.AddComponent<PlayerMovement>();

        GameObject visual = GameObject.CreatePrimitive(PrimitiveType.Capsule);
        visual.name = "Visual_ReplaceWithYourCharacter";
        visual.transform.SetParent(player.transform, false);
        visual.transform.localPosition = new Vector3(0f, 1f, 0f);
        visual.transform.localScale = new Vector3(0.68f, 1f, 0.68f);
        Collider visualCollider = visual.GetComponent<Collider>();
        if (visualCollider != null) Object.DestroyImmediate(visualCollider);

        // ... Remaining prefab setup (camera, hooks, missing AnimationController reference, 8x8 white square crosshair)
        string playerPrefabPath = Prefabs + "/ODM_Player.prefab";
        PrefabUtility.SaveAsPrefabAsset(player, playerPrefabPath);
        Object.DestroyImmediate(player);
        AssetDatabase.SaveAssets();
        AssetDatabase.Refresh();
    }
    // Helper methods omitted for brevity in diff preview.
}
#endif`,

  README_PREFAB: `UNITY 6.0 - ODM STARTER PLAYER (PREFAB GENERATOR)
Target: Unity 6.0 (6000.0.82f1)

INSTALL
1. Extract the ZIP.
2. Copy the included Assets folder into the Assets folder of your Unity project.
3. Wait for Unity to compile.
4. In Unity, choose Tools > ODM > Create Configured Player Prefab.
5. Drag ODM_Player.prefab from the Project window into your scene.
6. Press Play.

CONTROLS
WASD move | Space jump | Left Shift run | Left Ctrl or C crouch
Mouse look | Mouse wheel zoom
Q left hook | E right hook | R both
Escape unlocks/locks cursor.

LIMITATIONS
- Instant center-screen raycast with direct pull acceleration (not a pendulum simulation).
- AnimationController script was referenced by the prefab builder but not included.
- Placeholder capsule visual only.
- Static 8x8 white square crosshair.`,
};
