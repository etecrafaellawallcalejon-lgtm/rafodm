using UnityEngine;

namespace ODMTools
{
    /// <summary>
    /// Helper visual opcional e leve para o modelo do personagem + equipamento ODM.
    /// NÃO substitui PlayerMovement, ODMController ou Animator — apenas aplica inclinação
    /// visual sutil no filho do modelo e expõe as âncoras reais (l_tip/r_tip/lâminas).
    /// </summary>
    [DisallowMultipleComponent]
    public class ODMVisualRigHelper : MonoBehaviour
    {
        [Header("Modelo Visual (Filho do Player)")]
        [SerializeField] private Transform visualModelRoot;

        [Header("Âncoras Reais do Equipamento ODM")]
        [SerializeField] private Transform leftHookTip;
        [SerializeField] private Transform rightHookTip;
        [SerializeField] private Transform leftBladeRoot;
        [SerializeField] private Transform rightBladeRoot;
        [SerializeField] private Transform gasTankRoot;

        [Header("Inclinação Visual em Voo")]
        [SerializeField] private bool enableFlightLean = true;
        [SerializeField, Range(0f, 35f)] private float maxPitchLean = 16f;
        [SerializeField, Range(0f, 35f)] private float maxRollLean = 18f;
        [SerializeField] private float leanSmoothSpeed = 7f;

        private CharacterController characterController;
        private Quaternion initialLocalRotation = Quaternion.identity;
        private Vector3 lastWorldPosition;
        private float currentPitch;
        private float currentRoll;

        public Transform LeftHookTip => leftHookTip;
        public Transform RightHookTip => rightHookTip;
        public Transform LeftBladeRoot => leftBladeRoot;
        public Transform RightBladeRoot => rightBladeRoot;
        public Transform GasTankRoot => gasTankRoot;

        private void Awake()
        {
            characterController = GetComponent<CharacterController>();
            if (visualModelRoot == null)
            {
                Animator anim = GetComponentInChildren<Animator>(true);
                if (anim != null && anim.transform != transform)
                    visualModelRoot = anim.transform;
            }
            if (visualModelRoot != null)
                initialLocalRotation = visualModelRoot.localRotation;

            lastWorldPosition = transform.position;
        }

        private void LateUpdate()
        {
            if (!enableFlightLean || visualModelRoot == null) return;

            float dt = Time.deltaTime;
            if (dt <= 0.0001f) return;

            Vector3 worldVel = characterController != null
                ? characterController.velocity
                : (transform.position - lastWorldPosition) / dt;
            lastWorldPosition = transform.position;

            bool isAirborne = characterController != null && !characterController.isGrounded;
            Vector3 localVel = transform.InverseTransformDirection(worldVel);

            float targetPitch = 0f;
            float targetRoll = 0f;

            if (isAirborne && worldVel.sqrMagnitude > 4f)
            {
                targetPitch = Mathf.Clamp(localVel.z / 28f, -1f, 1f) * maxPitchLean;
                targetRoll = -Mathf.Clamp(localVel.x / 22f, -1f, 1f) * maxRollLean;
            }

            float t = 1f - Mathf.Exp(-leanSmoothSpeed * dt);
            currentPitch = Mathf.Lerp(currentPitch, targetPitch, t);
            currentRoll = Mathf.Lerp(currentRoll, targetRoll, t);

            visualModelRoot.localRotation = initialLocalRotation * Quaternion.Euler(currentPitch, 0f, currentRoll);
        }

        public void SetReferences(
            Transform modelRoot,
            Transform lTip,
            Transform rTip,
            Transform lBlade,
            Transform rBlade,
            Transform gasTank)
        {
            visualModelRoot = modelRoot;
            leftHookTip = lTip;
            rightHookTip = rTip;
            leftBladeRoot = lBlade;
            rightBladeRoot = rBlade;
            gasTankRoot = gasTank;
            if (visualModelRoot != null)
                initialLocalRotation = visualModelRoot.localRotation;
        }
    }
}
