import type { ODMParams, UnityFileSpec } from '../types/odm';

const f = (n: number, digits = 2) => {
  const fixed = Number(n.toFixed(digits));
  return `${fixed}f`;
};

export const UNITY_CORE_SCRIPTS: UnityFileSpec[] = [
  {
    id: 'ODMGearProfile',
    fileName: 'ODMGearProfile.cs',
    path: 'Assets/ODMStarter/Scripts/Core/ODMGearProfile.cs',
    category: 'Core',
    status: 'new',
    summary:
      'ScriptableObject que centraliza toda a física, câmera, gás, cabos e movimentação em perfis intercambiáveis.',
    highlights: [
      'Presets instantâneos (Equilibrado, Scout, Precisão) sem alterar prefabs',
      'Valores sincronizados automaticamente com o painel Parâmetros deste app',
      'Validação OnValidate garantindo limites fisicamente seguros',
    ],
    generate: (p: ODMParams) => `using UnityEngine;

namespace ODMStarter
{
    [CreateAssetMenu(fileName = "ODM_GearProfile", menuName = "ODM Starter/Gear Profile", order = 1)]
    public class ODMGearProfile : ScriptableObject
    {
        [Header("Hook & Pendulum Physics")]
        [Min(5f)] public float maxRange = ${f(p.maxRange, 1)};
        [Min(1f)] public float pullAcceleration = ${f(p.pullAcceleration, 1)};
        [Min(0f)] public float reelSpeed = ${f(p.reelSpeed, 1)};
        [Min(5f)] public float maxHookSpeed = ${f(p.maxHookSpeed, 1)};
        [Min(0f)] public float ropeSlack = ${f(p.ropeSlack, 2)};
        [Range(0f, 1f)] public float tensionStiffness = ${f(p.tensionStiffness, 2)};
        [Min(0f)] public float radialDamping = ${f(p.radialDamping, 2)};
        [Min(0f)] public float tangentialBoost = ${f(p.tangentialBoost, 1)};
        [Range(0f, 3f)] public float dualHookFanOffset = ${f(p.dualHookFanOffset, 2)};
        [Min(0f)] public float attachDashImpulse = ${f(p.attachDashImpulse, 1)};
        [Min(0f)] public float switchDashImpulse = ${f(p.switchDashImpulse, 1)};
        [Min(0.05f)] public float dashBlendTime = 0.22f;
        [Range(0.75f, 1f)] public float releaseMomentum = ${f(p.releaseMomentum, 3)};
        [Range(0f, 2f)] public float airDrag = ${f(p.airDrag, 2)};
        public float maxStretchTolerance = 8f;
        public float lineOfSightBreakDelay = 0.45f;
        public bool allowHookWhileGrounded = ${p.allowHookWhileGrounded ? 'true' : 'false'};
        public LayerMask hookableLayers = ~0;

        [Header("Pressurized Gas")]
        [Min(10f)] public float maxGas = ${f(p.maxGas, 0)};
        [Min(0f)] public float boostImpulse = ${f(p.boostImpulse, 1)};
        [Min(0f)] public float continuousBoostForce = ${f(p.continuousBoostForce, 1)};
        [Min(0f)] public float burstGasCost = ${f(p.burstGasCost, 1)};
        [Min(0f)] public float gasBurnRate = ${f(p.gasBurnRate, 1)};
        [Min(0f)] public float gasRechargeRate = ${f(p.gasRechargeRate, 1)};
        [Min(0f)] public float gasRechargeDelay = ${f(p.gasRechargeDelay, 2)};

        [Header("Cable Visuals (Catenary & Whip)")]
        [Range(2, 32)] public int cableSegments = ${Math.round(p.cableSegments)};
        [Min(0.005f)] public float cableWidth = ${f(p.cableWidth, 3)};
        [Min(0f)] public float whipAmplitude = ${f(p.whipAmplitude, 2)};
        [Min(1f)] public float whipFrequency = ${f(p.whipFrequency, 1)};
        [Range(0.01f, 0.35f)] public float extendTime = ${f(p.extendTime, 2)};
        public Color cableColorIdle = new Color(0.14f, 0.17f, 0.22f, 1f);
        public Color cableColorTension = new Color(0.96f, 0.62f, 0.04f, 1f);

        [Header("Camera & Dynamic Feel")]
        [Range(55f, 88f)] public float baseFov = ${f(p.baseFov, 1)};
        [Range(0f, 32f)] public float maxFovBoost = ${f(p.maxFovBoost, 1)};
        [Range(65f, 98f)] public float firstPersonBaseFov = ${f(p.firstPersonBaseFov, 1)};
        [Range(0f, 28f)] public float firstPersonMaxFovBoost = ${f(p.firstPersonMaxFovBoost, 1)};
        [Min(2.5f)] public float thirdPersonDistance = ${f(p.thirdPersonDistance, 2)};
        [Range(0f, 5f)] public float odmSpeedExtraDistance = ${f(p.odmSpeedExtraDistance, 2)};
        [Range(0f, 16f)] public float bankAngleDeg = ${f(p.bankAngleDeg, 1)};
        [Range(0f, 1f)] public float shakeTrauma = ${f(p.shakeTrauma, 2)};
        [Min(1f)] public float positionSmooth = ${f(p.positionSmooth, 1)};
        [Min(1f)] public float rotationSmooth = ${f(p.rotationSmooth, 1)};
        [Range(0.1f, 1.5f)] public float firstPersonThreshold = ${f(p.firstPersonThreshold, 2)};
        [Min(0.1f)] public float sensitivity = ${f(p.sensitivity, 2)};
        public Vector3 shoulderOffset = new Vector3(0.55f, 1.72f, 0f);

        [Header("Wind & Speed Lines VFX")]
        [Min(1f)] public float windMinSpeed = ${f(p.windMinSpeed, 1)};
        [Range(0f, 2f)] public float windIntensity = ${f(p.windIntensity, 2)};

        [Header("Movement & Wall-Run")]
        [Min(1f)] public float walkSpeed = ${f(p.walkSpeed, 1)};
        [Min(1f)] public float runSpeed = ${f(p.runSpeed, 1)};
        [Min(0.5f)] public float crouchSpeed = ${f(p.crouchSpeed, 1)};
        [Min(2f)] public float groundAcceleration = ${f(p.groundAcceleration, 1)};
        [Min(2f)] public float groundDeceleration = ${f(p.groundDeceleration, 1)};
        [Range(0.1f, 1f)] public float airControl = ${f(p.airControl, 2)};
        [Min(0.2f)] public float jumpHeight = ${f(p.jumpHeight, 2)};
        [Range(0, 8)] public int maxAirDashes = ${Math.round(p.maxAirDashes)};
        [Min(0.05f)] public float airDashCooldown = ${f(p.airDashCooldown, 2)};
        public float gravity = ${f(p.gravity, 1)};
        [Min(0f)] public float coyoteTime = ${f(p.coyoteTime, 2)};
        [Min(0f)] public float jumpBufferTime = ${f(p.jumpBufferTime, 2)};
        [Min(0f)] public float wallRunSpeed = ${f(p.wallRunSpeed, 1)};
        public float wallRunGravity = ${f(p.wallRunGravity, 1)};
        public float wallCheckDistance = 0.85f;

        private void OnValidate()
        {
            if (runSpeed < walkSpeed) runSpeed = walkSpeed;
            if (maxHookSpeed < runSpeed) maxHookSpeed = runSpeed;
            if (gravity > -1f) gravity = -1f;
            if (wallRunGravity > 0f) wallRunGravity = 0f;
            cableSegments = Mathf.Clamp(cableSegments, 2, 32);
        }
    }
}
`,
  },

  {
    id: 'ODMInputReader',
    fileName: 'ODMInputReader.cs',
    path: 'Assets/ODMStarter/Scripts/Core/ODMInputReader.cs',
    category: 'Core',
    status: 'new',
    summary:
      'Camada desacoplada de leitura de input com suporte a teclas configuráveis, buffer de pulo e boost de gás.',
    highlights: [
      'Centraliza todos os comandos (Q, E, R, Shift, Space, V, Esc)',
      'Fácil substituição pelo New Input System sem tocar nos controllers',
      'Evita conflito entre correr no solo e usar gás no ar',
    ],
    generate: () => `using UnityEngine;

namespace ODMStarter
{
    [DefaultExecutionOrder(-300)]
    public class ODMInputReader : MonoBehaviour
    {
        [Header("Key Bindings")]
        [SerializeField] private KeyCode leftHookKey = KeyCode.Q;
        [SerializeField] private KeyCode rightHookKey = KeyCode.E;
        [SerializeField] private KeyCode dualHookKey = KeyCode.R;
        [SerializeField] private KeyCode runAndBoostKey = KeyCode.LeftShift;
        [SerializeField] private KeyCode crouchKey = KeyCode.LeftControl;
        [SerializeField] private KeyCode altCrouchKey = KeyCode.C;
        [SerializeField] private KeyCode jumpKey = KeyCode.Space;
        [SerializeField] private KeyCode togglePerspectiveKey = KeyCode.V;
        [SerializeField] private KeyCode toggleCursorKey = KeyCode.Escape;

        public Vector2 MoveInput { get; private set; }
        public Vector2 LookInput { get; private set; }
        public float ScrollDelta { get; private set; }

        public bool JumpDown { get; private set; }
        public bool JumpHeld { get; private set; }
        public bool RunHeld { get; private set; }
        public bool CrouchHeld { get; private set; }

        public bool LeftHookDown { get; private set; }
        public bool LeftHookHeld { get; private set; }
        public bool LeftHookUp { get; private set; }

        public bool RightHookDown { get; private set; }
        public bool RightHookHeld { get; private set; }
        public bool RightHookUp { get; private set; }

        public bool DualHookDown { get; private set; }
        public bool DualHookHeld { get; private set; }
        public bool DualHookUp { get; private set; }

        public bool GasBoostDown { get; private set; }
        public bool GasBoostHeld { get; private set; }
        public bool GasBoostUp { get; private set; }

        public bool TogglePerspectiveDown { get; private set; }
        public bool ToggleCursorDown { get; private set; }

        private void Update()
        {
            float moveX = Input.GetAxisRaw("Horizontal");
            float moveY = Input.GetAxisRaw("Vertical");
            MoveInput = Vector2.ClampMagnitude(new Vector2(moveX, moveY), 1f);

            LookInput = new Vector2(Input.GetAxis("Mouse X"), Input.GetAxis("Mouse Y"));
            ScrollDelta = Input.GetAxis("Mouse ScrollWheel");

            JumpDown = Input.GetKeyDown(jumpKey);
            JumpHeld = Input.GetKey(jumpKey);
            RunHeld = Input.GetKey(runAndBoostKey);
            CrouchHeld = Input.GetKey(crouchKey) || Input.GetKey(altCrouchKey);

            LeftHookDown = Input.GetKeyDown(leftHookKey);
            LeftHookHeld = Input.GetKey(leftHookKey);
            LeftHookUp = Input.GetKeyUp(leftHookKey);

            RightHookDown = Input.GetKeyDown(rightHookKey);
            RightHookHeld = Input.GetKey(rightHookKey);
            RightHookUp = Input.GetKeyUp(rightHookKey);

            DualHookDown = Input.GetKeyDown(dualHookKey);
            DualHookHeld = Input.GetKey(dualHookKey);
            DualHookUp = Input.GetKeyUp(dualHookKey);

            GasBoostDown = Input.GetKeyDown(runAndBoostKey);
            GasBoostHeld = Input.GetKey(runAndBoostKey);
            GasBoostUp = Input.GetKeyUp(runAndBoostKey);

            TogglePerspectiveDown = Input.GetKeyDown(togglePerspectiveKey);
            ToggleCursorDown = Input.GetKeyDown(toggleCursorKey);
        }
    }
}
`,
  },

  {
    id: 'ODMHook',
    fileName: 'ODMHook.cs',
    path: 'Assets/ODMStarter/Scripts/Core/ODMHook.cs',
    category: 'Core',
    status: 'upgraded',
    originalKey: 'ODMHook',
    summary:
      'Cabo multi-segmento com animação de lançamento, chicote harmônico amortecido, rastreamento de âncora móvel e cor por tensão.',
    highlights: [
      'Evolui de 2 vértices estáticos para curva multi-segmento animada',
      'Calcula velocidade instantânea da plataforma/alvo móvel ancorado',
      'Checagem de integridade (esticamento máximo e oclusão de linha de visão)',
      'Suporte a prefab de garra/clamp na superfície atingida',
    ],
    generate: () => `using System;
using UnityEngine;

namespace ODMStarter
{
    public enum HookSide
    {
        Left = 0,
        Right = 1
    }

    [Serializable]
    public class ODMHook
    {
        [Header("Setup")]
        public HookSide side;
        public Transform launchPoint;
        public LineRenderer linePrefab;
        public GameObject anchorClampPrefab;

        [Header("Visual Tuning")]
        public Color cableColorIdle = new Color(0.14f, 0.17f, 0.22f, 1f);
        public Color cableColorTension = new Color(0.96f, 0.62f, 0.04f, 1f);
        [Min(0.004f)] public float cableWidth = 0.03f;

        [NonSerialized] public bool attached;
        [NonSerialized] public Vector3 hitPoint;
        [NonSerialized] public Vector3 hitNormal = Vector3.up;
        [NonSerialized] public Vector3 localHitPoint;
        [NonSerialized] public Vector3 localHitNormal = Vector3.up;
        [NonSerialized] public Transform hitTransform;
        [NonSerialized] public float ropeLength;
        [NonSerialized] public float currentTension01;
        [NonSerialized] public LineRenderer line;

        private Transform ownerTransform;
        private GameObject anchorInstance;
        private Vector3[] segmentBuffer = Array.Empty<Vector3>();
        private Vector3 lastWorldAnchor;
        private Vector3 anchorVelocity;
        private float extendProgress;
        private float whipTime;
        private float occlusionTimer;

        private int segments = 18;
        private float whipAmplitude = 0.55f;
        private float whipFrequency = 16f;
        private float extendTime = 0.09f;

        public Vector3 AnchorVelocity => anchorVelocity;
        public float ExtendProgress => extendProgress;

        public void Initialize(Transform owner, ODMGearProfile profile)
        {
            ownerTransform = owner;
            ApplyProfile(profile);

            if (line == null)
            {
                if (linePrefab != null)
                {
                    line = UnityEngine.Object.Instantiate(linePrefab, owner);
                }
                else
                {
                    GameObject cableObj = new GameObject($"ODM_Cable_{side}");
                    cableObj.transform.SetParent(owner, false);
                    line = cableObj.AddComponent<LineRenderer>();
                    Shader shader = Shader.Find("Sprites/Default");
                    if (shader == null) shader = Shader.Find("Universal Render Pipeline/Unlit");
                    if (shader != null) line.material = new Material(shader);
                }
            }

            line.useWorldSpace = true;
            line.alignment = LineAlignment.View;
            line.textureMode = LineTextureMode.Stretch;
            line.numCapVertices = 4;
            line.numCornerVertices = 3;
            line.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            line.receiveShadows = false;
            line.positionCount = segments;
            line.startWidth = cableWidth;
            line.endWidth = cableWidth * 0.65f;
            line.enabled = false;

            EnsureBuffer();
        }

        public void ApplyProfile(ODMGearProfile profile)
        {
            if (profile == null) return;
            segments = Mathf.Clamp(profile.cableSegments, 2, 32);
            cableWidth = profile.cableWidth;
            whipAmplitude = profile.whipAmplitude;
            whipFrequency = profile.whipFrequency;
            extendTime = Mathf.Max(0.01f, profile.extendTime);
            cableColorIdle = profile.cableColorIdle;
            cableColorTension = profile.cableColorTension;
            if (line != null)
            {
                line.positionCount = segments;
                line.startWidth = cableWidth;
                line.endWidth = cableWidth * 0.65f;
            }
            EnsureBuffer();
        }

        private void EnsureBuffer()
        {
            if (segmentBuffer.Length != segments)
                segmentBuffer = new Vector3[segments];
        }

        public void Attach(RaycastHit hit, float initialRopeLength)
        {
            attached = true;
            hitPoint = hit.point;
            hitNormal = hit.normal.sqrMagnitude > 0.001f ? hit.normal.normalized : Vector3.up;
            hitTransform = hit.transform;

            if (hitTransform != null)
            {
                localHitPoint = hitTransform.InverseTransformPoint(hit.point);
                localHitNormal = hitTransform.InverseTransformDirection(hitNormal);
            }
            else
            {
                localHitPoint = hit.point;
                localHitNormal = hitNormal;
            }

            lastWorldAnchor = hit.point;
            anchorVelocity = Vector3.zero;
            ropeLength = Mathf.Max(0.8f, initialRopeLength);
            extendProgress = 0f;
            whipTime = 0f;
            occlusionTimer = 0f;
            currentTension01 = 0f;

            if (line != null)
            {
                line.enabled = true;
                line.positionCount = segments;
            }

            if (anchorClampPrefab != null)
            {
                if (anchorInstance == null)
                    anchorInstance = UnityEngine.Object.Instantiate(anchorClampPrefab);
                anchorInstance.SetActive(true);
                anchorInstance.transform.SetPositionAndRotation(hit.point, Quaternion.LookRotation(hitNormal));
            }
        }

        public void Release()
        {
            attached = false;
            hitTransform = null;
            anchorVelocity = Vector3.zero;
            currentTension01 = 0f;
            occlusionTimer = 0f;
            if (line != null) line.enabled = false;
            if (anchorInstance != null) anchorInstance.SetActive(false);
        }

        public Vector3 GetCurrentPoint()
        {
            return hitTransform != null ? hitTransform.TransformPoint(localHitPoint) : hitPoint;
        }

        public Vector3 GetCurrentNormal()
        {
            return hitTransform != null ? hitTransform.TransformDirection(localHitNormal).normalized : hitNormal;
        }

        public void SampleAnchorKinematics(float dt)
        {
            if (!attached || dt <= 0.00001f) return;
            Vector3 current = GetCurrentPoint();
            anchorVelocity = (current - lastWorldAnchor) / dt;
            lastWorldAnchor = current;

            if (anchorInstance != null && anchorInstance.activeSelf)
                anchorInstance.transform.SetPositionAndRotation(current, Quaternion.LookRotation(GetCurrentNormal()));
        }

        public bool CheckIntegrity(Vector3 playerPos, float maxAllowedDistance, LayerMask mask, float breakDelay, float dt)
        {
            if (!attached) return false;
            Vector3 anchor = GetCurrentPoint();
            Vector3 delta = anchor - playerPos;
            float dist = delta.magnitude;

            if (dist > maxAllowedDistance) return false;

            if (dist > 1.2f && Physics.Linecast(playerPos + Vector3.up * 1.1f, anchor - GetCurrentNormal() * 0.15f,
                out RaycastHit blocker, mask, QueryTriggerInteraction.Ignore))
            {
                if (blocker.transform != hitTransform)
                {
                    occlusionTimer += dt;
                    if (occlusionTimer >= breakDelay) return false;
                }
                else
                {
                    occlusionTimer = 0f;
                }
            }
            else
            {
                occlusionTimer = 0f;
            }

            return true;
        }

        public void SetVisualVisible(bool visible)
        {
            if (line != null) line.enabled = visible && attached;
            if (anchorInstance != null) anchorInstance.SetActive(visible && attached);
        }

        public void UpdateVisual(Vector3 fallbackOrigin, float dt, float tension01)
        {
            if (line == null || !attached) return;

            currentTension01 = Mathf.Clamp01(tension01);
            extendProgress = Mathf.Clamp01(extendProgress + dt / extendTime);
            whipTime += dt;

            Vector3 origin = launchPoint != null ? launchPoint.position : fallbackOrigin;
            Vector3 anchor = GetCurrentPoint();
            Vector3 tip = Vector3.Lerp(origin, anchor, extendProgress);

            Vector3 axis = tip - origin;
            float length = axis.magnitude;
            Vector3 dir = length > 0.001f ? axis / length : Vector3.forward;
            Vector3 sideVec = Vector3.Cross(dir, Vector3.up);
            if (sideVec.sqrMagnitude < 0.001f) sideVec = Vector3.Cross(dir, Vector3.right);
            sideVec.Normalize();
            Vector3 upVec = Vector3.Cross(sideVec, dir).normalized;

            float settle = Mathf.Exp(-whipTime * 7.5f) * (1f - currentTension01 * 0.7f);
            float sag = (1f - currentTension01) * Mathf.Clamp(length * 0.015f, 0f, 0.9f) * extendProgress;
            float sideSign = side == HookSide.Left ? -1f : 1f;

            EnsureBuffer();
            int count = segmentBuffer.Length;
            for (int i = 0; i < count; i++)
            {
                float t = count > 1 ? i / (float)(count - 1) : 1f;
                Vector3 pos = Vector3.Lerp(origin, tip, t);
                float envelope = Mathf.Sin(t * Mathf.PI);

                float whip = Mathf.Sin(t * Mathf.PI * 2.2f - whipTime * whipFrequency) * whipAmplitude * settle * envelope;
                pos += sideVec * (whip * sideSign);
                pos -= upVec * (sag * envelope);
                segmentBuffer[i] = pos;
            }

            line.SetPositions(segmentBuffer);
            Color tint = Color.Lerp(cableColorIdle, cableColorTension, currentTension01);
            line.startColor = tint;
            line.endColor = tint;
        }
    }
}
`,
  },

  {
    id: 'ODMController',
    fileName: 'ODMController.cs',
    path: 'Assets/ODMStarter/Scripts/Core/ODMController.cs',
    category: 'Core',
    status: 'upgraded',
    originalKey: 'ODMController',
    summary:
      'Motor híbrido de pêndulo físico + carretel ativo + gás direcional + fan-out inteligente no gancho duplo + preview em tempo real.',
    highlights: [
      'Remove velocidade radial para fora quando o cabo estica (pêndulo real!)',
      'Impulso tangencial guiado por WASD para curvas acrobáticas no ar',
      'Gancho duplo (R) aplica fan-out lateral automático em paredes planas',
      'Eventos C# completos para HUD, áudio, VFX, mira e Animator',
    ],
    generate: () => `using System;
using UnityEngine;

namespace ODMStarter
{
    public struct TargetPreview
    {
        public bool isValid;
        public float distance;
        public Vector3 point;
        public Vector3 normal;
        public string surfaceName;
    }

    [DefaultExecutionOrder(-100)]
    public class ODMController : MonoBehaviour
    {
        [Header("Profile")]
        [SerializeField] private ODMGearProfile profile;

        [Header("References")]
        [SerializeField] private ODMInputReader inputReader;
        [SerializeField] private PlayerMovement playerMovement;
        [SerializeField] private PlayerCamera playerCamera;
        [SerializeField] private GameObject odmEquipmentVisualRoot;
        [SerializeField] private bool startWithODMEquipped = true;
        private bool odmEquipped = true;

        public bool IsODMEquipped => odmEquipped;

        public void SetODMEquipped(bool equipped)
        {
            if (odmEquipped == equipped) return;
            odmEquipped = equipped;

            if (!odmEquipped)
            {
                ReleaseAll();
                if (gasSystem != null) gasSystem.SetContinuousBoost(false);
                OnTargetPreviewChanged?.Invoke(default);
            }

            if (odmEquipmentVisualRoot != null)
                odmEquipmentVisualRoot.SetActive(odmEquipped);

            if (leftHook != null) leftHook.SetVisualVisible(odmEquipped);
            if (rightHook != null) rightHook.SetVisualVisible(odmEquipped);
        }

        public void SetEquipmentVisualRoot(GameObject root)
        {
            odmEquipmentVisualRoot = root;
            if (odmEquipmentVisualRoot != null)
                odmEquipmentVisualRoot.SetActive(odmEquipped);
        }
        [SerializeField] private ODMGasSystem gasSystem;
        [SerializeField] private ODMHook leftHook = new ODMHook { side = HookSide.Left };
        [SerializeField] private ODMHook rightHook = new ODMHook { side = HookSide.Right };

        [Header("Runtime Debug")]
        [SerializeField] private bool drawDebugRay;

        public event Action<HookSide, Vector3, Vector3> OnHookAttached;
        public event Action<HookSide> OnHookReleased;
        public event Action<HookSide> OnHookFailed;
        public event Action<TargetPreview> OnTargetPreviewChanged;
        public event Action<float> OnSpeedChanged;
        public event Action<Vector3> OnGasBurst;

        private Vector3 odmVelocity;
        private Vector3 dashDirection;
        private Vector3 lastAccel;
        private float dashTimer;
        private float currentSpeed;
        private TargetPreview currentPreview;

        public ODMGearProfile Profile => profile;
        public bool LeftAttached => leftHook.attached;
        public bool RightAttached => rightHook.attached;
        public bool AnyAttached => leftHook.attached || rightHook.attached;
        public bool DualAttached => leftHook.attached && rightHook.attached;
        public float CurrentSpeed => currentSpeed;
        public Vector3 CurrentVelocity => odmVelocity;
        public Vector3 LastAcceleration => lastAccel;
        public TargetPreview CurrentPreview => currentPreview;
        public PlayerMovement Movement => playerMovement;
        public PlayerCamera CameraController => playerCamera;
        public ODMGasSystem GasSystem => gasSystem;

        public ODMHook GetHook(HookSide side) => side == HookSide.Left ? leftHook : rightHook;

        private void Awake()
        {
            if (inputReader == null) inputReader = GetComponent<ODMInputReader>();
            if (playerMovement == null) playerMovement = GetComponent<PlayerMovement>();
            if (gasSystem == null) gasSystem = GetComponent<ODMGasSystem>();
            if (playerCamera == null) playerCamera = GetComponentInChildren<PlayerCamera>();

            if (profile == null)
            {
                profile = ScriptableObject.CreateInstance<ODMGearProfile>();
                profile.name = "ODM_RuntimeDefaultProfile";
            }

            ApplyProfile(profile);
            leftHook.Initialize(transform, profile);
            rightHook.Initialize(transform, profile);

            odmEquipped = startWithODMEquipped;
            if (odmEquipmentVisualRoot != null)
                odmEquipmentVisualRoot.SetActive(odmEquipped);
            leftHook.SetVisualVisible(odmEquipped);
            rightHook.SetVisualVisible(odmEquipped);
        }

        public void ApplyProfile(ODMGearProfile newProfile)
        {
            if (newProfile == null) return;
            profile = newProfile;
            playerMovement?.ApplyProfile(profile);
            playerCamera?.ApplyProfile(profile);
            gasSystem?.ApplyProfile(profile);
            leftHook.ApplyProfile(profile);
            rightHook.ApplyProfile(profile);
        }

        private void Update()
        {
            if (playerMovement == null || playerCamera == null || inputReader == null) return;

            float dt = Time.deltaTime;
            if (inputReader.TogglePerspectiveDown)
                playerCamera.TogglePerspective();

            if (odmEquipped)
            {
                UpdateTargetPreview();
                HandleHookInputs();
                HandleGasInputs(dt);
                UpdatePhysics(dt);
            }
            else if (AnyAttached)
            {
                ReleaseAll();
            }

            if (playerMovement != null)
            {
                currentSpeed = playerMovement.Velocity.magnitude;
                OnSpeedChanged?.Invoke(currentSpeed);
            }
        }

        private void LateUpdate()
        {
            if (!odmEquipped) return;
            float dt = Time.deltaTime;
            float tensionL = leftHook.attached ? leftHook.currentTension01 : 0f;
            float tensionR = rightHook.attached ? rightHook.currentTension01 : 0f;
            leftHook.UpdateVisual(transform.position + Vector3.up * 1.2f, dt, tensionL);
            rightHook.UpdateVisual(transform.position + Vector3.up * 1.2f, dt, tensionR);
        }

        private void UpdateTargetPreview()
        {
            Ray ray = playerCamera.GetCenterRay();
            if (drawDebugRay) Debug.DrawRay(ray.origin, ray.direction * profile.maxRange, new Color(0.96f, 0.62f, 0.04f));

            TargetPreview preview = default;
            if (Physics.Raycast(ray, out RaycastHit hit, profile.maxRange, profile.hookableLayers,
                QueryTriggerInteraction.Ignore))
            {
                preview.isValid = true;
                preview.distance = hit.distance;
                preview.point = hit.point;
                preview.normal = hit.normal;
                preview.surfaceName = hit.collider != null ? hit.collider.name : "Surface";
            }

            currentPreview = preview;
            OnTargetPreviewChanged?.Invoke(preview);
        }

        private void HandleHookInputs()
        {
            if (inputReader.LeftHookDown) FireHook(leftHook, 0f);
            if (inputReader.RightHookDown) FireHook(rightHook, 0f);
            if (inputReader.DualHookDown)
            {
                FireHook(leftHook, -profile.dualHookFanOffset);
                FireHook(rightHook, profile.dualHookFanOffset);
            }

            if (inputReader.LeftHookUp && !inputReader.DualHookHeld) ReleaseHook(leftHook);
            if (inputReader.RightHookUp && !inputReader.DualHookHeld) ReleaseHook(rightHook);
            if (inputReader.DualHookUp) ReleaseAll();
        }

        private void HandleGasInputs(float dt)
        {
            if (gasSystem == null) return;

            bool airborneOrSwinging = !playerMovement.IsGrounded || AnyAttached;
            if (airborneOrSwinging && inputReader.GasBoostDown)
            {
                if (gasSystem.TryConsumeBurst(profile.burstGasCost))
                {
                    Vector3 boostDir = ResolveBoostDirection();
                    odmVelocity = Vector3.ClampMagnitude(odmVelocity + boostDir * profile.boostImpulse, profile.maxHookSpeed);
                    playerMovement.AddExternalImpulse(boostDir * profile.boostImpulse);
                    playerCamera.AddTrauma(profile.shakeTrauma * 0.65f);
                    OnGasBurst?.Invoke(boostDir);
                }
            }

            bool continuous = airborneOrSwinging && inputReader.GasBoostHeld && gasSystem.CurrentGas > 1f;
            gasSystem.SetContinuousBoost(continuous);
            if (continuous)
            {
                Vector3 boostDir = ResolveBoostDirection();
                odmVelocity += boostDir * (profile.continuousBoostForce * dt);
                odmVelocity = Vector3.ClampMagnitude(odmVelocity, profile.maxHookSpeed);
            }
        }

        private Vector3 ResolveBoostDirection()
        {
            Vector2 move = inputReader.MoveInput;
            Transform camT = playerCamera.transform;
            Vector3 forward = camT.forward;
            Vector3 right = camT.right;

            Vector3 dir = forward;
            if (move.sqrMagnitude > 0.04f)
                dir = (forward * Mathf.Max(0.2f, move.y) + right * move.x).normalized;

            return dir.normalized;
        }

        private void FireHook(ODMHook hook, float lateralOffsetAngle)
        {
            if (!profile.allowHookWhileGrounded && playerMovement.IsGrounded)
            {
                OnHookFailed?.Invoke(hook.side);
                return;
            }

            Ray ray = playerCamera.GetCenterRay();
            if (Mathf.Abs(lateralOffsetAngle) > 0.01f)
            {
                Vector3 right = playerCamera.transform.right;
                Vector3 spreadDir = (ray.direction + right * Mathf.Tan(lateralOffsetAngle * Mathf.Deg2Rad * 8f)).normalized;
                ray = new Ray(ray.origin, spreadDir);
            }

            if (!Physics.Raycast(ray, out RaycastHit hit, profile.maxRange, profile.hookableLayers,
                QueryTriggerInteraction.Ignore))
            {
                OnHookFailed?.Invoke(hook.side);
                return;
            }

            bool switching = AnyAttached;
            Vector3 playerCenter = transform.position + Vector3.up * 1.1f;
            Vector3 direction = (hit.point - playerCenter).normalized;
            float distance = Vector3.Distance(playerCenter, hit.point);

            hook.Attach(hit, distance + profile.ropeSlack);

            dashDirection = direction;
            dashTimer = profile.dashBlendTime;

            float impulse = switching ? profile.switchDashImpulse : profile.attachDashImpulse;
            odmVelocity = Vector3.ClampMagnitude(odmVelocity + direction * impulse, profile.maxHookSpeed);
            playerCamera.AddTrauma(profile.shakeTrauma * 0.5f);

            OnHookAttached?.Invoke(hook.side, hit.point, hit.normal);
        }

        private void ReleaseHook(ODMHook hook)
        {
            if (!hook.attached) return;
            odmVelocity += hook.AnchorVelocity * 0.65f;
            hook.Release();
            OnHookReleased?.Invoke(hook.side);
        }

        public void ReleaseAll()
        {
            ReleaseHook(leftHook);
            ReleaseHook(rightHook);
        }

        private void UpdatePhysics(float dt)
        {
            Vector3 playerCenter = transform.position + Vector3.up * 1.1f;
            float breakRange = profile.maxRange + profile.maxStretchTolerance;

            if (leftHook.attached)
            {
                leftHook.SampleAnchorKinematics(dt);
                if (!leftHook.CheckIntegrity(transform.position, breakRange, profile.hookableLayers,
                    profile.lineOfSightBreakDelay, dt))
                {
                    ReleaseHook(leftHook);
                }
            }

            if (rightHook.attached)
            {
                rightHook.SampleAnchorKinematics(dt);
                if (!rightHook.CheckIntegrity(transform.position, breakRange, profile.hookableLayers,
                    profile.lineOfSightBreakDelay, dt))
                {
                    ReleaseHook(rightHook);
                }
            }

            int activeHooks = 0;
            Vector3 accel = Vector3.zero;
            Vector3 convergedAnchor = Vector3.zero;

            if (leftHook.attached) { activeHooks++; convergedAnchor += leftHook.GetCurrentPoint(); }
            if (rightHook.attached) { activeHooks++; convergedAnchor += rightHook.GetCurrentPoint(); }

            playerMovement.SetHookState(activeHooks > 0);

            if (activeHooks > 0)
            {
                convergedAnchor /= activeHooks;
                ApplyHookForces(leftHook, playerCenter, ref accel, dt);
                ApplyHookForces(rightHook, playerCenter, ref accel, dt);
                accel /= activeHooks;

                // Dual-hook convergence bonus toward midpoint.
                if (activeHooks == 2)
                {
                    Vector3 toMid = (convergedAnchor - playerCenter).normalized;
                    accel += toMid * (profile.pullAcceleration * 0.25f);
                }

                // Tangential strafe swing control.
                Vector2 move = inputReader.MoveInput;
                if (move.sqrMagnitude > 0.01f)
                {
                    Vector3 strafe = playerCamera.transform.right * move.x;
                    accel += strafe * profile.tangentialBoost;
                }

                if (dashTimer > 0f)
                {
                    float t = Mathf.Clamp01(1f - dashTimer / Mathf.Max(0.01f, profile.dashBlendTime));
                    accel += dashDirection * (profile.attachDashImpulse * 2.2f * (1f - t));
                    dashTimer -= dt;
                }

                // Carry moving anchor inertia cleanly.
                Vector3 totalVel = odmVelocity + accel * dt;

                // True pendulum radial constraint: kill outward radial velocity when rope is taut.
                totalVel = ApplyPendulumConstraint(leftHook, playerCenter, totalVel);
                totalVel = ApplyPendulumConstraint(rightHook, playerCenter, totalVel);

                odmVelocity = Vector3.ClampMagnitude(totalVel, profile.maxHookSpeed);
                lastAccel = accel;
                playerMovement.SetExternalVelocity(odmVelocity);
            }
            else
            {
                // Release control back to PlayerMovement immediately when unhooked:
                // zero stale ODM velocity on ground so the player NEVER slides after flying,
                // and never overwrite Air Dash or custom impulses on PlayerMovement!
                if (playerMovement.IsGrounded)
                {
                    odmVelocity = Vector3.zero;
                    lastAccel = Vector3.zero;
                }
                else
                {
                    float dragFactor = Mathf.Exp(-(1f - profile.releaseMomentum) * 10f * dt - Mathf.Max(0.8f, profile.airDrag) * dt);
                    odmVelocity *= dragFactor;
                    lastAccel = Vector3.Lerp(lastAccel, Vector3.zero, 1f - Mathf.Exp(-14f * dt));
                    if (odmVelocity.sqrMagnitude < 0.04f) odmVelocity = Vector3.zero;
                }
            }
        }

        public void ClearMomentum()
        {
            odmVelocity = Vector3.zero;
            lastAccel = Vector3.zero;
            if (playerMovement != null)
                playerMovement.SetExternalVelocity(Vector3.zero);
        }

        private void ApplyHookForces(ODMHook hook, Vector3 playerCenter, ref Vector3 totalAccel, float dt)
        {
            if (!hook.attached) return;

            Vector3 anchor = hook.GetCurrentPoint();
            Vector3 offset = anchor - playerCenter;
            float distance = offset.magnitude;
            if (distance < 0.25f) return;

            Vector3 dir = offset / distance;

            // Active reel shortens the rope smoothly toward target.
            hook.ropeLength = Mathf.Max(1.6f, hook.ropeLength - profile.reelSpeed * dt);

            float stretch = Mathf.Max(0f, distance - hook.ropeLength);
            float tension01 = Mathf.Clamp01(stretch / 3.5f + 0.35f);
            hook.currentTension01 = tension01;

            float radialSpeed = Vector3.Dot(odmVelocity, dir);
            float distanceScale = Mathf.Clamp(distance / 12f, 0.3f, 1f);
            float damping = Mathf.Clamp(radialSpeed * profile.radialDamping, -profile.pullAcceleration * 0.4f, profile.pullAcceleration * 0.45f);
            float pull = Mathf.Clamp(profile.pullAcceleration * distanceScale + stretch * 14f - damping, 0f, profile.pullAcceleration * 1.45f);

            totalAccel += dir * pull;
        }

        private Vector3 ApplyPendulumConstraint(ODMHook hook, Vector3 playerCenter, Vector3 velocity)
        {
            if (!hook.attached) return velocity;

            Vector3 anchor = hook.GetCurrentPoint();
            Vector3 offset = anchor - playerCenter;
            float dist = offset.magnitude;
            if (dist < 0.2f || dist < hook.ropeLength) return velocity;

            Vector3 toAnchor = offset / dist;
            float radialSpeed = Vector3.Dot(velocity, toAnchor);
            if (radialSpeed < 0f)
            {
                velocity -= toAnchor * (radialSpeed * profile.tensionStiffness);
            }
            return velocity;
        }
    }
}
`,
  },

  {
    id: 'PlayerMovement',
    fileName: 'PlayerMovement.cs',
    path: 'Assets/ODMStarter/Scripts/Core/PlayerMovement.cs',
    category: 'Core',
    status: 'upgraded',
    originalKey: 'PlayerMovement',
    summary:
      'Locomoção terrestre reformulada sem engasgos: ordem de execução corrigida (0), SphereCast com histerese de solo, aceleração/desaceleração exponencial suave, rotação estável e dono único de CharacterController.Move.',
    highlights: [
      'SphereCast + groundedForce (-6.5f) eliminam tremores em rampas e terreno procedural',
      'Respeita acceleration e deceleration do Inspector com curvas exponenciais suaves',
      'Executa sempre após ODMController (-100) e antes de PlayerCamera.LateUpdate (+100)',
      'Mantém Coyote Time, Jump Buffer, Wall-Run, Air Dash (Espaço) e zero deslize no pouso',
    ],
    generate: () => `using System;
using UnityEngine;

namespace ODMStarter
{
    [DefaultExecutionOrder(0)]
    [RequireComponent(typeof(CharacterController))]
    public class PlayerMovement : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private ODMInputReader inputReader;
        [SerializeField] private Transform cameraTransform;

        [Header("Ground Movement (Smooth & Responsive)")]
        [SerializeField] private float walkSpeed = 6.5f;
        [SerializeField] private float runSpeed = 10.5f;
        [SerializeField] private float crouchSpeed = 3.2f;
        [Tooltip("Taxa de aceleração exponencial ao iniciar movimento ou mudar direção.")]
        [SerializeField] private float acceleration = 18f;
        [Tooltip("Taxa de desaceleração exponencial ao soltar WASD (firme sem escorregar).")]
        [SerializeField] private float deceleration = 22f;
        [Tooltip("Suavização da rotação horizontal do personagem em 3ª pessoa.")]
        [SerializeField] private float rotationSmooth = 14f;
        [SerializeField] private float airControl = 0.62f;

        [Header("Jump, Ground Probe & Gravity")]
        [SerializeField] private float jumpHeight = 1.9f;
        [SerializeField] private float gravity = -24f;
        [Tooltip("Força descendente aplicada no chão para manter colado em rampas/terreno procedural.")]
        [SerializeField] private float groundedForce = -6.5f;
        [SerializeField] private float groundCheckDistance = 0.18f;
        [SerializeField] private float groundStickGrace = 0.08f;
        [SerializeField] private float coyoteTime = 0.14f;
        [SerializeField] private float jumpBufferTime = 0.12f;

        [Header("Wall-Run")]
        [SerializeField] private float wallRunSpeed = 14f;
        [SerializeField] private float wallRunGravity = -3.2f;
        [SerializeField] private float wallCheckDistance = 0.85f;

        [Header("Air Dash (Space no ar — até 4x)")]
        [SerializeField] private float airDashSpeed = 20f;
        [SerializeField] private float airDashUpwardLift = 4.4f;
        [Range(0, 8)] [SerializeField] private int maxAirDashes = 4;
        [Min(0.05f)] [SerializeField] private float airDashCooldown = 0.22f;

        [Header("Landing & External Momentum")]
        [SerializeField] private float groundExternalBrake = 32f;
        [SerializeField] private float airExternalDrag = 2.2f;
        [SerializeField] private bool killMomentumOnLand = true;

        [Header("Crouch & Collision")]
        [SerializeField] private float crouchHeight = 1.15f;
        [SerializeField] private float crouchTransitionSpeed = 14f;
        [SerializeField] private LayerMask environmentMask = ~0;

        public event Action<float> OnLanded;
        public event Action OnJumped;
        public event Action OnAirDashed;
        public event Action<int> OnWallRunChanged;

        private CharacterController controller;
        private Vector3 planarVelocity;
        private Vector3 externalVelocity;
        private float verticalVelocity;
        private float standingHeight;
        private Vector3 standingCenter;

        private bool isGrounded;
        private bool wasGrounded;
        private bool isRunning;
        private bool isCrouching;
        private bool isHookActive;
        private bool isWallRunning;
        private int wallSide;
        private Vector3 wallNormal = Vector3.up;

        private float groundStickTimer;
        private float coyoteTimer;
        private float jumpBufferTimer;
        private float airPeakDownSpeed;
        private int airDashesRemaining;
        private float airDashCooldownTimer;
        private bool jumpedThisFrame;

        public bool IsGrounded => isGrounded;
        public bool IsRunning => isRunning;
        public bool IsCrouching => isCrouching;
        public bool IsWallRunning => isWallRunning;
        public int WallSide => wallSide;
        public Vector3 WallNormal => wallNormal;
        public float PlanarSpeed => new Vector3(Velocity.x, 0f, Velocity.z).magnitude;
        public float VerticalSpeed => Velocity.y;
        public Vector3 Velocity { get; private set; }
        public CharacterController Controller => controller;

        private void Awake()
        {
            controller = GetComponent<CharacterController>();
            if (inputReader == null) inputReader = GetComponent<ODMInputReader>();
            standingHeight = controller.height;
            standingCenter = controller.center;

            // Enforce safe CharacterController tolerances to prevent terrain snagging/jitter.
            if (controller.skinWidth < 0.04f) controller.skinWidth = 0.06f;
            if (controller.stepOffset < 0.3f) controller.stepOffset = 0.35f;
            controller.enableOverlapRecovery = true;

            if (cameraTransform == null && Camera.main != null)
                cameraTransform = Camera.main.transform;
        }

        private void OnValidate()
        {
            if (runSpeed < walkSpeed) runSpeed = walkSpeed;
            if (gravity > -1f) gravity = -1f;
            if (groundedForce > -1f) groundedForce = -1f;
            acceleration = Mathf.Max(2f, acceleration);
            deceleration = Mathf.Max(2f, deceleration);
        }

        public void ApplyProfile(ODMGearProfile profile)
        {
            if (profile == null) return;
            walkSpeed = profile.walkSpeed;
            runSpeed = profile.runSpeed;
            crouchSpeed = profile.crouchSpeed;
            acceleration = profile.groundAcceleration;
            deceleration = profile.groundDeceleration;
            airControl = profile.airControl;
            jumpHeight = profile.jumpHeight;
            maxAirDashes = Mathf.Clamp(profile.maxAirDashes, 0, 8);
            airDashCooldown = Mathf.Max(0.05f, profile.airDashCooldown);
            gravity = profile.gravity;
            coyoteTime = profile.coyoteTime;
            jumpBufferTime = profile.jumpBufferTime;
            wallRunSpeed = profile.wallRunSpeed;
            wallRunGravity = profile.wallRunGravity;
            wallCheckDistance = profile.wallCheckDistance;
        }

        private void Update()
        {
            if (Time.timeScale <= 0f) return;

            float dt = Time.deltaTime;
            if (dt <= 0.00001f) return;

            wasGrounded = isGrounded;
            bool probeGrounded = CheckGroundStable(dt);
            isGrounded = probeGrounded && !jumpedThisFrame && !isHookActive;
            jumpedThisFrame = false;

            if (airDashCooldownTimer > 0f)
                airDashCooldownTimer = Mathf.Max(0f, airDashCooldownTimer - dt);

            if (isGrounded)
            {
                coyoteTimer = coyoteTime;
                airDashesRemaining = maxAirDashes;
                if (!wasGrounded)
                {
                    if (killMomentumOnLand && !isHookActive)
                        externalVelocity = Vector3.zero;
                    else
                        externalVelocity.y = 0f;

                    if (airPeakDownSpeed > 3.5f)
                        OnLanded?.Invoke(airPeakDownSpeed);
                }
                else
                {
                    externalVelocity.y = 0f;
                }
                airPeakDownSpeed = 0f;
            }
            else
            {
                coyoteTimer = Mathf.Max(0f, coyoteTimer - dt);
                if (verticalVelocity < 0f)
                    airPeakDownSpeed = Mathf.Max(airPeakDownSpeed, -verticalVelocity);
            }

            bool jumpPressed = inputReader != null ? inputReader.JumpDown : Input.GetButtonDown("Jump");
            if (jumpPressed) jumpBufferTimer = jumpBufferTime;
            else jumpBufferTimer = Mathf.Max(0f, jumpBufferTimer - dt);

            HandleCrouch(dt);
            HandleWallRun();
            HandleMovement(dt);
            HandleJumpAndGravity(dt);

            // Compose final single-source-of-truth velocity vector.
            Vector3 totalVelocity = planarVelocity + externalVelocity;
            totalVelocity.y = verticalVelocity + externalVelocity.y;

            if (isWallRunning)
            {
                Vector3 alongWall = Vector3.ProjectOnPlane(transform.forward, wallNormal).normalized;
                float currentAlong = Mathf.Max(PlanarSpeed, wallRunSpeed);
                totalVelocity = alongWall * currentAlong + Vector3.up * Mathf.Max(totalVelocity.y, wallRunGravity);
            }

            controller.Move(totalVelocity * dt);
            Velocity = totalVelocity;

            if (controller.isGrounded && verticalVelocity <= 0f)
                groundStickTimer = groundStickGrace;

            // Smooth zero-slide decay for residual flying/dash velocity.
            if (!isHookActive)
            {
                if (isGrounded)
                {
                    float brake = 1f - Mathf.Exp(-groundExternalBrake * dt);
                    externalVelocity = Vector3.Lerp(externalVelocity, Vector3.zero, brake);
                    if (externalVelocity.sqrMagnitude < 0.02f)
                        externalVelocity = Vector3.zero;
                }
                else
                {
                    float dragFactor = Mathf.Exp(-airExternalDrag * dt);
                    externalVelocity.x *= dragFactor;
                    externalVelocity.z *= dragFactor;
                    externalVelocity.y *= Mathf.Exp(-airExternalDrag * 0.35f * dt);
                    if (externalVelocity.sqrMagnitude < 0.02f)
                        externalVelocity = Vector3.zero;
                }
            }
        }

        private bool CheckGroundStable(float dt)
        {
            if (controller.isGrounded)
            {
                groundStickTimer = groundStickGrace;
                return true;
            }

            // Secondary SphereCast prevents 1-frame ground-loss stutters on procedural terrain slopes.
            if (verticalVelocity <= 0.1f && !isHookActive)
            {
                float radius = Mathf.Max(0.1f, controller.radius * 0.88f);
                Vector3 origin = transform.position + Vector3.up * (radius + 0.08f);
                float dist = groundCheckDistance + 0.12f;
                if (Physics.SphereCast(origin, radius, Vector3.down, out RaycastHit hit, dist, environmentMask, QueryTriggerInteraction.Ignore))
                {
                    if (hit.collider.transform != transform && !hit.collider.transform.IsChildOf(transform) && hit.normal.y > 0.52f)
                    {
                        groundStickTimer = groundStickGrace;
                        return true;
                    }
                }
            }

            if (groundStickTimer > 0f && verticalVelocity <= 0.1f && !isHookActive)
            {
                groundStickTimer -= dt;
                return true;
            }

            return false;
        }

        private void HandleMovement(float dt)
        {
            Vector2 move = inputReader != null
                ? inputReader.MoveInput
                : new Vector2(Input.GetAxisRaw("Horizontal"), Input.GetAxisRaw("Vertical"));
            move = Vector2.ClampMagnitude(move, 1f);

            Transform basis = cameraTransform != null ? cameraTransform : transform;
            Vector3 forward = Vector3.ProjectOnPlane(basis.forward, Vector3.up);
            if (forward.sqrMagnitude < 0.0001f) forward = transform.forward;
            else forward.Normalize();

            Vector3 right = Vector3.ProjectOnPlane(basis.right, Vector3.up);
            if (right.sqrMagnitude < 0.0001f) right = transform.right;
            else right.Normalize();

            Vector3 direction = forward * move.y + right * move.x;
            bool hasInput = direction.sqrMagnitude > 0.0025f;
            if (hasInput) direction.Normalize();

            // Smooth yaw rotation — SOLE owner of transform.rotation (no fighting with Animator/camera).
            if (hasInput && !isWallRunning)
            {
                Quaternion targetRot = Quaternion.LookRotation(direction);
                transform.rotation = Quaternion.Slerp(transform.rotation, targetRot, 1f - Mathf.Exp(-rotationSmooth * dt));
            }
            else if (isHookActive && externalVelocity.sqrMagnitude > 4f && !isWallRunning)
            {
                Vector3 airDir = Vector3.ProjectOnPlane(externalVelocity, Vector3.up);
                if (airDir.sqrMagnitude > 0.2f)
                {
                    Quaternion airRot = Quaternion.LookRotation(airDir.normalized);
                    transform.rotation = Quaternion.Slerp(transform.rotation, airRot, 1f - Mathf.Exp(-(rotationSmooth * 0.7f) * dt));
                }
            }

            bool runHeld = inputReader != null ? inputReader.RunHeld : Input.GetKey(KeyCode.LeftShift);
            isRunning = isGrounded && runHeld && !isCrouching && hasInput;
            float targetSpeed = isCrouching ? crouchSpeed : (isRunning ? runSpeed : walkSpeed);
            Vector3 targetVelocity = hasInput ? direction * targetSpeed : Vector3.zero;

            if (isGrounded)
            {
                // Frame-rate independent smooth exponential response: silky acceleration, firm zero-slide stop.
                float response = hasInput ? acceleration : deceleration;
                float t = 1f - Mathf.Exp(-response * dt);
                planarVelocity = Vector3.Lerp(planarVelocity, targetVelocity, t);
                if (!hasInput && planarVelocity.sqrMagnitude < 0.015f)
                    planarVelocity = Vector3.zero;
            }
            else
            {
                if (hasInput)
                {
                    float t = 1f - Mathf.Exp(-(acceleration * airControl * 0.65f) * dt);
                    planarVelocity = Vector3.Lerp(planarVelocity, targetVelocity, t);
                }
                else if (!isHookActive)
                {
                    float airBrake = 1f - Mathf.Exp(-(airExternalDrag * 2.2f) * dt);
                    planarVelocity = Vector3.Lerp(planarVelocity, Vector3.zero, airBrake);
                }
            }
        }

        private void HandleWallRun()
        {
            int prevSide = wallSide;
            bool eligible = !isGrounded && wallRunSpeed > 0.1f && Velocity.magnitude > 6f;

            wallSide = 0;
            isWallRunning = false;
            wallNormal = Vector3.up;

            if (eligible)
            {
                Vector3 origin = transform.position + Vector3.up * 1.1f;
                Transform basis = cameraTransform != null ? cameraTransform : transform;

                if (Physics.Raycast(origin, basis.right, out RaycastHit hitR, wallCheckDistance, environmentMask,
                    QueryTriggerInteraction.Ignore) && hitR.collider.transform != transform && !hitR.collider.transform.IsChildOf(transform))
                {
                    wallSide = 1;
                    wallNormal = hitR.normal;
                    isWallRunning = true;
                }
                else if (Physics.Raycast(origin, -basis.right, out RaycastHit hitL, wallCheckDistance, environmentMask,
                    QueryTriggerInteraction.Ignore) && hitL.collider.transform != transform && !hitL.collider.transform.IsChildOf(transform))
                {
                    wallSide = -1;
                    wallNormal = hitL.normal;
                    isWallRunning = true;
                }
            }

            if (prevSide != wallSide)
                OnWallRunChanged?.Invoke(wallSide);
        }

        private void HandleJumpAndGravity(float dt)
        {
            if (isGrounded && verticalVelocity < 0f)
                verticalVelocity = groundedForce;

            if (jumpBufferTimer > 0f && !isCrouching)
            {
                if (coyoteTimer > 0f)
                {
                    verticalVelocity = Mathf.Sqrt(jumpHeight * -2f * gravity);
                    coyoteTimer = 0f;
                    jumpBufferTimer = 0f;
                    groundStickTimer = 0f;
                    jumpedThisFrame = true;
                    isGrounded = false;
                    OnJumped?.Invoke();
                }
                else if (isWallRunning)
                {
                    verticalVelocity = Mathf.Sqrt(jumpHeight * -2.2f * gravity);
                    externalVelocity += wallNormal * 10f;
                    isWallRunning = false;
                    wallSide = 0;
                    airDashesRemaining = maxAirDashes;
                    jumpBufferTimer = 0f;
                    jumpedThisFrame = true;
                    OnJumped?.Invoke();
                    OnWallRunChanged?.Invoke(0);
                }
                else if (!isGrounded && airDashesRemaining > 0 && airDashCooldownTimer <= 0f)
                {
                    Vector2 moveInput = inputReader != null ? inputReader.MoveInput : new Vector2(Input.GetAxisRaw("Horizontal"), Input.GetAxisRaw("Vertical"));
                    Transform refT = cameraTransform != null ? cameraTransform : transform;
                    Vector3 fwd = Vector3.ProjectOnPlane(refT.forward, Vector3.up).normalized;
                    Vector3 right = Vector3.ProjectOnPlane(refT.right, Vector3.up).normalized;
                    Vector3 dashDir = fwd * moveInput.y + right * moveInput.x;
                    if (dashDir.sqrMagnitude > 0.01f) dashDir.Normalize();
                    else dashDir = fwd;

                    float along = Vector3.Dot(planarVelocity + externalVelocity, dashDir);
                    float boost = along < airDashSpeed ? (airDashSpeed - Mathf.Max(0f, along)) : 8f;
                    externalVelocity += dashDir * boost;
                    verticalVelocity = Mathf.Max(verticalVelocity, airDashUpwardLift);
                    airDashesRemaining -= 1;
                    airDashCooldownTimer = airDashCooldown;
                    jumpBufferTimer = 0f;
                    OnAirDashed?.Invoke();
                }
            }

            if (!isGrounded || jumpedThisFrame)
            {
                float activeGravity = isWallRunning ? wallRunGravity : (isHookActive ? gravity * 0.45f : gravity);
                verticalVelocity += activeGravity * dt;
            }
        }

        private void HandleCrouch(float dt)
        {
            bool wantsCrouch = inputReader != null
                ? inputReader.CrouchHeld
                : (Input.GetKey(KeyCode.LeftControl) || Input.GetKey(KeyCode.C));

            if (!wantsCrouch && isCrouching)
            {
                float castDist = standingHeight - crouchHeight + 0.1f;
                Vector3 origin = transform.position + Vector3.up * (crouchHeight - controller.radius);
                if (Physics.SphereCast(origin, controller.radius * 0.85f, Vector3.up, out _, castDist,
                    environmentMask, QueryTriggerInteraction.Ignore))
                {
                    wantsCrouch = true;
                }
            }

            isCrouching = wantsCrouch;
            float targetHeight = isCrouching ? crouchHeight : standingHeight;
            controller.height = Mathf.Lerp(controller.height, targetHeight, 1f - Mathf.Exp(-crouchTransitionSpeed * dt));

            float centerY = standingCenter.y - (standingHeight - controller.height) * 0.5f;
            controller.center = new Vector3(standingCenter.x, centerY, standingCenter.z);
        }

        public void SetHookState(bool active) => isHookActive = active;
        public void SetExternalVelocity(Vector3 velocity) => externalVelocity = velocity;
        public Vector3 GetExternalVelocity() => externalVelocity;
        public void AddExternalImpulse(Vector3 impulse) => externalVelocity += impulse;
        public void AddExternalAcceleration(Vector3 accel, float dt) => externalVelocity += accel * dt;
        public void SetCameraTransform(Transform target) => cameraTransform = target;
    }
}
`,
  },

  {
    id: 'PlayerCamera',
    fileName: 'PlayerCamera.cs',
    path: 'Assets/ODMStarter/Scripts/Core/PlayerCamera.cs',
    category: 'Core',
    status: 'upgraded',
    originalKey: 'PlayerCamera',
    summary:
      'Câmera FPS e 3ª Pessoa reformulada: suavização apenas no pivô (zero atraso nas costas em voo ODM), distância confortável com recuo dinâmico por velocidade, FOV independente para 1P e 3P e preservação de pós-processamento URP.',
    highlights: [
      'Pivot-only smoothing + recuo dinâmico (+2.2m) impedem a câmera de colar nas costas no ODM',
      '1ª pessoa FPS real na altura dos olhos, sem lag e ocultando rosto/corpo (mantendo sombras)',
      'FOV dinâmico independente para 1ª pessoa (78°-98°) e 3ª pessoa (68°-88°)',
      'Preserva e garante renderPostProcessing = true em câmeras URP (Unity 6)',
    ],
    generate: () => `using System;
using System.Reflection;
using UnityEngine;
using UnityEngine.Rendering;

namespace ODMStarter
{
    [DefaultExecutionOrder(100)]
    public class PlayerCamera : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private Transform target;
        [SerializeField] private Transform firstPersonAnchor;
        [SerializeField] private Transform firstPersonHandMount;
        [SerializeField] private ODMInputReader inputReader;
        [SerializeField] private PlayerMovement playerMovement;
        [SerializeField] private ODMController odmController;
        [SerializeField] private Renderer[] bodyRenderersToHideInFP;

        [Header("Third-Person Framing (Confortável & Cinematográfica)")]
        [SerializeField] private float minDistance = 0f;
        [SerializeField] private float maxDistance = 11f;
        [Tooltip("Distância confortável atrás do personagem em 3ª pessoa.")]
        [SerializeField] private float startingDistance = 5.4f;
        [Tooltip("Recuo adicional suave quando o personagem acelera em alta velocidade com ODM.")]
        [SerializeField] private float odmSpeedExtraDistance = 2.2f;
        [SerializeField] private float zoomSpeed = 2.4f;
        [SerializeField] private float firstPersonThreshold = 0.5f;
        [SerializeField] private float perspectiveTransitionSpeed = 12f;
        [SerializeField] private Vector3 shoulderOffset = new Vector3(0.55f, 1.72f, 0f);
        [SerializeField] private float pivotFollowSmooth = 22f;
        [SerializeField] private float verticalFollowSmooth = 14f;

        [Header("First-Person FPS")]
        [Tooltip("Altura dos olhos em relação à base da cápsula do personagem.")]
        [SerializeField] private float firstPersonEyeHeight = 1.66f;
        [SerializeField] private float firstPersonNearClip = 0.04f;
        [SerializeField] private float thirdPersonNearClip = 0.1f;

        [Header("Look & Sensitivity")]
        [SerializeField] private float sensitivity = 2.2f;
        [Tooltip("0 = resposta FPS instantânea; valores maiores adicionam leve suavização.")]
        [SerializeField] private float lookSmooth = 0f;
        [SerializeField] private float minPitch = -84f;
        [SerializeField] private float maxPitch = 86f;

        [Header("Dynamic FOV (Independente 1P / 3P)")]
        [SerializeField] private float thirdPersonBaseFov = 68f;
        [SerializeField] private float thirdPersonMaxFov = 88f;
        [SerializeField] private float firstPersonBaseFov = 78f;
        [SerializeField] private float firstPersonMaxFov = 98f;
        [SerializeField] private float fovMinSpeed = 8f;
        [SerializeField] private float fovMaxSpeed = 48f;
        [SerializeField] private float fovSmoothIn = 6.5f;
        [SerializeField] private float fovSmoothOut = 4.5f;
        [SerializeField] private float boostFovBonus = 3.5f;

        [Header("Dynamic Banking & Trauma")]
        [SerializeField] private float bankAngleDeg = 6.5f;
        [SerializeField] private float traumaDecay = 1.85f;

        [Header("Collision (Anti-Wall Clipping)")]
        [SerializeField] private LayerMask collisionMask = ~0;
        [SerializeField] private float collisionRadius = 0.26f;
        [SerializeField] private float shoulderCheckRadius = 0.18f;
        [SerializeField] private float wallPadding = 0.18f;
        [SerializeField] private float minSafeThirdPersonDistance = 1.35f;
        [SerializeField] private float pullInSpeed = 30f;
        [SerializeField] private float pullOutSpeed = 9f;

        [Header("Post-Processing (URP / Unity 6)")]
        [SerializeField] private bool preservePostProcessing = true;
        [SerializeField] private bool lockCursorOnStart = true;

        private Camera cam;
        private float distance;
        private float lastThirdPersonDistance = 5.4f;
        private float currentSafeDistance;
        private float currentSpeedPullback;
        private float perspectiveBlend01; // 0 = 3rd person, 1 = 1st person

        private float targetYaw;
        private float targetPitch;
        private float yaw;
        private float pitch;
        private float currentRoll;
        private float currentFov;
        private float trauma;
        private float shakeSeed;
        private bool bodyHiddenInFP;
        private Vector3 smoothedPivot;
        private bool initializedPivot;

        private readonly RaycastHit[] hitBuffer = new RaycastHit[16];

        public static bool ExternalCursorControl = false;

        public Camera Camera => cam;
        public Transform FirstPersonHandMount => firstPersonHandMount;
        public Transform Target => target;
        public bool IsFirstPerson => distance <= firstPersonThreshold;
        public float PerspectiveBlend01 => perspectiveBlend01;
        public float Distance => distance;
        public float CurrentFov => currentFov;
        public float CurrentRoll => currentRoll;
        public float Sensitivity { get => sensitivity; set => sensitivity = Mathf.Max(0.1f, value); }
        public float ThirdPersonDistance
        {
            get => startingDistance;
            set
            {
                startingDistance = Mathf.Clamp(value, firstPersonThreshold + 1.0f, maxDistance);
                lastThirdPersonDistance = startingDistance;
                if (!IsFirstPerson) distance = startingDistance;
            }
        }
        public float CollisionRadius { get => collisionRadius; set => collisionRadius = Mathf.Clamp(value, 0.05f, 0.6f); }
        public float PerspectiveTransitionSpeed { get => perspectiveTransitionSpeed; set => perspectiveTransitionSpeed = Mathf.Max(1f, value); }

        private void Awake()
        {
            cam = GetComponent<Camera>();
            if (cam == null) cam = GetComponentInChildren<Camera>();

            if (target == null && transform.parent != null)
                target = transform.parent;

            if (target != null)
            {
                if (inputReader == null) inputReader = target.GetComponent<ODMInputReader>();
                if (playerMovement == null) playerMovement = target.GetComponent<PlayerMovement>();
                if (odmController == null) odmController = target.GetComponent<ODMController>();
            }

            if ((bodyRenderersToHideInFP == null || bodyRenderersToHideInFP.Length == 0) && target != null)
            {
                Transform visual = target.Find("Visual_ReplaceWithYourCharacter");
                if (visual != null)
                    bodyRenderersToHideInFP = visual.GetComponentsInChildren<Renderer>(true);
            }

            distance = Mathf.Clamp(startingDistance, minDistance, maxDistance);
            lastThirdPersonDistance = Mathf.Max(firstPersonThreshold + 1.5f, distance);
            currentSafeDistance = distance;
            perspectiveBlend01 = IsFirstPerson ? 1f : 0f;

            currentFov = IsFirstPerson ? firstPersonBaseFov : thirdPersonBaseFov;
            if (cam != null)
            {
                cam.fieldOfView = currentFov;
                if (preservePostProcessing)
                    EnsureURPPostProcessingEnabled(cam);
            }

            if (target != null)
            {
                targetYaw = yaw = target.eulerAngles.y;
                smoothedPivot = target.position + Vector3.up * shoulderOffset.y;
                initializedPivot = true;
            }
            shakeSeed = UnityEngine.Random.Range(0f, 100f);

            UpdateBodyVisibility(perspectiveBlend01 > 0.72f);
            if (lockCursorOnStart && !ExternalCursorControl) SetCursorLocked(true);
        }

        private static void EnsureURPPostProcessingEnabled(Camera targetCamera)
        {
            if (targetCamera == null) return;
            try
            {
                Type urpCamDataType = Type.GetType(
                    "UnityEngine.Rendering.Universal.UniversalAdditionalCameraData, Unity.RenderPipelines.Universal.Runtime");
                if (urpCamDataType == null) return;

                Component camData = targetCamera.GetComponent(urpCamDataType);
                if (camData == null)
                    camData = targetCamera.gameObject.AddComponent(urpCamDataType);

                PropertyInfo renderPP = urpCamDataType.GetProperty("renderPostProcessing", BindingFlags.Public | BindingFlags.Instance);
                if (renderPP != null && renderPP.CanWrite)
                    renderPP.SetValue(camData, true);
            }
            catch
            {
                // Safely ignore if Built-in pipeline or custom SRP is active.
            }
        }

        public void ConfigureCamera(
            Transform newTarget,
            Transform newFpAnchor,
            Transform newFpHandMount,
            Renderer[] bodyRenderers,
            LayerMask mask)
        {
            target = newTarget;
            firstPersonAnchor = newFpAnchor;
            firstPersonHandMount = newFpHandMount;
            bodyRenderersToHideInFP = bodyRenderers;
            collisionMask = mask;
        }

        public void RefreshBodyRenderers(Renderer[] renderers)
        {
            bodyRenderersToHideInFP = renderers;
            UpdateBodyVisibility(perspectiveBlend01 > 0.72f);
        }

        public void ApplyProfile(ODMGearProfile profile)
        {
            if (profile == null) return;
            thirdPersonBaseFov = profile.baseFov;
            thirdPersonMaxFov = profile.baseFov + profile.maxFovBoost;
            firstPersonBaseFov = profile.firstPersonBaseFov;
            firstPersonMaxFov = profile.firstPersonBaseFov + profile.firstPersonMaxFovBoost;
            startingDistance = Mathf.Clamp(profile.thirdPersonDistance, firstPersonThreshold + 1.2f, maxDistance);
            odmSpeedExtraDistance = profile.odmSpeedExtraDistance;
            if (!IsFirstPerson)
            {
                distance = startingDistance;
                lastThirdPersonDistance = startingDistance;
            }
            bankAngleDeg = profile.bankAngleDeg;
            pivotFollowSmooth = Mathf.Max(14f, profile.positionSmooth);
            firstPersonThreshold = profile.firstPersonThreshold;
            sensitivity = profile.sensitivity;
            shoulderOffset = profile.shoulderOffset;
        }

        public void AddTrauma(float amount)
        {
            trauma = Mathf.Clamp01(trauma + amount);
        }

        public void TogglePerspective()
        {
            if (IsFirstPerson)
                distance = Mathf.Max(firstPersonThreshold + 1.5f, lastThirdPersonDistance);
            else
            {
                lastThirdPersonDistance = Mathf.Max(firstPersonThreshold + 1.5f, distance);
                distance = 0f;
            }
        }

        public void SetFirstPerson(bool firstPerson)
        {
            if (firstPerson)
            {
                if (!IsFirstPerson) lastThirdPersonDistance = distance;
                distance = 0f;
            }
            else
            {
                distance = Mathf.Max(firstPersonThreshold + 1.5f, lastThirdPersonDistance);
            }
        }

        public void UpdateMotionEffects(Vector3 velocity, Vector3 lateralAccel, bool isBoosting, float wallSide, float dt)
        {
            float speed = velocity.magnitude;
            float speedRange = Mathf.Max(1f, fovMaxSpeed - fovMinSpeed);
            float speedT = Mathf.Clamp01((speed - fovMinSpeed) / speedRange);
            // Smooth S-curve so walking stays calm and high-speed ODM opens elegantly.
            float shapedT = speedT * speedT * (3f - 2f * speedT);

            float fpTargetFov = Mathf.Lerp(firstPersonBaseFov, firstPersonMaxFov, shapedT) + (isBoosting ? boostFovBonus : 0f);
            float tpTargetFov = Mathf.Lerp(thirdPersonBaseFov, thirdPersonMaxFov, shapedT) + (isBoosting ? boostFovBonus : 0f);
            float targetFov = Mathf.Lerp(tpTargetFov, fpTargetFov, perspectiveBlend01);

            float fovRate = targetFov > currentFov ? fovSmoothIn : fovSmoothOut;
            currentFov = Mathf.Lerp(currentFov, targetFov, 1f - Mathf.Exp(-fovRate * dt));
            if (cam != null) cam.fieldOfView = currentFov;

            // Dynamic pullback keeps the character comfortably framed during high-speed ODM flight.
            float targetPullback = odmSpeedExtraDistance * shapedT + (isBoosting ? 0.45f : 0f);
            currentSpeedPullback = Mathf.Lerp(currentSpeedPullback, targetPullback, 1f - Mathf.Exp(-5.5f * dt));

            float lateralDot = Vector3.Dot(lateralAccel, transform.right);
            float targetRoll = Mathf.Clamp(-lateralDot * 0.065f, -bankAngleDeg, bankAngleDeg);
            targetRoll += wallSide * (bankAngleDeg * 0.8f);
            currentRoll = Mathf.Lerp(currentRoll, targetRoll, 1f - Mathf.Exp(-9f * dt));

            trauma = Mathf.Max(0f, trauma - dt * traumaDecay);
        }

        private void LateUpdate()
        {
            if (target == null || cam == null) return;
            if (Time.timeScale <= 0f) return;

            float dt = Time.deltaTime;
            if (dt <= 0.00001f) return;

            if (!ExternalCursorControl)
            {
                bool toggleCursor = inputReader != null ? inputReader.ToggleCursorDown : Input.GetKeyDown(KeyCode.Escape);
                if (toggleCursor) SetCursorLocked(Cursor.lockState != CursorLockMode.Locked);
            }

            if (Cursor.lockState == CursorLockMode.Locked)
            {
                Vector2 look = inputReader != null
                    ? inputReader.LookInput
                    : new Vector2(Input.GetAxis("Mouse X"), Input.GetAxis("Mouse Y"));
                targetYaw += look.x * sensitivity;
                targetPitch = Mathf.Clamp(targetPitch - look.y * sensitivity, minPitch, maxPitch);
            }

            if (lookSmooth > 0.01f && !IsFirstPerson)
            {
                float lt = 1f - Mathf.Exp(-lookSmooth * dt);
                yaw = Mathf.Lerp(yaw, targetYaw, lt);
                pitch = Mathf.Lerp(pitch, targetPitch, lt);
            }
            else
            {
                yaw = targetYaw;
                pitch = targetPitch;
            }

            float scroll = inputReader != null ? inputReader.ScrollDelta : Input.GetAxis("Mouse ScrollWheel");
            if (Mathf.Abs(scroll) > 0.0001f)
            {
                distance = Mathf.Clamp(distance - scroll * zoomSpeed, minDistance, maxDistance);
                if (!IsFirstPerson) lastThirdPersonDistance = distance;
            }

            // Read live post-movement velocity & acceleration directly (ZERO 1-frame lag).
            if (playerMovement != null)
            {
                Vector3 vel = playerMovement.Velocity;
                Vector3 accel = odmController != null ? odmController.LastAcceleration : Vector3.zero;
                bool boosting = odmController != null && odmController.IsODMEquipped && odmController.GasSystem != null && odmController.GasSystem.IsBoosting;
                UpdateMotionEffects(vel, accel, boosting, playerMovement.WallSide, dt);
            }

            float shake = trauma * trauma;
            float shakeIntensity = IsFirstPerson ? 1.8f : 2.8f;
            float shakePitch = (Mathf.PerlinNoise(shakeSeed, Time.time * 28f) - 0.5f) * shakeIntensity * shake;
            float shakeYaw = (Mathf.PerlinNoise(shakeSeed + 17f, Time.time * 26f) - 0.5f) * shakeIntensity * shake;
            float shakeRoll = (Mathf.PerlinNoise(shakeSeed + 31f, Time.time * 24f) - 0.5f) * (shakeIntensity * 1.1f) * shake;

            Quaternion lookRotation = Quaternion.Euler(pitch + shakePitch, yaw + shakeYaw, currentRoll + shakeRoll);

            // Smooth perspective blend (0 = 3P, 1 = 1P).
            float targetBlend = IsFirstPerson ? 1f : 0f;
            perspectiveBlend01 = Mathf.Lerp(perspectiveBlend01, targetBlend, 1f - Mathf.Exp(-perspectiveTransitionSpeed * dt));
            if (Mathf.Abs(perspectiveBlend01 - targetBlend) < 0.002f) perspectiveBlend01 = targetBlend;

            // Hide player body/head/face renderers (preserving shadows!) in 1st person.
            UpdateBodyVisibility(perspectiveBlend01 > 0.55f);
            cam.nearClipPlane = Mathf.Lerp(thirdPersonNearClip, firstPersonNearClip, perspectiveBlend01);

            // 1st-person FPS eye anchor: centered directly on capsule axis (no mesh-rotation sway, zero lag).
            float eyeY = firstPersonAnchor != null
                ? Mathf.Max(firstPersonEyeHeight, firstPersonAnchor.localPosition.y)
                : firstPersonEyeHeight;
            Vector3 fpPos = target.position + Vector3.up * eyeY;

            // 3rd-person follow pivot: smooth ONLY the pivot (NOT the boom endpoint!)
            // so rapid ODM acceleration never pushes the camera into the character's back.
            Vector3 desiredBasePivot = target.position + Vector3.up * shoulderOffset.y;
            if (!initializedPivot)
            {
                smoothedPivot = desiredBasePivot;
                initializedPivot = true;
            }
            else
            {
                float hT = 1f - Mathf.Exp(-pivotFollowSmooth * dt);
                float vT = 1f - Mathf.Exp(-verticalFollowSmooth * dt);
                smoothedPivot.x = Mathf.Lerp(smoothedPivot.x, desiredBasePivot.x, hT);
                smoothedPivot.z = Mathf.Lerp(smoothedPivot.z, desiredBasePivot.z, hT);
                smoothedPivot.y = Mathf.Lerp(smoothedPivot.y, desiredBasePivot.y, vT);
            }

            Vector3 rightDir = lookRotation * Vector3.right;
            Vector3 backDir = lookRotation * Vector3.back;

            float safeShoulderX = shoulderOffset.x;
            if (Mathf.Abs(safeShoulderX) > 0.01f)
            {
                Vector3 sideDir = rightDir * Mathf.Sign(safeShoulderX);
                float sideDist = Mathf.Abs(safeShoulderX);
                if (CastIgnoringTarget(smoothedPivot, shoulderCheckRadius, sideDir, sideDist, out float hitDist))
                    safeShoulderX = Mathf.Sign(safeShoulderX) * Mathf.Max(0f, hitDist - wallPadding);
            }

            Vector3 safePivot = smoothedPivot + rightDir * safeShoulderX;
            float baseDist = Mathf.Max(distance, firstPersonThreshold + 1.0f);
            float desiredDist = Mathf.Clamp(baseDist + currentSpeedPullback, minSafeThirdPersonDistance, maxDistance + odmSpeedExtraDistance);
            float safeDist = desiredDist;

            if (CastIgnoringTarget(safePivot, collisionRadius, backDir, desiredDist, out float backHitDist))
            {
                safeDist = Mathf.Max(0.45f, backHitDist - wallPadding);
            }

            float distRate = safeDist < currentSafeDistance ? pullInSpeed : pullOutSpeed;
            currentSafeDistance = Mathf.Lerp(currentSafeDistance, safeDist, 1f - Mathf.Exp(-distRate * dt));
            Vector3 tpPos = safePivot + backDir * currentSafeDistance;

            transform.position = Vector3.Lerp(tpPos, fpPos, Mathf.SmoothStep(0f, 1f, perspectiveBlend01));
            transform.rotation = lookRotation;
        }

        private bool CastIgnoringTarget(Vector3 origin, float radius, Vector3 dir, float maxDist, out float closestDist)
        {
            closestDist = maxDist;
            bool found = false;
            int count = Physics.SphereCastNonAlloc(
                origin, radius, dir, hitBuffer, maxDist, collisionMask, QueryTriggerInteraction.Ignore);

            for (int i = 0; i < count; i++)
            {
                Collider col = hitBuffer[i].collider;
                if (col == null) continue;
                if (target != null && (col.transform == target || col.transform.IsChildOf(target)))
                    continue;
                if (col.name.Contains("ODM_AnchorClamp") || col.name.Contains("ODM_Cable"))
                    continue;

                float d = hitBuffer[i].distance;
                if (d < closestDist)
                {
                    closestDist = d;
                    found = true;
                }
            }
            return found;
        }

        private void UpdateBodyVisibility(bool hide)
        {
            if (bodyHiddenInFP == hide || bodyRenderersToHideInFP == null) return;
            bodyHiddenInFP = hide;
            ShadowCastingMode mode = hide ? ShadowCastingMode.ShadowsOnly : ShadowCastingMode.On;
            for (int i = 0; i < bodyRenderersToHideInFP.Length; i++)
            {
                if (bodyRenderersToHideInFP[i] != null)
                    bodyRenderersToHideInFP[i].shadowCastingMode = mode;
            }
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

        public void SetTarget(Transform newTarget) => target = newTarget;
    }
}
`,
  },
  {
    id: 'ODMMenuBridge',
    fileName: 'ODMMenuBridge.cs',
    path: 'Assets/ODMStarter/Scripts/Core/ODMMenuBridge.cs',
    category: 'Core',
    status: 'new',
    summary:
      'Coordenador central leve de estado de menus (Menu Inicial e Pausa ESC): garante que a tecla ESC nunca dispare dois scripts no mesmo frame e que o cursor do mouse e os controles do jogador voltem sempre corretamente ao despausar.',
    highlights: [
      'Impede conflito de ESC entre PlayerCamera e PauseMenuController',
      'Relock atrasado no LateUpdate garante que clicar em Continuar/Jogar sempre devolva o controle do mouse',
      'Reseta eixos presos (Input.ResetInputAxes) ao voltar para o jogo',
    ],
    generate: () => `using UnityEngine;

namespace ODMStarter
{
    public static class ODMMenuBridge
    {
        public static bool IsStartMenuOpen;
        public static bool IsPauseMenuOpen;

        private static int escapeConsumedFrame = -1;
        private static int pendingRelockFrames = 0;

        public static bool IsAnyBlockingOpen =>
            IsStartMenuOpen || IsPauseMenuOpen;

        public static bool WasEscapeConsumedThisFrame =>
            escapeConsumedFrame == Time.frameCount;

        public static void ConsumeEscapeThisFrame()
        {
            escapeConsumedFrame = Time.frameCount;
        }

        public static void RegisterManagedUI()
        {
            PlayerCamera.ExternalCursorControl = true;
        }

        public static void ApplyMenuState()
        {
            PlayerCamera.ExternalCursorControl = true;
            pendingRelockFrames = 0;
            Time.timeScale = 0f;
            Cursor.lockState = CursorLockMode.None;
            Cursor.visible = true;
        }

        public static void ApplyGameplayState()
        {
            PlayerCamera.ExternalCursorControl = true;
            if (IsAnyBlockingOpen)
            {
                ApplyMenuState();
                return;
            }
            Time.timeScale = 1f;
            Input.ResetInputAxes();
            LockCursorNow();
            // Re-apply for 2 frames so UI button click events inside Unity Editor never swallow the lock.
            pendingRelockFrames = 2;
        }

        public static void TickCursorRelock()
        {
            if (IsAnyBlockingOpen)
            {
                pendingRelockFrames = 0;
                return;
            }

            if (pendingRelockFrames > 0)
            {
                pendingRelockFrames--;
                LockCursorNow();
                return;
            }

            // Safety: if user clicked back inside the game viewport during active gameplay, re-lock mouse look.
            if (Cursor.lockState != CursorLockMode.Locked && Input.GetMouseButtonDown(0))
            {
                LockCursorNow();
            }
        }

        public static void ResetAllStates()
        {
            IsStartMenuOpen = false;
            IsPauseMenuOpen = false;
            escapeConsumedFrame = -1;
            pendingRelockFrames = 0;
            Time.timeScale = 1f;
        }

        private static void LockCursorNow()
        {
            Cursor.lockState = CursorLockMode.Locked;
            Cursor.visible = false;
        }
    }
}
`,
  },
];
