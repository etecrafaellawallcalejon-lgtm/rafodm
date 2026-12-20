using UnityEngine;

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

    // LateUpdate keeps cable endpoints aligned after CharacterController movement and camera motion.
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

        // Reattaching replaces this hook's old anchor immediately; the other hook remains active.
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
            // Keep a little inertia after releasing, instead of abruptly killing the movement.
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
        // Smooth continuous attraction makes the character start moving immediately,
        // instead of waiting for gravity or for the rope to become fully taut.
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
}
