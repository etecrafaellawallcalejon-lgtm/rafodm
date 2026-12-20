using UnityEngine;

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

        // External velocity is momentum from hooks. It decays gradually,
        // preserving a controllable amount of momentum after releasing.
        externalVelocity = Vector3.Lerp(externalVelocity, Vector3.zero, 0.35f * dt);
    }

    private void HandleMovement(float dt)
    {
        float x = Input.GetAxisRaw("Horizontal");
        float z = Input.GetAxisRaw("Vertical");

        Vector3 input = new Vector3(x, 0f, z);
        input = Vector3.ClampMagnitude(input, 1f);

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

    /// <summary>
    /// Adds velocity from external systems such as the ODM hooks.
    /// Call this before this component's Update (ODMController has an earlier execution order).
    /// </summary>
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
}
