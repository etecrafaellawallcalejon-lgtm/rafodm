using UnityEngine;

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
}
