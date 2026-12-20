using UnityEngine;

namespace ODMTools
{
    /// <summary>
    /// Ponte leve de animação em runtime sincronizada com os 12 estados reais Mixamo configurados no ODM Tools.
    /// Lê limites de velocidade, hotkeys e fator de combo diretamente do ODMProjectProfile (ou valores locais).
    /// Zero alocações por frame e zero dependência de UnityEditor.
    /// </summary>
    [DisallowMultipleComponent]
    public class ODMCharacterAnimationBridge : MonoBehaviour
    {
        [Header("Referências")]
        [SerializeField] private ODMProjectProfile profile;
        [SerializeField] private Animator animator;
        [SerializeField] private CharacterController characterController;

        [Header("Configuração Local (usada se Profile estiver vazio)")]
        [SerializeField] private bool enableAutomaticStateMachine = true;
        [SerializeField] private float walkSpeedThreshold = 0.45f;
        [SerializeField] private float runSpeedThreshold = 2.8f;
        [SerializeField] private float sprintSpeedMultiplier = 1.15f;
        [SerializeField] private float fallVerticalThreshold = -1.5f;
        [SerializeField] private float hardLandingHitSpeed = 15.0f;
        [SerializeField] private float attackComboCooldown = 0.45f;
        [SerializeField] private KeyCode attackHotkey = KeyCode.F;
        [SerializeField] private KeyCode saluteHotkey = KeyCode.G;
        [SerializeField] private KeyCode reloadHotkey = KeyCode.X;

        [Header("Estado Atual (Somente Leitura)")]
        [SerializeField] private string currentStateLabel = "Idle";
        [SerializeField] private bool leftHookActive;
        [SerializeField] private bool rightHookActive;
        [SerializeField] private bool isBoosting;
        [SerializeField] private bool saluteActive;

        private static readonly int HashSpeed = Animator.StringToHash("Speed");
        private static readonly int HashVerticalSpeed = Animator.StringToHash("VerticalSpeed");
        private static readonly int HashIsGrounded = Animator.StringToHash("IsGrounded");
        private static readonly int HashIsRunning = Animator.StringToHash("IsRunning");
        private static readonly int HashIsSprinting = Animator.StringToHash("IsSprinting");
        private static readonly int HashIsFlying = Animator.StringToHash("IsFlying");
        private static readonly int HashIsFalling = Animator.StringToHash("IsFalling");
        private static readonly int HashLeftHook = Animator.StringToHash("LeftHookActive");
        private static readonly int HashRightHook = Animator.StringToHash("RightHookActive");
        private static readonly int HashIsBoosting = Animator.StringToHash("IsBoosting");
        private static readonly int HashSaluteActive = Animator.StringToHash("SaluteActive");
        private static readonly int HashAttack = Animator.StringToHash("Attack");
        private static readonly int HashAttackIndex = Animator.StringToHash("AttackIndex");
        private static readonly int HashReloadGas = Animator.StringToHash("ReloadGas");
        private static readonly int HashHit = Animator.StringToHash("Hit");

        private Vector3 lastPosition;
        private bool wasGrounded = true;
        private float peakFallSpeed;
        private int attackComboIndex;
        private float attackCooldownTimer;

        public string CurrentStateLabel => currentStateLabel;
        public bool SaluteActive => saluteActive;

        public void Configure(ODMProjectProfile sourceProfile, Animator targetAnimator, CharacterController targetCC)
        {
            profile = sourceProfile;
            animator = targetAnimator;
            characterController = targetCC;
            SyncFromProfile();
        }

        public void SyncFromProfile()
        {
            if (profile == null) return;
            enableAutomaticStateMachine = profile.enableAutomaticStateMachine;
            walkSpeedThreshold = profile.walkSpeedThreshold;
            runSpeedThreshold = profile.runSpeedThreshold;
            sprintSpeedMultiplier = profile.sprintSpeedMultiplier;
            fallVerticalThreshold = profile.fallVerticalThreshold;
            hardLandingHitSpeed = profile.hardLandingHitSpeed;
            attackHotkey = profile.attackHotkey;
            saluteHotkey = profile.saluteHotkey;
            reloadHotkey = profile.reloadHotkey;
        }

        private void Awake()
        {
            if (animator == null) animator = GetComponentInChildren<Animator>(true);
            if (characterController == null) characterController = GetComponent<CharacterController>();
            lastPosition = transform.position;
            SyncFromProfile();
        }

        private void Update()
        {
            if (animator == null) return;

            float dt = Time.deltaTime;
            if (dt <= 0.0001f) return;

            if (attackCooldownTimer > 0f)
                attackCooldownTimer -= dt;

            // Teclas de ação configuradas no ODM Tools
            if (enableAutomaticStateMachine)
            {
                if (attackHotkey != KeyCode.None && Input.GetKeyDown(attackHotkey))
                    TriggerAttackCombo();
                if (saluteHotkey != KeyCode.None && Input.GetKeyDown(saluteHotkey))
                    ToggleSalute();
                if (reloadHotkey != KeyCode.None && Input.GetKeyDown(reloadHotkey))
                    TriggerReloadGas();
            }

            Vector3 velocity = characterController != null
                ? characterController.velocity
                : (transform.position - lastPosition) / dt;
            lastPosition = transform.position;

            bool isGrounded = characterController == null || characterController.isGrounded;
            float horizSpeed = Mathf.Sqrt(velocity.x * velocity.x + velocity.z * velocity.z);
            float vertSpeed = velocity.y;

            if (!isGrounded && vertSpeed < -peakFallSpeed)
                peakFallSpeed = -vertSpeed;

            if (isGrounded && !wasGrounded)
            {
                if (peakFallSpeed >= hardLandingHitSpeed)
                    TriggerHit();
                peakFallSpeed = 0f;
            }
            wasGrounded = isGrounded;

            bool anyHook = leftHookActive || rightHookActive;
            bool isFlying = anyHook || isBoosting || (!isGrounded && vertSpeed >= fallVerticalThreshold);
            bool isFalling = !isGrounded && !anyHook && !isBoosting && vertSpeed < fallVerticalThreshold;
            bool isSprinting = isGrounded && horizSpeed > (runSpeedThreshold * sprintSpeedMultiplier);
            bool isRunning = isGrounded && !isSprinting && horizSpeed > runSpeedThreshold;

            if (anyHook || isBoosting || horizSpeed > 0.6f)
                saluteActive = false;

            if (enableAutomaticStateMachine)
            {
                animator.SetFloat(HashSpeed, horizSpeed);
                animator.SetFloat(HashVerticalSpeed, vertSpeed);
                animator.SetBool(HashIsGrounded, isGrounded);
                animator.SetBool(HashIsRunning, isRunning);
                animator.SetBool(HashIsSprinting, isSprinting);
                animator.SetBool(HashIsFlying, isFlying);
                animator.SetBool(HashIsFalling, isFalling);
                animator.SetBool(HashLeftHook, leftHookActive);
                animator.SetBool(HashRightHook, rightHookActive);
                animator.SetBool(HashIsBoosting, isBoosting);
                animator.SetBool(HashSaluteActive, saluteActive);

                if (saluteActive) currentStateLabel = "Salute";
                else if (isFlying) currentStateLabel = "ODM_Fly";
                else if (isFalling) currentStateLabel = "Fall";
                else if (isSprinting) currentStateLabel = "Sprint";
                else if (isRunning) currentStateLabel = "Run";
                else if (isGrounded && horizSpeed > walkSpeedThreshold) currentStateLabel = "Walk";
                else currentStateLabel = "Idle";
            }
        }

        public void SetHookStates(bool leftActive, bool rightActive, bool boosting)
        {
            leftHookActive = leftActive;
            rightHookActive = rightActive;
            isBoosting = boosting;
        }

        public void TriggerAttackCombo()
        {
            if (animator == null || attackCooldownTimer > 0f) return;
            saluteActive = false;
            attackComboIndex = (attackComboIndex % 3) + 1;
            animator.SetInteger(HashAttackIndex, attackComboIndex);
            animator.SetTrigger(HashAttack);
            attackCooldownTimer = attackComboCooldown;
            currentStateLabel = "Attack_" + attackComboIndex;
        }

        public void ToggleSalute()
        {
            if (animator == null) return;
            saluteActive = !saluteActive;
            animator.SetBool(HashSaluteActive, saluteActive);
            currentStateLabel = saluteActive ? "Salute" : "Idle";
        }

        public void TriggerReloadGas()
        {
            if (animator == null) return;
            saluteActive = false;
            animator.SetTrigger(HashReloadGas);
            currentStateLabel = "Reload_Gas";
        }

        public void TriggerHit()
        {
            if (animator == null) return;
            saluteActive = false;
            animator.SetTrigger(HashHit);
            currentStateLabel = "Hit";
        }
    }
}
