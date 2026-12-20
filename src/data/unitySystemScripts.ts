import type { ODMParams, UnityFileSpec } from '../types/odm';

export const UNITY_SYSTEM_SCRIPTS: UnityFileSpec[] = [
  {
    id: 'ODMGasSystem',
    fileName: 'ODMGasSystem.cs',
    path: 'Assets/ODMStarter/Scripts/Systems/ODMGasSystem.cs',
    category: 'Systems',
    status: 'new',
    summary:
      'Gerencia exclusivamente o gás pressurizado do equipamento ODM (impulso burst, jato contínuo e recarga automática com delay).',
    highlights: [
      'Recarga automática após delay configurável quando o gás não está em uso',
      'Eventos OnGasChanged e OnBoostStateChanged para HUD, áudio e VFX',
      'Zero código de lâminas ou combate acoplado',
    ],
    generate: () => `using System;
using UnityEngine;

namespace ODMStarter
{
    public class ODMGasSystem : MonoBehaviour
    {
        [Header("Gas")]
        [SerializeField] private float maxGas = 100f;
        [SerializeField] private float gasBurnRate = 24f;
        [SerializeField] private float gasRechargeRate = 16f;
        [SerializeField] private float gasRechargeDelay = 0.85f;

        public event Action<float, float> OnGasChanged;
        public event Action<bool> OnBoostStateChanged;

        private float currentGas;
        private float rechargeCooldown;
        private bool isBoosting;

        public float CurrentGas => currentGas;
        public float MaxGas => maxGas;
        public float GasNormalized => maxGas > 0.01f ? currentGas / maxGas : 0f;
        public bool IsBoosting => isBoosting;

        private void Awake()
        {
            currentGas = maxGas;
        }

        public void ApplyProfile(ODMGearProfile profile)
        {
            if (profile == null) return;
            maxGas = profile.maxGas;
            gasBurnRate = profile.gasBurnRate;
            gasRechargeRate = profile.gasRechargeRate;
            gasRechargeDelay = profile.gasRechargeDelay;
            currentGas = Mathf.Clamp(currentGas > 0f ? currentGas : maxGas, 0f, maxGas);
        }

        private void Update()
        {
            float dt = Time.deltaTime;

            if (isBoosting)
            {
                currentGas = Mathf.Max(0f, currentGas - gasBurnRate * dt);
                rechargeCooldown = gasRechargeDelay;
                OnGasChanged?.Invoke(currentGas, maxGas);
                if (currentGas <= 0.01f)
                    SetContinuousBoost(false);
            }
            else if (rechargeCooldown > 0f)
            {
                rechargeCooldown -= dt;
            }
            else if (currentGas < maxGas)
            {
                currentGas = Mathf.Min(maxGas, currentGas + gasRechargeRate * dt);
                OnGasChanged?.Invoke(currentGas, maxGas);
            }
        }

        public bool TryConsumeBurst(float cost)
        {
            if (currentGas < cost) return false;
            currentGas = Mathf.Max(0f, currentGas - cost);
            rechargeCooldown = gasRechargeDelay;
            OnGasChanged?.Invoke(currentGas, maxGas);
            return true;
        }

        public void SetContinuousBoost(bool active)
        {
            bool next = active && currentGas > 0.5f;
            if (isBoosting == next) return;
            isBoosting = next;
            OnBoostStateChanged?.Invoke(isBoosting);
        }

        public void RefillGas()
        {
            currentGas = maxGas;
            rechargeCooldown = 0f;
            OnGasChanged?.Invoke(currentGas, maxGas);
        }
    }
}
`,
  },

  {
    id: 'PlayerHealth',
    fileName: 'PlayerHealth.cs',
    path: 'Assets/ODMStarter/Scripts/Systems/PlayerHealth.cs',
    category: 'Systems',
    status: 'new',
    summary:
      'Sistema simples e isolado de vida (HP) do personagem, pronto para futuras expansões sem depender de inimigos ou combate.',
    highlights: [
      'Vida máxima configurável e vida atual exposta via propriedades e eventos',
      'Métodos TakeDamage(float), Heal(float) e ResetHealth()',
      'Atualiza automaticamente a barra de vida e o indicador numérico na UI',
    ],
    generate: () => `using System;
using UnityEngine;

namespace ODMStarter
{
    public class PlayerHealth : MonoBehaviour
    {
        [Header("Health Settings")]
        [SerializeField, Min(1f)] private float maxHealth = 100f;
        [SerializeField, Min(0f)] private float damageCooldown = 0.2f;

        public event Action<float, float> OnHealthChanged;
        public event Action<float> OnDamaged;
        public event Action OnDied;

        private float currentHealth;
        private float lastDamageTime = -99f;
        private bool isDead;

        public float CurrentHealth => currentHealth;
        public float MaxHealth => maxHealth;
        public float HealthNormalized => maxHealth > 0.01f ? currentHealth / maxHealth : 0f;
        public bool IsAlive => !isDead;
        public bool IsDead => isDead;

        private void Awake()
        {
            ResetHealth();
        }

        public void TakeDamage(float amount)
        {
            if (isDead || amount <= 0f) return;
            if (Time.time < lastDamageTime + damageCooldown) return;

            lastDamageTime = Time.time;
            currentHealth = Mathf.Max(0f, currentHealth - amount);
            OnDamaged?.Invoke(amount);
            OnHealthChanged?.Invoke(currentHealth, maxHealth);

            if (currentHealth <= 0f)
            {
                isDead = true;
                OnDied?.Invoke();
            }
        }

        public void Heal(float amount)
        {
            if (isDead || amount <= 0f) return;
            currentHealth = Mathf.Min(maxHealth, currentHealth + amount);
            OnHealthChanged?.Invoke(currentHealth, maxHealth);
        }

        public void SetMaxHealth(float newMaxHealth, bool resetCurrent = true)
        {
            maxHealth = Mathf.Max(1f, newMaxHealth);
            if (resetCurrent)
                ResetHealth();
            else
            {
                currentHealth = Mathf.Clamp(currentHealth, 0f, maxHealth);
                OnHealthChanged?.Invoke(currentHealth, maxHealth);
            }
        }

        public void ResetHealth()
        {
            currentHealth = maxHealth;
            isDead = false;
            lastDamageTime = -99f;
            OnHealthChanged?.Invoke(currentHealth, maxHealth);
        }
    }
}
`,
  },

  {
    id: 'AnimationController',
    fileName: 'AnimationController.cs',
    path: 'Assets/ODMStarter/Scripts/Systems/AnimationController.cs',
    category: 'Systems',
    status: 'new',
    summary:
      'Script AUSENTE no pacote original! Agora implementado com cache de hashes e proteção contra parâmetros inexistentes no Animator.',
    highlights: [
      'Resolve definitivamente o erro de referência faltante do PrefabBuilder original',
      'Atualiza Speed, VerticalSpeed, IsGrounded, WallSide, Hook ativo e TiltX/Z',
      'Verifica automaticamente se cada parâmetro existe antes de escrever',
    ],
    generate: () => `using System.Collections.Generic;
using UnityEngine;

namespace ODMStarter
{
    public class AnimationController : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private Animator animator;
        [SerializeField] private PlayerMovement movement;
        [SerializeField] private ODMController odmController;
        [SerializeField] private ODMGasSystem gasSystem;

        [Header("Smoothing")]
        [SerializeField] private float blendSmooth = 10f;

        private readonly HashSet<int> availableParams = new HashSet<int>();

        private static readonly int HashSpeed = Animator.StringToHash("Speed");
        private static readonly int HashVerticalSpeed = Animator.StringToHash("VerticalSpeed");
        private static readonly int HashIsGrounded = Animator.StringToHash("IsGrounded");
        private static readonly int HashIsRunning = Animator.StringToHash("IsRunning");
        private static readonly int HashIsCrouching = Animator.StringToHash("IsCrouching");
        private static readonly int HashIsWallRunning = Animator.StringToHash("IsWallRunning");
        private static readonly int HashWallSide = Animator.StringToHash("WallSide");
        private static readonly int HashLeftHook = Animator.StringToHash("LeftHookActive");
        private static readonly int HashRightHook = Animator.StringToHash("RightHookActive");
        private static readonly int HashIsBoosting = Animator.StringToHash("IsBoosting");
        private static readonly int HashTiltX = Animator.StringToHash("TiltX");
        private static readonly int HashTiltZ = Animator.StringToHash("TiltZ");
        private static readonly int HashJumpTrigger = Animator.StringToHash("Jump");

        private float smoothedSpeed;
        private float smoothedTiltX;
        private float smoothedTiltZ;

        private void Awake()
        {
            if (movement == null) movement = GetComponent<PlayerMovement>();
            if (odmController == null) odmController = GetComponent<ODMController>();
            if (gasSystem == null) gasSystem = GetComponent<ODMGasSystem>();
            if (animator == null) animator = GetComponentInChildren<Animator>();

            CacheAnimatorParameters();
        }

        private void OnEnable()
        {
            if (movement != null) movement.OnJumped += HandleJump;
        }

        private void OnDisable()
        {
            if (movement != null) movement.OnJumped -= HandleJump;
        }

        public void AssignAnimator(Animator newAnimator)
        {
            animator = newAnimator;
            if (animator != null)
            {
                // Ensure Animator never fights CharacterController for position/rotation.
                animator.applyRootMotion = false;
                animator.updateMode = AnimatorUpdateMode.Normal;
            }
            CacheAnimatorParameters();
        }

        private void CacheAnimatorParameters()
        {
            availableParams.Clear();
            if (animator == null) return;
            animator.applyRootMotion = false;
            animator.updateMode = AnimatorUpdateMode.Normal;
            foreach (AnimatorControllerParameter param in animator.parameters)
                availableParams.Add(param.nameHash);
        }

        private void Update()
        {
            if (animator == null || movement == null) return;

            float dt = Time.deltaTime;
            float k = 1f - Mathf.Exp(-blendSmooth * dt);

            smoothedSpeed = Mathf.Lerp(smoothedSpeed, movement.PlanarSpeed, k);
            Vector3 localVel = transform.InverseTransformDirection(movement.Velocity);
            smoothedTiltX = Mathf.Lerp(smoothedTiltX, Mathf.Clamp(localVel.x / 20f, -1f, 1f), k);
            smoothedTiltZ = Mathf.Lerp(smoothedTiltZ, Mathf.Clamp(localVel.z / 20f, -1f, 1f), k);

            SetFloat(HashSpeed, smoothedSpeed);
            SetFloat(HashVerticalSpeed, movement.VerticalSpeed);
            SetBool(HashIsGrounded, movement.IsGrounded);
            SetBool(HashIsRunning, movement.IsRunning);
            SetBool(HashIsCrouching, movement.IsCrouching);
            SetBool(HashIsWallRunning, movement.IsWallRunning);
            SetInt(HashWallSide, movement.WallSide);
            SetFloat(HashTiltX, smoothedTiltX);
            SetFloat(HashTiltZ, smoothedTiltZ);

            if (odmController != null)
            {
                SetBool(HashLeftHook, odmController.LeftAttached);
                SetBool(HashRightHook, odmController.RightAttached);
            }

            if (gasSystem != null)
                SetBool(HashIsBoosting, gasSystem.IsBoosting);
        }

        private void HandleJump() => SetTrigger(HashJumpTrigger);

        private void SetFloat(int hash, float value)
        {
            if (availableParams.Contains(hash)) animator.SetFloat(hash, value);
        }

        private void SetBool(int hash, bool value)
        {
            if (availableParams.Contains(hash)) animator.SetBool(hash, value);
        }

        private void SetInt(int hash, int value)
        {
            if (availableParams.Contains(hash)) animator.SetInteger(hash, value);
        }

        private void SetTrigger(int hash)
        {
            if (availableParams.Contains(hash)) animator.SetTrigger(hash);
        }
    }
}
`,
  },

  {
    id: 'ODMAudioFeedback',
    fileName: 'ODMAudioFeedback.cs',
    path: 'Assets/ODMStarter/Scripts/Systems/ODMAudioFeedback.cs',
    category: 'Systems',
    status: 'upgraded',
    summary:
      'Sistema completo de áudio ODM com passos, gancho seco sem apito metálico, gás em rajada e contínuo, air dash crescente, pulo, pouso e vento suave — com suporte a arrays de clipes personalizados (.wav/.mp3/.ogg).',
    highlights: [
      'Sem apitos metálicos estridentes: impacto do gancho na parede é seco, grave e natural',
      'Cadência automática de passos no solo (caminhando e correndo) + pouso escalado pela queda',
      'Gás contínuo (Shift), rajadas e air dash (até 4x com leve subida de pitch no combo)',
      'Aceita vários clipes por categoria para variação aleatória sem repetição chata',
    ],
    generate: () => `using UnityEngine;

namespace ODMStarter
{
    public class ODMAudioFeedback : MonoBehaviour
    {
        [Header("Referências")]
        [SerializeField] private ODMController odmController;
        [SerializeField] private PlayerMovement movement;
        [SerializeField] private ODMGasSystem gasSystem;

        [Header("Clipes Personalizados — Passos & Movimento (.wav/.mp3/.ogg)")]
        [Tooltip("Arraste 1 ou mais sons de passos. Se vazio, usa som procedural suave.")]
        [SerializeField] private AudioClip[] footstepClips;
        [SerializeField] private AudioClip jumpClip;
        [SerializeField] private AudioClip[] landingClips;

        [Header("Clipes Personalizados — Ganchos ODM")]
        [Tooltip("Som de impacto/fixação do gancho na parede.")]
        [SerializeField] private AudioClip[] hookAttachClips;
        [Tooltip("Som curto ao soltar/recolher o gancho.")]
        [SerializeField] private AudioClip[] hookReleaseClips;

        [Header("Clipes Personalizados — Gás, Air Dash & Vento")]
        [SerializeField] private AudioClip[] gasBurstClips;
        [Tooltip("Loop contínuo de gás enquanto segura Shift no ar.")]
        [SerializeField] private AudioClip gasLoopClip;
        [SerializeField] private AudioClip[] airDashClips;
        [Tooltip("Loop contínuo de vento conforme a velocidade.")]
        [SerializeField] private AudioClip windLoopClip;

        [Header("Volumes Individuais")]
        [Range(0f, 1f)] [SerializeField] private float masterVolume = 0.85f;
        [Range(0f, 1f)] [SerializeField] private float footstepVolume = 0.55f;
        [Range(0f, 1f)] [SerializeField] private float hookVolume = 0.65f;
        [Range(0f, 1f)] [SerializeField] private float gasVolume = 0.60f;
        [Range(0f, 1f)] [SerializeField] private float movementVolume = 0.58f;
        [Range(0f, 1f)] [SerializeField] private float windVolume = 0.22f;

        [Header("Cadência de Passos & Anti-fadiga")]
        [SerializeField] private float walkStepInterval = 0.45f;
        [SerializeField] private float sprintStepInterval = 0.31f;
        [SerializeField] private float minStepSpeed = 1.4f;
        [SerializeField] private float minAttachInterval = 0.045f;
        [Range(0f, 0.2f)] [SerializeField] private float pitchJitter = 0.08f;

        private AudioSource hookSource;
        private AudioSource footstepSource;
        private AudioSource gasSource;
        private AudioSource movementSource;
        private AudioSource windLoopSource;
        private AudioSource gasLoopSource;

        private AudioClip procFootstep;
        private AudioClip procAttach;
        private AudioClip procRelease;
        private AudioClip procGasBurst;
        private AudioClip procGasLoop;
        private AudioClip procAirDash;
        private AudioClip procJump;
        private AudioClip procLanding;
        private AudioClip procWindLoop;

        private float stepTimer = 0.14f;
        private float lastAttachTime = -10f;
        private bool stepToggle;
        private int dashComboCount;
        private float dashComboResetTimer;

        private void Awake()
        {
            if (odmController == null) odmController = GetComponent<ODMController>();
            if (movement == null) movement = GetComponent<PlayerMovement>();
            if (gasSystem == null) gasSystem = GetComponent<ODMGasSystem>();

            EnsureSources();
            BuildProceduralFallbacks();
            ApplyLoops();
        }

        private void EnsureSources()
        {
            if (hookSource == null) hookSource = CreateChannel(false, 0f);
            if (footstepSource == null) footstepSource = CreateChannel(false, 0f);
            if (gasSource == null) gasSource = CreateChannel(false, 0f);
            if (movementSource == null) movementSource = CreateChannel(false, 0f);
            if (windLoopSource == null) windLoopSource = CreateChannel(true, 0f);
            if (gasLoopSource == null) gasLoopSource = CreateChannel(true, 0f);
        }

        private AudioSource CreateChannel(bool loop, float spatial)
        {
            AudioSource src = gameObject.AddComponent<AudioSource>();
            src.playOnAwake = false;
            src.loop = loop;
            src.spatialBlend = spatial;
            return src;
        }

        private void BuildProceduralFallbacks()
        {
            if (procFootstep == null) procFootstep = CreateFootstepClip();
            if (procAttach == null) procAttach = CreateWallAttachClip();
            if (procRelease == null) procRelease = CreateHookReleaseClip();
            if (procGasBurst == null) procGasBurst = CreateGasBurstClip();
            if (procGasLoop == null) procGasLoop = CreatePinkNoiseLoop("ODM_Proc_GasLoop", 1.8f, 0.36f, 0.28f);
            if (procAirDash == null) procAirDash = CreateAirDashClip();
            if (procJump == null) procJump = CreateJumpClip();
            if (procLanding == null) procLanding = CreateLandingClip();
            if (procWindLoop == null) procWindLoop = CreateBrownNoiseLoop("ODM_Proc_WindLoop", 2.4f, 0.42f);
        }

        private void ApplyLoops()
        {
            if (windLoopSource != null)
            {
                windLoopSource.clip = windLoopClip != null ? windLoopClip : procWindLoop;
                windLoopSource.volume = 0f;
                if (!windLoopSource.isPlaying && Application.isPlaying) windLoopSource.Play();
            }
            if (gasLoopSource != null)
            {
                gasLoopSource.clip = gasLoopClip != null ? gasLoopClip : procGasLoop;
                gasLoopSource.volume = 0f;
                if (!gasLoopSource.isPlaying && Application.isPlaying) gasLoopSource.Play();
            }
        }

        private void OnEnable()
        {
            if (odmController != null)
            {
                odmController.OnHookAttached += HandleHookAttach;
                odmController.OnHookReleased += HandleHookRelease;
                odmController.OnGasBurst += HandleGasBurst;
            }
            if (movement != null)
            {
                movement.OnLanded += HandleLanded;
                movement.OnJumped += HandleJumped;
                movement.OnAirDashed += HandleAirDashed;
            }
        }

        private void OnDisable()
        {
            if (odmController != null)
            {
                odmController.OnHookAttached -= HandleHookAttach;
                odmController.OnHookReleased -= HandleHookRelease;
                odmController.OnGasBurst -= HandleGasBurst;
            }
            if (movement != null)
            {
                movement.OnLanded -= HandleLanded;
                movement.OnJumped -= HandleJumped;
                movement.OnAirDashed -= HandleAirDashed;
            }
        }

        private void Update()
        {
            if (movement == null) return;
            float dt = Time.deltaTime;
            float speed = movement.Velocity.magnitude;
            float planarSpeed = movement.PlanarSpeed;
            bool boosting = gasSystem != null && gasSystem.IsBoosting;

            // Reset do combo de pitch do air dash quando parado no chão
            if (movement.IsGrounded)
            {
                dashComboCount = 0;
                dashComboResetTimer = 0f;
            }
            else if (dashComboResetTimer > 0f)
            {
                dashComboResetTimer -= dt;
                if (dashComboResetTimer <= 0f) dashComboCount = 0;
            }

            // 1. Cadência automática de passos no solo
            if (movement.IsGrounded && planarSpeed >= minStepSpeed && !boosting)
            {
                bool sprinting = movement.IsRunning || planarSpeed > 7.2f;
                stepTimer -= dt;
                if (stepTimer <= 0f)
                {
                    PlayFootstep(sprinting);
                    stepTimer = sprinting ? sprintStepInterval : walkStepInterval;
                }
            }
            else
            {
                stepTimer = 0.1f;
            }

            // 2. Vento contínuo suave (brown noise grave, sem fadiga)
            if (windLoopSource != null)
            {
                float speedRatio = Mathf.Clamp01((speed - 5f) / 42f);
                float targetWind = Mathf.Clamp01(speedRatio + (boosting ? 0.22f : 0f)) * windVolume * masterVolume;
                windLoopSource.volume = Mathf.Lerp(windLoopSource.volume, targetWind, 1f - Mathf.Exp(-6f * dt));
                windLoopSource.pitch = Mathf.Lerp(0.72f, 1.24f, speedRatio);
            }

            // 3. Gás contínuo pressurizado enquanto segura Shift
            if (gasLoopSource != null)
            {
                float targetGas = boosting ? (0.34f * gasVolume * masterVolume) : 0f;
                gasLoopSource.volume = Mathf.Lerp(gasLoopSource.volume, targetGas, 1f - Mathf.Exp(-(boosting ? 14f : 9f) * dt));
                gasLoopSource.pitch = Mathf.Lerp(0.92f, 1.18f, Mathf.Clamp01(speed / 38f));
            }
        }

        private void HandleHookAttach(HookSide side, Vector3 point, Vector3 normal)
        {
            if (Time.unscaledTime - lastAttachTime < minAttachInterval) return;
            lastAttachTime = Time.unscaledTime;
            PlayHookAttach(side);
        }

        private void HandleHookRelease(HookSide side) => PlayHookRelease(side);
        private void HandleGasBurst(Vector3 dir) => PlayGasBurst();
        private void HandleLanded(float impactSpeed) => PlayLanding(impactSpeed);
        private void HandleJumped() => PlayJump();

        private void HandleAirDashed()
        {
            dashComboCount = Mathf.Clamp(dashComboCount + 1, 1, 4);
            dashComboResetTimer = 1.6f;
            PlayAirDash(dashComboCount);
        }

        public void PlayFootstep(bool sprinting)
        {
            EnsureSources();
            BuildProceduralFallbacks();
            stepToggle = !stepToggle;
            AudioClip clip = PickClip(footstepClips, procFootstep);
            float vol = (sprinting ? 1f : 0.72f) * footstepVolume * masterVolume;
            footstepSource.pitch = (stepToggle ? 1.03f : 0.96f) * RandomPitch();
            footstepSource.panStereo = stepToggle ? -0.08f : 0.08f;
            footstepSource.PlayOneShot(clip, vol);
        }

        public void PlayHookAttach(HookSide side)
        {
            EnsureSources();
            BuildProceduralFallbacks();
            AudioClip clip = PickClip(hookAttachClips, procAttach);
            hookSource.pitch = RandomPitch();
            hookSource.panStereo = side == HookSide.Left ? -0.28f : 0.28f;
            hookSource.PlayOneShot(clip, hookVolume * masterVolume);
        }

        public void PlayHookRelease(HookSide side)
        {
            EnsureSources();
            BuildProceduralFallbacks();
            AudioClip clip = PickClip(hookReleaseClips, procRelease);
            hookSource.pitch = RandomPitch();
            hookSource.panStereo = side == HookSide.Left ? -0.22f : 0.22f;
            hookSource.PlayOneShot(clip, hookVolume * 0.48f * masterVolume);
        }

        public void PlayGasBurst()
        {
            EnsureSources();
            BuildProceduralFallbacks();
            AudioClip clip = PickClip(gasBurstClips, procGasBurst);
            gasSource.pitch = RandomPitch();
            gasSource.panStereo = 0f;
            gasSource.PlayOneShot(clip, gasVolume * masterVolume);
        }

        public void PlayAirDash(int comboIndex)
        {
            EnsureSources();
            BuildProceduralFallbacks();
            AudioClip clip = PickClip(airDashClips, procAirDash);
            float stepPitch = 1f + Mathf.Clamp(comboIndex - 1, 0, 3) * 0.055f;
            gasSource.pitch = stepPitch * RandomPitch();
            gasSource.panStereo = 0f;
            gasSource.PlayOneShot(clip, gasVolume * 0.95f * masterVolume);
        }

        public void PlayJump()
        {
            EnsureSources();
            BuildProceduralFallbacks();
            AudioClip clip = jumpClip != null ? jumpClip : procJump;
            movementSource.pitch = RandomPitch();
            movementSource.PlayOneShot(clip, movementVolume * 0.72f * masterVolume);
        }

        public void PlayLanding(float impactSpeed)
        {
            if (impactSpeed < 2.8f) return;
            EnsureSources();
            BuildProceduralFallbacks();
            float scale = Mathf.Clamp01(impactSpeed / 22f);
            AudioClip clip = PickClip(landingClips, procLanding);
            movementSource.pitch = RandomPitch();
            movementSource.PlayOneShot(clip, Mathf.Lerp(0.28f, 1f, scale) * movementVolume * masterVolume);
        }

        private float RandomPitch()
        {
            return 1f + UnityEngine.Random.Range(-pitchJitter, pitchJitter);
        }

        private static AudioClip PickClip(AudioClip[] array, AudioClip fallback)
        {
            if (array != null && array.Length > 0)
            {
                int tries = 0;
                while (tries < array.Length)
                {
                    AudioClip c = array[UnityEngine.Random.Range(0, array.Length)];
                    if (c != null) return c;
                    tries++;
                }
            }
            return fallback;
        }

        // ====== Síntese Procedural Suave (Zero apitos metálicos estridentes) ======

        private static AudioClip CreateFootstepClip()
        {
            int sr = 22050;
            int len = Mathf.RoundToInt(sr * 0.13f);
            float[] data = new float[len];
            float lp = 0f;
            for (int i = 0; i < len; i++)
            {
                float t = i / (float)sr;
                float thud = Mathf.Sin(t * Mathf.PI * 2f * Mathf.Lerp(112f, 44f, t / 0.08f)) * Mathf.Exp(-t * 48f) * 0.55f;
                float raw = UnityEngine.Random.value * 2f - 1f;
                lp = Mathf.Lerp(lp, raw, 0.22f);
                float grit = lp * Mathf.Exp(-t * 28f) * 0.42f;
                data[i] = Mathf.Clamp((thud + grit) * 0.72f, -1f, 1f);
            }
            AudioClip clip = AudioClip.Create("ODM_Proc_Footstep", len, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip CreateWallAttachClip()
        {
            // Impacto seco e grave de garra na pedra/madeira — SEM seno agudo de 840/1680 Hz!
            int sr = 22050;
            int len = Mathf.RoundToInt(sr * 0.11f);
            float[] data = new float[len];
            float lp = 0f;
            for (int i = 0; i < len; i++)
            {
                float t = i / (float)sr;
                float freq = Mathf.Lerp(132f, 46f, Mathf.Clamp01(t / 0.065f));
                float impact = Mathf.Sin(t * Mathf.PI * 2f * freq) * Mathf.Exp(-t * 46f) * 0.72f;
                float raw = UnityEngine.Random.value * 2f - 1f;
                lp = Mathf.Lerp(lp, raw, Mathf.Lerp(0.32f, 0.08f, t / 0.11f));
                float crunch = lp * Mathf.Exp(-t * 36f) * 0.55f;
                data[i] = Mathf.Clamp((impact + crunch) * 0.78f, -1f, 1f);
            }
            AudioClip clip = AudioClip.Create("ODM_Proc_WallAttach", len, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip CreateHookReleaseClip()
        {
            int sr = 22050;
            int len = Mathf.RoundToInt(sr * 0.06f);
            float[] data = new float[len];
            float lp = 0f;
            for (int i = 0; i < len; i++)
            {
                float t = i / (float)sr;
                float raw = UnityEngine.Random.value * 2f - 1f;
                lp = Mathf.Lerp(lp, raw, 0.18f);
                data[i] = lp * Mathf.Exp(-t * 58f) * 0.45f;
            }
            AudioClip clip = AudioClip.Create("ODM_Proc_HookRelease", len, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip CreateGasBurstClip()
        {
            int sr = 22050;
            int len = Mathf.RoundToInt(sr * 0.28f);
            float[] data = new float[len];
            float b0 = 0f; float lp = 0f;
            for (int i = 0; i < len; i++)
            {
                float t = i / (float)sr;
                float env = Mathf.Min(1f, t / 0.016f) * Mathf.Exp(-t * 10.5f);
                float white = UnityEngine.Random.value * 2f - 1f;
                b0 = Mathf.Lerp(b0, white, 0.26f);
                lp = Mathf.Lerp(lp, b0, 0.42f);
                float pop = Mathf.Sin(t * Mathf.PI * 2f * Mathf.Lerp(96f, 42f, t / 0.09f)) * Mathf.Exp(-t * 32f) * 0.28f;
                data[i] = Mathf.Clamp((lp * 0.95f + pop) * env * 0.85f, -1f, 1f);
            }
            AudioClip clip = AudioClip.Create("ODM_Proc_GasBurst", len, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip CreateAirDashClip()
        {
            int sr = 22050;
            int len = Mathf.RoundToInt(sr * 0.20f);
            float[] data = new float[len];
            float b0 = 0f;
            for (int i = 0; i < len; i++)
            {
                float t = i / (float)sr;
                float env = Mathf.Min(1f, t / 0.012f) * Mathf.Exp(-t * 14f);
                b0 = Mathf.Lerp(b0, UnityEngine.Random.value * 2f - 1f, 0.30f);
                float punch = Mathf.Sin(t * Mathf.PI * 2f * Mathf.Lerp(118f, 48f, t / 0.08f)) * Mathf.Exp(-t * 36f) * 0.35f;
                data[i] = Mathf.Clamp((b0 * 0.78f + punch) * env * 0.82f, -1f, 1f);
            }
            AudioClip clip = AudioClip.Create("ODM_Proc_AirDash", len, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip CreateJumpClip()
        {
            int sr = 22050;
            int len = Mathf.RoundToInt(sr * 0.11f);
            float[] data = new float[len];
            float lp = 0f;
            for (int i = 0; i < len; i++)
            {
                float t = i / (float)sr;
                float push = Mathf.Sin(t * Mathf.PI * 2f * Mathf.Lerp(95f, 52f, t / 0.07f)) * Mathf.Exp(-t * 42f) * 0.32f;
                lp = Mathf.Lerp(lp, UnityEngine.Random.value * 2f - 1f, 0.14f);
                data[i] = Mathf.Clamp((push + lp * Mathf.Exp(-t * 24f) * 0.36f) * 0.72f, -1f, 1f);
            }
            AudioClip clip = AudioClip.Create("ODM_Proc_Jump", len, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip CreateLandingClip()
        {
            int sr = 22050;
            int len = Mathf.RoundToInt(sr * 0.15f);
            float[] data = new float[len];
            float lp = 0f;
            for (int i = 0; i < len; i++)
            {
                float t = i / (float)sr;
                float thud = Mathf.Sin(t * Mathf.PI * 2f * Mathf.Lerp(102f, 34f, t / 0.10f)) * Mathf.Exp(-t * 28f) * 0.72f;
                lp = Mathf.Lerp(lp, UnityEngine.Random.value * 2f - 1f, 0.16f);
                data[i] = Mathf.Clamp((thud + lp * Mathf.Exp(-t * 22f) * 0.45f) * 0.8f, -1f, 1f);
            }
            AudioClip clip = AudioClip.Create("ODM_Proc_Landing", len, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip CreatePinkNoiseLoop(string clipName, float duration, float smoothFactor, float amp)
        {
            int sr = 22050;
            int len = Mathf.Max(256, Mathf.RoundToInt(sr * duration));
            float[] data = new float[len];
            float b0 = 0f; float b1 = 0f; float b2 = 0f;
            for (int i = 0; i < len; i++)
            {
                float w = UnityEngine.Random.value * 2f - 1f;
                b0 = 0.997f * b0 + w * 0.029f;
                b1 = 0.985f * b1 + w * 0.032f;
                b2 = 0.950f * b2 + w * 0.048f;
                float pink = (b0 + b1 + b2 + w * 0.08f) * amp;
                data[i] = i == 0 ? pink : Mathf.Lerp(data[i - 1], pink, smoothFactor);
            }
            ApplySeamlessLoopFade(data, Mathf.Min(1024, len / 10));
            AudioClip clip = AudioClip.Create(clipName, len, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip CreateBrownNoiseLoop(string clipName, float duration, float amp)
        {
            int sr = 22050;
            int len = Mathf.Max(256, Mathf.RoundToInt(sr * duration));
            float[] data = new float[len];
            float last = 0f;
            for (int i = 0; i < len; i++)
            {
                last = (last + 0.022f * (UnityEngine.Random.value * 2f - 1f)) / 1.022f;
                data[i] = Mathf.Clamp(last * 2.4f * amp, -1f, 1f);
            }
            ApplySeamlessLoopFade(data, Mathf.Min(1536, len / 8));
            AudioClip clip = AudioClip.Create(clipName, len, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static void ApplySeamlessLoopFade(float[] data, int fadeLen)
        {
            for (int i = 0; i < fadeLen; i++)
            {
                float t = i / (float)fadeLen;
                data[i] = Mathf.Lerp(data[data.Length - fadeLen + i], data[i], t);
            }
        }
    }
}
`,
  },

  {
    id: 'ODMVFXController',
    fileName: 'ODMVFXController.cs',
    path: 'Assets/ODMStarter/Scripts/Systems/ODMVFXController.cs',
    category: 'Systems',
    status: 'upgraded',
    summary:
      'Controlador de efeitos visuais: jatos de gás nos quadris, faíscas de impacto na ancoragem e linhas estilizadas de vento/velocidade estilo anime ao redor do personagem.',
    highlights: [
      'Gera automaticamente ParticleSystem leve com linhas brancas/azuladas afiladas (zero assets externos)',
      'Emissão em casca cilíndrica oca ao redor do corpo — nunca bloqueia o centro da câmera',
      'Opacidade, taxa de emissão e comprimento escalam suavemente conforme a velocidade real',
      'Todos os parâmetros configuráveis no Inspector (intensidade, velocidade mínima, cores e raio)',
    ],
    generate: () => `using UnityEngine;

namespace ODMStarter
{
    public class ODMVFXController : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private ODMController odmController;
        [SerializeField] private PlayerMovement playerMovement;
        [SerializeField] private ODMGasSystem gasSystem;

        [Header("Optional Gas & Anchor VFX")]
        [SerializeField] private ParticleSystem leftGasExhaust;
        [SerializeField] private ParticleSystem rightGasExhaust;
        [SerializeField] private GameObject anchorSparkPrefab;

        [Header("Wind & Speed Lines (Estilo Anime)")]
        [SerializeField] private bool enableWindLines = true;
        [Tooltip("ParticleSystem opcional; se vazio, é criado automaticamente em runtime.")]
        [SerializeField] private ParticleSystem windLinesSystem;
        [Tooltip("Velocidade mínima (m/s) para começar a exibir as linhas de vento.")]
        [Min(1f)] [SerializeField] private float windMinSpeed = 9f;
        [Tooltip("Velocidade (m/s) em que o efeito atinge intensidade máxima.")]
        [Min(5f)] [SerializeField] private float windMaxSpeed = 42f;
        [Range(0f, 2f)] [SerializeField] private float windIntensity = 0.78f;
        [SerializeField] private float windEmissionRate = 62f;
        [SerializeField] private float windLineLength = 3.2f;
        [SerializeField] private float windRadius = 2.6f;
        [SerializeField] private float windLifetime = 0.24f;
        [SerializeField] private Color windColorPrimary = new Color(0.95f, 0.98f, 1f, 0.65f);
        [SerializeField] private Color windColorAccent = new Color(0.62f, 0.86f, 1f, 0.45f);

        private ParticleSystem.EmissionModule windEmission;
        private ParticleSystem.MainModule windMain;
        private ParticleSystemRenderer windRenderer;
        private Material windMaterial;
        private Texture2D windTexture;
        private float currentWindAlpha;

        private void Awake()
        {
            if (odmController == null) odmController = GetComponent<ODMController>();
            if (playerMovement == null) playerMovement = GetComponent<PlayerMovement>();
            if (gasSystem == null) gasSystem = GetComponent<ODMGasSystem>();

            if (enableWindLines && windLinesSystem == null)
                BuildProceduralWindLines();

            if (windLinesSystem != null)
            {
                windEmission = windLinesSystem.emission;
                windMain = windLinesSystem.main;
                windRenderer = windLinesSystem.GetComponent<ParticleSystemRenderer>();
            }
        }

        private void OnEnable()
        {
            if (odmController != null)
            {
                odmController.OnHookAttached += HandleHookAttached;
                odmController.OnGasBurst += HandleGasBurst;
            }
            if (gasSystem != null)
                gasSystem.OnBoostStateChanged += HandleBoostChanged;
        }

        private void OnDisable()
        {
            if (odmController != null)
            {
                odmController.OnHookAttached -= HandleHookAttached;
                odmController.OnGasBurst -= HandleGasBurst;
            }
            if (gasSystem != null)
                gasSystem.OnBoostStateChanged -= HandleBoostChanged;
        }

        private void OnDestroy()
        {
            if (windMaterial != null) Destroy(windMaterial);
            if (windTexture != null) Destroy(windTexture);
        }

        private void LateUpdate()
        {
            if (!enableWindLines || windLinesSystem == null) return;

            Vector3 velocity = playerMovement != null ? playerMovement.Velocity : Vector3.zero;
            float speed = velocity.magnitude;
            float dt = Time.deltaTime;
            if (dt <= 0.00001f) return;

            float range = Mathf.Max(1f, windMaxSpeed - windMinSpeed);
            float targetRatio = Mathf.Clamp01((speed - windMinSpeed) / range);
            bool boosting = gasSystem != null && gasSystem.IsBoosting;
            if (boosting) targetRatio = Mathf.Clamp01(targetRatio + 0.25f);

            // Smooth fade-in and fade-out so wind lines feel clean and effortless.
            currentWindAlpha = Mathf.Lerp(currentWindAlpha, targetRatio, 1f - Mathf.Exp(-7.5f * dt));

            if (currentWindAlpha < 0.02f)
            {
                windEmission.rateOverTime = 0f;
                return;
            }

            Vector3 flowDir = speed > 0.5f ? (velocity / speed) : transform.forward;
            // Place emission ring slightly ahead of the player so streaks rush smoothly past the body.
            windLinesSystem.transform.position = transform.position + Vector3.up * 1.25f + flowDir * 6.5f;
            windLinesSystem.transform.rotation = Quaternion.LookRotation(-flowDir, Vector3.up);

            float scaledIntensity = currentWindAlpha * windIntensity;
            windEmission.rateOverTime = windEmissionRate * scaledIntensity;
            windMain.startSpeed = Mathf.Lerp(18f, 44f, currentWindAlpha);
            windMain.startLifetime = Mathf.Max(0.1f, windLifetime * Mathf.Lerp(1.15f, 0.8f, currentWindAlpha));

            Color c1 = windColorPrimary;
            c1.a = windColorPrimary.a * Mathf.Clamp01(scaledIntensity);
            Color c2 = windColorAccent;
            c2.a = windColorAccent.a * Mathf.Clamp01(scaledIntensity);
            windMain.startColor = new ParticleSystem.MinMaxGradient(c1, c2);

            if (windRenderer != null)
                windRenderer.lengthScale = windLineLength * Mathf.Lerp(0.75f, 1.55f, currentWindAlpha);
        }

        public void ApplyProfile(ODMGearProfile profile)
        {
            if (profile == null) return;
            windMinSpeed = profile.windMinSpeed;
            windIntensity = profile.windIntensity;
        }

        private void BuildProceduralWindLines()
        {
            GameObject go = new GameObject("ODM_WindSpeedLines");
            go.transform.SetParent(transform, false);
            go.transform.localPosition = new Vector3(0f, 1.25f, 6f);

            windLinesSystem = go.AddComponent<ParticleSystem>();
            windLinesSystem.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);

            var main = windLinesSystem.main;
            main.loop = true;
            main.playOnAwake = true;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.maxParticles = 96;
            main.startLifetime = windLifetime;
            main.startSpeed = 28f;
            main.startSize = new ParticleSystem.MinMaxCurve(0.045f, 0.085f);
            main.startColor = new ParticleSystem.MinMaxGradient(windColorPrimary, windColorAccent);

            var emission = windLinesSystem.emission;
            emission.enabled = true;
            emission.rateOverTime = 0f;

            // Hollow cylinder ring around the character so streaks NEVER block center vision.
            var shape = windLinesSystem.shape;
            shape.enabled = true;
            shape.shapeType = ParticleSystemShapeType.Circle;
            shape.radius = Mathf.Max(1.4f, windRadius);
            shape.radiusThickness = 0.25f;

            var colorOverLife = windLinesSystem.colorOverLifetime;
            colorOverLife.enabled = true;
            Gradient grad = new Gradient();
            grad.SetKeys(
                new[]
                {
                    new GradientColorKey(Color.white, 0f),
                    new GradientColorKey(Color.white, 1f),
                },
                new[]
                {
                    new GradientAlphaKey(0f, 0f),
                    new GradientAlphaKey(1f, 0.22f),
                    new GradientAlphaKey(0.85f, 0.72f),
                    new GradientAlphaKey(0f, 1f),
                });
            colorOverLife.color = grad;

            windTexture = GenerateStreakTexture(16, 128);
            Shader shader = Shader.Find("Universal Render Pipeline/Particles/Unlit");
            if (shader == null) shader = Shader.Find("Sprites/Default");
            if (shader == null) shader = Shader.Find("Particles/Standard Unlit");

            windMaterial = new Material(shader) { name = "ODM_WindStreak_Mat" };
            if (windMaterial.HasProperty("_BaseMap")) windMaterial.SetTexture("_BaseMap", windTexture);
            if (windMaterial.HasProperty("_MainTex")) windMaterial.SetTexture("_MainTex", windTexture);
            if (windMaterial.HasProperty("_BaseColor")) windMaterial.SetColor("_BaseColor", Color.white);
            if (windMaterial.HasProperty("_Color")) windMaterial.SetColor("_Color", Color.white);
            if (windMaterial.HasProperty("_Surface")) windMaterial.SetFloat("_Surface", 1f);
            windMaterial.renderQueue = 3000;

            var rend = go.GetComponent<ParticleSystemRenderer>();
            rend.renderMode = ParticleSystemRenderMode.Stretch;
            rend.velocityScale = 0.08f;
            rend.lengthScale = windLineLength;
            rend.sharedMaterial = windMaterial;
            rend.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            rend.receiveShadows = false;

            windLinesSystem.Play();
        }

        private static Texture2D GenerateStreakTexture(int width, int height)
        {
            Texture2D tex = new Texture2D(width, height, TextureFormat.RGBA32, false)
            {
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Bilinear,
                name = "ODM_WindStreak_Tex"
            };
            Color[] pixels = new Color[width * height];
            for (int y = 0; y < height; y++)
            {
                float v = y / (float)(height - 1);
                float endFade = Mathf.Sin(v * Mathf.PI);
                endFade *= endFade;
                for (int x = 0; x < width; x++)
                {
                    float u = (x / (float)(width - 1)) * 2f - 1f;
                    float core = Mathf.Clamp01(1f - Mathf.Abs(u));
                    core = core * core;
                    float a = core * endFade;
                    pixels[y * width + x] = new Color(1f, 1f, 1f, a);
                }
            }
            tex.SetPixels(pixels);
            tex.Apply(false, true);
            return tex;
        }

        private void HandleBoostChanged(bool boosting)
        {
            SetEmission(leftGasExhaust, boosting);
            SetEmission(rightGasExhaust, boosting);
        }

        private void HandleGasBurst(Vector3 direction)
        {
            if (leftGasExhaust != null) leftGasExhaust.Emit(18);
            if (rightGasExhaust != null) rightGasExhaust.Emit(18);
            if (enableWindLines && windLinesSystem != null)
                windLinesSystem.Emit(Mathf.RoundToInt(14 * Mathf.Clamp(windIntensity, 0.2f, 2f)));
        }

        private void HandleHookAttached(HookSide side, Vector3 point, Vector3 normal)
        {
            if (anchorSparkPrefab == null) return;
            GameObject spark = Instantiate(anchorSparkPrefab, point, Quaternion.LookRotation(normal));
            Destroy(spark, 1.25f);
        }

        private static void SetEmission(ParticleSystem ps, bool active)
        {
            if (ps == null) return;
            var emission = ps.emission;
            emission.enabled = active;
            if (active && !ps.isPlaying) ps.Play();
        }
    }
}
`,
  },

  {
    id: 'ODMDebugVisualizer',
    fileName: 'ODMDebugVisualizer.cs',
    path: 'Assets/ODMStarter/Scripts/Systems/ODMDebugVisualizer.cs',
    category: 'Systems',
    status: 'new',
    summary:
      'Gizmos avançados na Scene View mostrando alcance do gancho, vetores de velocidade, normal de wall-run e esferas de ancoragem.',
    highlights: [
      'Acelera o ajuste fino de física diretamente no Editor da Unity',
      'Zero custo em builds finais (compilado com #if UNITY_EDITOR)',
    ],
    generate: () => `#if UNITY_EDITOR
using UnityEngine;

namespace ODMStarter
{
    public class ODMDebugVisualizer : MonoBehaviour
    {
        [SerializeField] private ODMController odmController;
        [SerializeField] private bool showRangeSphere = true;
        [SerializeField] private bool showVelocityVector = true;
        [SerializeField] private bool showHookVectors = true;

        private void Reset()
        {
            odmController = GetComponent<ODMController>();
        }

        private void OnDrawGizmosSelected()
        {
            if (odmController == null) odmController = GetComponent<ODMController>();
            if (odmController == null || odmController.Profile == null) return;

            Vector3 origin = transform.position + Vector3.up * 1.2f;

            if (showRangeSphere)
            {
                Gizmos.color = new Color(0.96f, 0.62f, 0.04f, 0.14f);
                Gizmos.DrawWireSphere(origin, odmController.Profile.maxRange);
            }

            if (Application.isPlaying && showVelocityVector && odmController.Movement != null)
            {
                Vector3 vel = odmController.Movement.Velocity;
                Gizmos.color = Color.cyan;
                Gizmos.DrawLine(origin, origin + vel * 0.2f);
                Gizmos.DrawSphere(origin + vel * 0.2f, 0.12f);
            }

            if (Application.isPlaying && showHookVectors)
            {
                DrawHookGizmo(odmController.GetHook(HookSide.Left), origin, new Color(0.96f, 0.62f, 0.04f));
                DrawHookGizmo(odmController.GetHook(HookSide.Right), origin, new Color(0.22f, 0.74f, 0.97f));
            }
        }

        private static void DrawHookGizmo(ODMHook hook, Vector3 origin, Color color)
        {
            if (hook == null || !hook.attached) return;
            Vector3 anchor = hook.GetCurrentPoint();
            Gizmos.color = color;
            Gizmos.DrawLine(origin, anchor);
            Gizmos.DrawWireSphere(anchor, 0.35f);
        }
    }
}
#endif
`,
  },

  {
    id: 'CrosshairController',
    fileName: 'CrosshairController.cs',
    path: 'Assets/ODMStarter/Scripts/UI/CrosshairController.cs',
    category: 'UI',
    status: 'upgraded',
    originalKey: 'CrosshairController',
    summary:
      'Mira tática dinâmica com indicadores independentes dos ganchos esquerdo/direito, distância em metros e expansão por velocidade.',
    highlights: [
      'Evolui de quadrado branco 8x8 para retículo tático reativo',
      'Muda cor conforme alcance (Fora / Alvo OK / Engatado)',
      'Mostra distância exata da superfície sob a mira',
    ],
    generate: () => `using UnityEngine;
using UnityEngine.UI;

namespace ODMStarter
{
    public class CrosshairController : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private ODMController odmController;
        [SerializeField] private Image centerDot;
        [SerializeField] private Image leftHookArc;
        [SerializeField] private Image rightHookArc;
        [SerializeField] private Text distanceText;

        [Header("Colors")]
        [SerializeField] private Color idleColor = new Color(1f, 1f, 1f, 0.55f);
        [SerializeField] private Color validTargetColor = new Color(0.06f, 0.73f, 0.51f, 0.95f);
        [SerializeField] private Color leftActiveColor = new Color(0.96f, 0.62f, 0.04f, 1f);
        [SerializeField] private Color rightActiveColor = new Color(0.22f, 0.74f, 0.97f, 1f);

        private RectTransform rootRect;
        private float popScale;

        private void Awake()
        {
            rootRect = GetComponent<RectTransform>();
            if (centerDot == null) centerDot = GetComponent<Image>();
        }

        private void OnEnable()
        {
            if (odmController != null)
                odmController.OnHookAttached += HandleAttached;
        }

        private void OnDisable()
        {
            if (odmController != null)
                odmController.OnHookAttached -= HandleAttached;
        }

        public void Setup(ODMController controller, Image center, Image leftArc, Image rightArc, Text distLabel)
        {
            odmController = controller;
            centerDot = center;
            leftHookArc = leftArc;
            rightHookArc = rightArc;
            distanceText = distLabel;
        }

        private void HandleAttached(HookSide side, Vector3 point, Vector3 normal)
        {
            popScale = 1.38f;
        }

        private void Update()
        {
            if (odmController == null) return;

            float dt = Time.deltaTime;
            TargetPreview preview = odmController.CurrentPreview;

            if (centerDot != null)
                centerDot.color = preview.isValid ? validTargetColor : idleColor;

            if (leftHookArc != null)
                leftHookArc.color = odmController.LeftAttached ? leftActiveColor : idleColor;

            if (rightHookArc != null)
                rightHookArc.color = odmController.RightAttached ? rightActiveColor : idleColor;

            if (distanceText != null)
                distanceText.text = preview.isValid ? $"{preview.distance:0.0} m" : "--";

            float speedExpand = 1f + Mathf.Clamp01(odmController.CurrentSpeed / 50f) * 0.25f;
            popScale = Mathf.Lerp(popScale, 1f, 1f - Mathf.Exp(-14f * dt));
            if (rootRect != null)
                rootRect.localScale = Vector3.one * Mathf.Max(speedExpand, popScale);
        }
    }
}
`,
  },

  {
    id: 'ODMHUDController',
    fileName: 'ODMHUDController.cs',
    path: 'Assets/ODMStarter/Scripts/UI/ODMHUDController.cs',
    category: 'UI',
    status: 'new',
    summary:
      'HUD básico e funcional exibindo barra de vida, HP numérico, velocidade (km/h), estado de movimentação e barra de gás do ODM.',
    highlights: [
      'Apenas leitura limpa e direta — sem menus de sobrevivência, armas ou inventário',
      'Atualização automática da barra de vida e do indicador numérico via PlayerHealth',
    ],
    generate: () => `using UnityEngine;
using UnityEngine.UI;

namespace ODMStarter
{
    public class ODMHUDController : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private ODMController odmController;
        [SerializeField] private PlayerHealth playerHealth;

        [Header("ODM Indicators")]
        [SerializeField] private Text speedText;
        [SerializeField] private Text stateText;
        [SerializeField] private Image gasFillImage;

        [Header("Health Indicators")]
        [SerializeField] private Image healthFillImage;
        [SerializeField] private Text healthText;

        [Header("Colors")]
        [SerializeField] private Color gasNormalColor = new Color(0.22f, 0.74f, 0.97f, 1f);
        [SerializeField] private Color gasLowColor = new Color(0.94f, 0.27f, 0.27f, 1f);
        [SerializeField] private Color healthHighColor = new Color(0.16f, 0.80f, 0.44f, 1f);
        [SerializeField] private Color healthLowColor = new Color(0.94f, 0.27f, 0.27f, 1f);

        private float displayedGas = 1f;
        private float displayedHealth = 1f;

        public void Setup(
            ODMController controller,
            PlayerHealth health,
            Text speed,
            Text state,
            Image gasFill,
            Image hpFill,
            Text hpText)
        {
            odmController = controller;
            playerHealth = health;
            speedText = speed;
            stateText = state;
            gasFillImage = gasFill;
            healthFillImage = hpFill;
            healthText = hpText;

            if (playerHealth != null)
            {
                playerHealth.OnHealthChanged -= HandleHealthChanged;
                playerHealth.OnHealthChanged += HandleHealthChanged;
                HandleHealthChanged(playerHealth.CurrentHealth, playerHealth.MaxHealth);
            }
        }

        private void OnEnable()
        {
            if (playerHealth != null)
                playerHealth.OnHealthChanged += HandleHealthChanged;
        }

        private void OnDisable()
        {
            if (playerHealth != null)
                playerHealth.OnHealthChanged -= HandleHealthChanged;
        }

        private void Start()
        {
            if (playerHealth == null && odmController != null)
                playerHealth = odmController.GetComponent<PlayerHealth>();
            if (playerHealth != null)
                HandleHealthChanged(playerHealth.CurrentHealth, playerHealth.MaxHealth);
        }

        private void HandleHealthChanged(float current, float max)
        {
            if (healthText != null)
                healthText.text = $"HP {Mathf.CeilToInt(current)}/{Mathf.CeilToInt(max)}";

            float norm = max > 0.01f ? Mathf.Clamp01(current / max) : 0f;
            if (healthFillImage != null)
            {
                healthFillImage.fillAmount = norm;
                healthFillImage.color = Color.Lerp(healthLowColor, healthHighColor, norm);
            }
        }

        private void Update()
        {
            float dt = Time.deltaTime;

            if (odmController != null)
            {
                float speedKmh = odmController.CurrentSpeed * 3.6f;

                if (speedText != null)
                    speedText.text = $"{speedKmh:0} km/h";

                if (stateText != null && odmController.Movement != null)
                {
                    if (odmController.GasSystem != null && odmController.GasSystem.IsBoosting)
                        stateText.text = "Boost";
                    else if (odmController.AnyAttached)
                        stateText.text = "Pêndulo";
                    else if (odmController.Movement.IsWallRunning)
                        stateText.text = "Parede";
                    else if (!odmController.Movement.IsGrounded)
                        stateText.text = "Ar";
                    else
                        stateText.text = "Solo";
                }

                if (odmController.GasSystem != null)
                {
                    displayedGas = Mathf.Lerp(displayedGas, odmController.GasSystem.GasNormalized, 1f - Mathf.Exp(-12f * dt));
                    if (gasFillImage != null)
                    {
                        gasFillImage.fillAmount = displayedGas;
                        gasFillImage.color = displayedGas < 0.2f ? gasLowColor : gasNormalColor;
                    }
                }
            }

            if (playerHealth != null)
            {
                displayedHealth = Mathf.Lerp(displayedHealth, playerHealth.HealthNormalized, 1f - Mathf.Exp(-12f * dt));
                if (healthFillImage != null)
                {
                    healthFillImage.fillAmount = displayedHealth;
                    healthFillImage.color = Color.Lerp(healthLowColor, healthHighColor, displayedHealth);
                }
            }
        }
    }
}
`,
  },

  {
    id: 'ODMStarterPrefabBuilder',
    fileName: 'ODMStarterPrefabBuilder.cs',
    path: 'Assets/ODMStarter/Editor/ODMStarterPrefabBuilder.cs',
    category: 'Editor',
    status: 'upgraded',
    originalKey: 'ODMStarterPrefabBuilder',
    summary:
      'Wizard completo de 1 clique no Unity Editor que cria pastas, 3 perfis ScriptableObject, prefab de cabo, garra, cápsula 3D provisória, HUD completo e liga todas as referências.',
    highlights: [
      'Gera automaticamente 3 perfis prontos: Balanced, Scout e Precision',
      'Cria cápsula 3D simples em Visual_ReplaceWithYourCharacter pronta para troca futura',
      'Constrói mira tática com arcos Q/E, texto de distância e barra de gás',
    ],
    generate: (p: ODMParams) => `#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;
using UnityEngine.UI;

namespace ODMStarter.Editor
{
    public static class ODMStarterPrefabBuilder
    {
        private const string Root = "Assets/ODMStarter";
        private const string Prefabs = Root + "/Prefabs";
        private const string Materials = Root + "/Materials";
        private const string Profiles = Root + "/Profiles";

        [MenuItem("Tools/ODM/1. Create Configured Player Prefab", priority = 10)]
        public static void CreatePrefab() => CreatePrefabInternal(true);

        public static void CreatePrefabInternal(bool showDialog)
        {
            EnsureFolders();

            // 1. Create ScriptableObject presets.
            ODMGearProfile balanced = CreateOrLoadProfile("ODM_Profile_Balanced", p =>
            {
                p.maxRange = ${p.maxRange}f;
                p.pullAcceleration = ${p.pullAcceleration}f;
                p.reelSpeed = ${p.reelSpeed}f;
                p.maxHookSpeed = ${p.maxHookSpeed}f;
                p.tangentialBoost = ${p.tangentialBoost}f;
                p.boostImpulse = ${p.boostImpulse}f;
                p.baseFov = ${p.baseFov}f;
                p.maxFovBoost = ${p.maxFovBoost}f;
                p.cableSegments = ${Math.round(p.cableSegments)};
                p.whipAmplitude = ${p.whipAmplitude}f;
            });

            CreateOrLoadProfile("ODM_Profile_Scout", p =>
            {
                p.maxRange = 118f;
                p.pullAcceleration = 72f;
                p.reelSpeed = 38f;
                p.maxHookSpeed = 62f;
                p.tangentialBoost = 26f;
                p.boostImpulse = 21f;
                p.baseFov = 72f;
                p.maxFovBoost = 30f;
            });

            CreateOrLoadProfile("ODM_Profile_Precision", p =>
            {
                p.maxRange = 80f;
                p.pullAcceleration = 44f;
                p.reelSpeed = 22f;
                p.maxHookSpeed = 35f;
                p.radialDamping = 3.4f;
                p.tangentialBoost = 13f;
                p.boostImpulse = 11f;
                p.baseFov = 65f;
                p.maxFovBoost = 16f;
            });

            // 2. Reusable cable prefab & anchor clamp prefab.
            string cablePath = Prefabs + "/ODM_Cable.prefab";
            GameObject cableGO = new GameObject("ODM_Cable");
            LineRenderer lr = cableGO.AddComponent<LineRenderer>();
            lr.useWorldSpace = true;
            lr.positionCount = ${Math.round(p.cableSegments)};
            lr.startWidth = ${p.cableWidth}f;
            lr.endWidth = ${(p.cableWidth * 0.65).toFixed(3)}f;
            lr.material = GetOrCreateMaterial("ODM_Cable", new Color(0.16f, 0.19f, 0.24f), 0.7f, 0.35f);
            lr.enabled = false;
            PrefabUtility.SaveAsPrefabAsset(cableGO, cablePath);
            Object.DestroyImmediate(cableGO);

            string clampPath = Prefabs + "/ODM_AnchorClamp.prefab";
            GameObject clampGO = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            clampGO.name = "ODM_AnchorClamp";
            clampGO.transform.localScale = new Vector3(0.12f, 0.22f, 0.12f);
            clampGO.GetComponent<Renderer>().sharedMaterial = GetOrCreateMaterial("ODM_Metal", new Color(0.85f, 0.6f, 0.1f), 0.9f, 0.25f);
            Object.DestroyImmediate(clampGO.GetComponent<Collider>());
            PrefabUtility.SaveAsPrefabAsset(clampGO, clampPath);
            Object.DestroyImmediate(clampGO);

            // 3. Player root with modular components.
            GameObject player = new GameObject("ODM_Player");
            CharacterController cc = player.AddComponent<CharacterController>();
            cc.height = 2f;
            cc.radius = 0.36f;
            cc.center = new Vector3(0f, 1f, 0f);
            cc.slopeLimit = 45f;
            cc.stepOffset = 0.35f;

            ODMInputReader input = player.AddComponent<ODMInputReader>();
            PlayerMovement movement = player.AddComponent<PlayerMovement>();
            ODMGasSystem gas = player.AddComponent<ODMGasSystem>();
            ODMController odm = player.AddComponent<ODMController>();
            PlayerHealth health = player.AddComponent<PlayerHealth>();
            player.AddComponent<AnimationController>();
            player.AddComponent<ODMAudioFeedback>();
            ODMVFXController vfx = player.AddComponent<ODMVFXController>();
            SetRef(vfx, "odmController", odm);
            SetRef(vfx, "playerMovement", movement);
            SetRef(vfx, "gasSystem", gas);
            player.AddComponent<ODMDebugVisualizer>();
            player.AddComponent<CharacterModelSwitcher>();

            BuildArticulatedPlaceholder(player.transform);

            Transform leftOrigin = CreateChild(player.transform, "LeftHookOrigin", new Vector3(-0.36f, 1.15f, 0.16f));
            Transform rightOrigin = CreateChild(player.transform, "RightHookOrigin", new Vector3(0.36f, 1.15f, 0.16f));
            Transform eyeAnchor = CreateChild(player.transform, "FirstPersonAnchor", new Vector3(0f, 1.66f, 0.1f));

            // 4. Camera setup (comfortable 3P distance + URP post-processing preserved/enabled).
            GameObject camGO = new GameObject("PlayerCamera");
            camGO.tag = "MainCamera";
            camGO.transform.SetParent(player.transform, false);
            camGO.transform.localPosition = new Vector3(0.55f, 2.2f, -${p.thirdPersonDistance}f);
            Camera cam = camGO.AddComponent<Camera>();
            cam.nearClipPlane = 0.08f;
            cam.farClipPlane = 1200f;
            cam.fieldOfView = ${p.baseFov}f;
            camGO.AddComponent<AudioListener>();
            PlayerCamera camCtrl = camGO.AddComponent<PlayerCamera>();
            EnableCameraPostProcessing(cam);

            SetRef(camCtrl, "target", player.transform);
            SetRef(camCtrl, "firstPersonAnchor", eyeAnchor);
            SetRef(camCtrl, "inputReader", input);
            SetRef(camCtrl, "playerMovement", movement);
            SetRef(camCtrl, "odmController", odm);
            SetRef(movement, "cameraTransform", camGO.transform);
            SetRef(movement, "inputReader", input);

            // Wire ODMController references.
            SerializedObject odmSO = new SerializedObject(odm);
            odmSO.FindProperty("profile").objectReferenceValue = balanced;
            odmSO.FindProperty("inputReader").objectReferenceValue = input;
            odmSO.FindProperty("playerMovement").objectReferenceValue = movement;
            odmSO.FindProperty("playerCamera").objectReferenceValue = camCtrl;
            odmSO.FindProperty("gasSystem").objectReferenceValue = gas;

            LineRenderer cablePrefab = AssetDatabase.LoadAssetAtPath<LineRenderer>(cablePath);
            GameObject clampPrefab = AssetDatabase.LoadAssetAtPath<GameObject>(clampPath);
            ConfigureHook(odmSO.FindProperty("leftHook"), leftOrigin, cablePrefab, clampPrefab, HookSide.Left);
            ConfigureHook(odmSO.FindProperty("rightHook"), rightOrigin, cablePrefab, clampPrefab, HookSide.Right);
            odmSO.ApplyModifiedPropertiesWithoutUndo();

            // 5. Build clean basic HUD Canvas (Crosshair + Health Bar/HP + Speed + Gas Bar).
            BuildHUD(player.transform, odm, health);

            string playerPath = Prefabs + "/ODM_Player.prefab";
            PrefabUtility.SaveAsPrefabAsset(player, playerPath);
            Object.DestroyImmediate(player);

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            if (showDialog)
            {
                EditorUtility.DisplayDialog("ODM Starter Ready", $"Prefab completo criado em:\\n{playerPath}\\n\\nUse Tools > ODM > 2. Create Vertical Test Arena para testar imediatamente!", "OK");
                Selection.activeObject = AssetDatabase.LoadAssetAtPath<GameObject>(playerPath);
            }
        }

        private static void BuildArticulatedPlaceholder(Transform root)
        {
            // Isolated visual child: swap this object with your own 3D model later without touching movement/ODM.
            Transform visual = CreateChild(root, "Visual_ReplaceWithYourCharacter", Vector3.zero);
            Material capsuleMat = GetOrCreateMaterial("ODM_PlaceholderCapsule", new Color(0.9f, 0.92f, 0.94f), 0.08f, 0.52f);

            AddPart(visual, PrimitiveType.Capsule, "Capsule", new Vector3(0f, 1f, 0f), new Vector3(0.72f, 1f, 0.72f), capsuleMat);
        }

        private static void BuildHUD(Transform playerRoot, ODMController odm, PlayerHealth health)
        {
            GameObject canvasGO = new GameObject("HUD_Canvas", typeof(RectTransform), typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster));
            canvasGO.transform.SetParent(playerRoot, false);
            Canvas canvas = canvasGO.GetComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            CanvasScaler scaler = canvasGO.GetComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920, 1080);

            GameObject crosshairGO = new GameObject("Crosshair", typeof(RectTransform));
            crosshairGO.transform.SetParent(canvasGO.transform, false);
            RectTransform crRect = crosshairGO.GetComponent<RectTransform>();
            crRect.anchorMin = crRect.anchorMax = new Vector2(0.5f, 0.5f);
            crRect.sizeDelta = new Vector2(60f, 60f);

            Image center = CreateUIImage(crosshairGO.transform, "CenterDot", Vector2.zero, new Vector2(6f, 6f), Color.white);
            Image leftArc = CreateUIImage(crosshairGO.transform, "LeftIndicator", new Vector2(-20f, 0f), new Vector2(6f, 16f), Color.white);
            Image rightArc = CreateUIImage(crosshairGO.transform, "RightIndicator", new Vector2(20f, 0f), new Vector2(6f, 16f), Color.white);
            Text distText = CreateUIText(crosshairGO.transform, "Distance", new Vector2(0f, -26f), new Vector2(120f, 24f), "--", 15, TextAnchor.MiddleCenter);

            CrosshairController cr = crosshairGO.AddComponent<CrosshairController>();
            cr.Setup(odm, center, leftArc, rightArc, distText);

            GameObject telemetryGO = new GameObject("TelemetryHUD", typeof(RectTransform));
            telemetryGO.transform.SetParent(canvasGO.transform, false);
            RectTransform tr = telemetryGO.GetComponent<RectTransform>();
            tr.anchorMin = tr.anchorMax = new Vector2(0f, 1f);
            tr.pivot = new Vector2(0f, 1f);
            tr.anchoredPosition = new Vector2(36f, -36f);
            tr.sizeDelta = new Vector2(260f, 160f);

            Text speed = CreateUIText(telemetryGO.transform, "SpeedText", new Vector2(0f, -18f), new Vector2(220f, 44f), "0 km/h", 34, TextAnchor.MiddleLeft);
            Text state = CreateUIText(telemetryGO.transform, "StateText", new Vector2(0f, -52f), new Vector2(160f, 24f), "Solo", 16, TextAnchor.MiddleLeft);

            Image gasBg = CreateUIImage(telemetryGO.transform, "GasBG", new Vector2(100f, -76f), new Vector2(200f, 8f), new Color(0.1f, 0.14f, 0.2f, 0.85f));
            Image gasFill = CreateUIImage(gasBg.transform, "GasFill", Vector2.zero, new Vector2(200f, 8f), new Color(0.22f, 0.74f, 0.97f));
            gasFill.type = Image.Type.Filled;
            gasFill.fillMethod = Image.FillMethod.Horizontal;

            Text hpText = CreateUIText(telemetryGO.transform, "HealthText", new Vector2(0f, -104f), new Vector2(200f, 22f), "HP 100/100", 16, TextAnchor.MiddleLeft);
            Image hpBg = CreateUIImage(telemetryGO.transform, "HealthBG", new Vector2(100f, -128f), new Vector2(200f, 12f), new Color(0.1f, 0.14f, 0.2f, 0.88f));
            Image hpFill = CreateUIImage(hpBg.transform, "HealthFill", Vector2.zero, new Vector2(200f, 12f), new Color(0.16f, 0.80f, 0.44f));
            hpFill.type = Image.Type.Filled;
            hpFill.fillMethod = Image.FillMethod.Horizontal;

            ODMHUDController hud = telemetryGO.AddComponent<ODMHUDController>();
            hud.Setup(odm, health, speed, state, gasFill, hpFill, hpText);
        }

        private static GameObject AddPart(Transform parent, PrimitiveType type, string name, Vector3 pos, Vector3 scale, Material mat)
        {
            GameObject go = GameObject.CreatePrimitive(type);
            go.name = name;
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            go.transform.localScale = scale;
            go.GetComponent<Renderer>().sharedMaterial = mat;
            Collider col = go.GetComponent<Collider>();
            if (col != null) Object.DestroyImmediate(col);
            return go;
        }

        private static Image CreateUIImage(Transform parent, string name, Vector2 pos, Vector2 size, Color color)
        {
            GameObject go = new GameObject(name, typeof(RectTransform), typeof(Image));
            go.transform.SetParent(parent, false);
            RectTransform rt = go.GetComponent<RectTransform>();
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            Image img = go.GetComponent<Image>();
            img.color = color;
            return img;
        }

        private static Text CreateUIText(Transform parent, string name, Vector2 pos, Vector2 size, string content, int fontSize, TextAnchor align)
        {
            GameObject go = new GameObject(name, typeof(RectTransform), typeof(Text));
            go.transform.SetParent(parent, false);
            RectTransform rt = go.GetComponent<RectTransform>();
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            Text text = go.GetComponent<Text>();
            text.text = content;
            text.fontSize = fontSize;
            text.alignment = align;
            text.color = Color.white;
            text.font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            return text;
        }

        private static void ConfigureHook(SerializedProperty hook, Transform origin, LineRenderer linePrefab, GameObject clampPrefab, HookSide side)
        {
            hook.FindPropertyRelative("side").enumValueIndex = (int)side;
            hook.FindPropertyRelative("launchPoint").objectReferenceValue = origin;
            hook.FindPropertyRelative("linePrefab").objectReferenceValue = linePrefab;
            hook.FindPropertyRelative("anchorClampPrefab").objectReferenceValue = clampPrefab;
        }

        private static Transform CreateChild(Transform parent, string name, Vector3 pos)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            return go.transform;
        }

        public static void EnableCameraPostProcessing(Camera cam)
        {
            if (cam == null) return;
            System.Type urpCamDataType = System.Type.GetType(
                "UnityEngine.Rendering.Universal.UniversalAdditionalCameraData, Unity.RenderPipelines.Universal.Runtime");
            if (urpCamDataType == null) return;

            Component camData = cam.GetComponent(urpCamDataType);
            if (camData == null) camData = cam.gameObject.AddComponent(urpCamDataType);

            var renderPP = urpCamDataType.GetProperty("renderPostProcessing", System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Instance);
            if (renderPP != null && renderPP.CanWrite)
                renderPP.SetValue(camData, true);
        }

        public static void EnsureScenePostProcessing(Camera mainCam)
        {
            EnableCameraPostProcessing(mainCam);

            System.Type volumeType = System.Type.GetType("UnityEngine.Rendering.Volume, Unity.RenderPipelines.Core.Runtime");
            System.Type profileType = System.Type.GetType("UnityEngine.Rendering.VolumeProfile, Unity.RenderPipelines.Core.Runtime");
            if (volumeType == null || profileType == null) return;

            // Preserve any existing Global Volume already configured in the scene.
            Object existingVolume = Object.FindFirstObjectByType(volumeType);
            if (existingVolume != null)
            {
                Component existingComp = existingVolume as Component;
                if (existingComp != null)
                {
                    SerializedObject existingSO = new SerializedObject(existingComp);
                    SerializedProperty profProp = existingSO.FindProperty("sharedProfile");
                    if (profProp != null && profProp.objectReferenceValue != null)
                        return;
                }
            }

            string profileDir = Root + "/Profiles";
            if (!AssetDatabase.IsValidFolder(profileDir))
                AssetDatabase.CreateFolder(Root, "Profiles");

            string profilePath = profileDir + "/ODM_GlobalPostProcessProfile.asset";
            Object profileAsset = AssetDatabase.LoadAssetAtPath(profilePath, profileType);
            if (profileAsset == null)
            {
                profileAsset = ScriptableObject.CreateInstance(profileType);
                AssetDatabase.CreateAsset(profileAsset, profilePath);
                AssetDatabase.SaveAssets();
            }

            GameObject volGO = existingVolume != null ? ((Component)existingVolume).gameObject : new GameObject("Global Volume (Post-Processing)");
            Component vol = volGO.GetComponent(volumeType);
            if (vol == null) vol = volGO.AddComponent(volumeType);

            var isGlobalProp = volumeType.GetProperty("isGlobal", System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Instance);
            if (isGlobalProp != null && isGlobalProp.CanWrite) isGlobalProp.SetValue(vol, true);

            var weightProp = volumeType.GetProperty("weight", System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Instance);
            if (weightProp != null && weightProp.CanWrite) weightProp.SetValue(vol, 1f);

            var sharedProfProp = volumeType.GetProperty("sharedProfile", System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Instance);
            if (sharedProfProp != null && sharedProfProp.CanWrite) sharedProfProp.SetValue(vol, profileAsset);

            EditorUtility.SetDirty(vol);
        }

        private static void SetRef(Object target, string prop, Object val)
        {
            SerializedObject so = new SerializedObject(target);
            SerializedProperty sp = so.FindProperty(prop);
            if (sp != null) sp.objectReferenceValue = val;
            so.ApplyModifiedPropertiesWithoutUndo();
        }

        private static ODMGearProfile CreateOrLoadProfile(string name, System.Action<ODMGearProfile> configure)
        {
            string path = $"{Profiles}/{name}.asset";
            ODMGearProfile existing = AssetDatabase.LoadAssetAtPath<ODMGearProfile>(path);
            if (existing != null) return existing;
            ODMGearProfile created = ScriptableObject.CreateInstance<ODMGearProfile>();
            configure?.Invoke(created);
            AssetDatabase.CreateAsset(created, path);
            return created;
        }

        private static Material GetOrCreateMaterial(string name, Color color, float metallic, float smoothness)
        {
            string path = $"{Materials}/{name}.mat";
            Material existing = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (existing != null) return existing;
            Shader shader = Shader.Find("Universal Render Pipeline/Lit");
            if (shader == null) shader = Shader.Find("Standard");
            Material mat = new Material(shader) { color = color };
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", metallic);
            if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", smoothness);
            AssetDatabase.CreateAsset(mat, path);
            return mat;
        }

        private static void EnsureFolders()
        {
            if (!AssetDatabase.IsValidFolder(Root)) AssetDatabase.CreateFolder("Assets", "ODMStarter");
            if (!AssetDatabase.IsValidFolder(Prefabs)) AssetDatabase.CreateFolder(Root, "Prefabs");
            if (!AssetDatabase.IsValidFolder(Materials)) AssetDatabase.CreateFolder(Root, "Materials");
            if (!AssetDatabase.IsValidFolder(Profiles)) AssetDatabase.CreateFolder(Root, "Profiles");
        }
    }
}
#endif
`,
  },

  {
    id: 'ODMTestArenaBuilder',
    fileName: 'ODMTestArenaBuilder.cs',
    path: 'Assets/ODMStarter/Editor/ODMTestArenaBuilder.cs',
    category: 'Editor',
    status: 'new',
    summary:
      'Gerador bônus de arena vertical (torres, arcos, corredor de wall-run e pilares de ancoragem) para testar imediatamente na Unity.',
    highlights: [
      'Constrói um pátio arquitetônico completo em 1 clique',
      'Inclui corredor paralelo ideal para testar Wall-Run + ganchos duplos',
    ],
    generate: () => `#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;

namespace ODMStarter.Editor
{
    public static class ODMTestArenaBuilder
    {
        [MenuItem("Tools/ODM/2. Create Vertical Test Arena", priority = 20)]
        public static void CreateArena()
        {
            GameObject root = new GameObject("ODM_TestArena");

            Material stone = CreateMat(new Color(0.76f, 0.72f, 0.65f));
            Material accent = CreateMat(new Color(0.86f, 0.56f, 0.14f));
            Material floor = CreateMat(new Color(0.28f, 0.31f, 0.36f));

            // Courtyard floor.
            SpawnBlock(root.transform, "Floor", new Vector3(0f, -0.5f, 0f), new Vector3(160f, 1f, 160f), floor);

            // Surrounding towers for pendulum swings.
            Vector3[] towers = {
                new Vector3(-28f, 22f, 28f), new Vector3(28f, 26f, 28f),
                new Vector3(-34f, 30f, -12f), new Vector3(34f, 24f, -16f),
                new Vector3(0f, 36f, 52f), new Vector3(-18f, 18f, -40f),
                new Vector3(20f, 32f, -42f)
            };

            for (int i = 0; i < towers.Length; i++)
            {
                float h = towers[i].y * 2f;
                SpawnBlock(root.transform, $"Tower_{i + 1}", towers[i], new Vector3(9f, h, 9f), stone);
                SpawnBlock(root.transform, $"TowerCap_{i + 1}", towers[i] + Vector3.up * (towers[i].y + 0.6f), new Vector3(10.2f, 1.2f, 10.2f), accent);
            }

            // Elevated arch bridges.
            SpawnBlock(root.transform, "ArchBeam_Front", new Vector3(0f, 28f, 28f), new Vector3(52f, 3f, 4f), stone);
            SpawnBlock(root.transform, "ArchBeam_Back", new Vector3(0f, 22f, -14f), new Vector3(64f, 2.8f, 4f), stone);

            // Parallel wall-run corridor.
            SpawnBlock(root.transform, "WallRun_Left", new Vector3(-10f, 10f, 6f), new Vector3(1.5f, 20f, 36f), stone);
            SpawnBlock(root.transform, "WallRun_Right", new Vector3(10f, 10f, 6f), new Vector3(1.5f, 20f, 36f), stone);

            Selection.activeGameObject = root;
            EditorUtility.DisplayDialog("Arena Criada", "Arena vertical criada na cena atual! Arraste ODM_Player.prefab e pressione Play.", "OK");
        }

        private static void SpawnBlock(Transform parent, string name, Vector3 pos, Vector3 scale, Material mat)
        {
            GameObject cube = GameObject.CreatePrimitive(PrimitiveType.Cube);
            cube.name = name;
            cube.transform.SetParent(parent, false);
            cube.transform.position = pos;
            cube.transform.localScale = scale;
            cube.GetComponent<Renderer>().sharedMaterial = mat;
        }

        private static Material CreateMat(Color color)
        {
            Shader s = Shader.Find("Universal Render Pipeline/Lit");
            if (s == null) s = Shader.Find("Standard");
            return new Material(s) { color = color };
        }
    }
}
#endif
`,
  },

  {
    id: 'README_PREFAB',
    fileName: 'README_PREFAB.txt',
    path: 'Assets/ODMStarter/README_PREFAB.txt',
    category: 'Docs',
    status: 'upgraded',
    originalKey: 'README_PREFAB',
    summary:
      'Documentação profissional completa em Português & Inglês com passo a passo para Unity 6.0, controles e tabela de perfis.',
    highlights: [
      'Guia de instalação em 5 passos rápidos',
      'Lista completa dos 14 scripts C# e novos atalhos de ação',
    ],
    generate: (p: ODMParams) => `UNITY 6.0 - ODM GEAR STARTER PRO (UPGRADED EDITION)
Target: Unity 6.0 (6000.0.82f1) | URP & Built-in Ready

=========================================================
INSTALAÇÃO RÁPIDA (PT-BR)
=========================================================
1. Extraia o arquivo ZIP.
2. Copie a pasta "Assets/ODMStarter" para dentro da pasta Assets do seu projeto Unity.
3. Aguarde a compilação (sem erros — AnimationController agora está incluído!).
4. No menu superior: Tools > ODM > 1. Create Configured Player Prefab.
5. (Opcional) Clique em Tools > ODM > 2. Create Vertical Test Arena.
6. Arraste Assets/ODMStarter/Prefabs/ODM_Player.prefab para a cena e pressione Play!

CONTROLES
- W / A / S / D : Mover & controlar o balanço lateral no pêndulo
- Space         : Pular (com Coyote Time, Jump Buffer e Wall-Kick)
- Left Shift    : Correr no solo / Gás Boost no ar
- Left Ctrl / C : Agachar (com checagem automática de teto)
- Q / E         : Gancho Esquerdo / Direito
- R             : Gancho Duplo simultâneo com fan-out inteligente
- Mouse Scroll  : Zoom suave entre 3ª Pessoa e 1ª Pessoa
- V             : Alternar rapidamente entre 1ª e 3ª Pessoa
- Esc           : Abrir / fechar menu de pausa e configurações do terreno

PERFIL ATUAL EMBUTIDO (ODM_Profile_Balanced)
- maxRange          = ${p.maxRange} m
- pullAcceleration  = ${p.pullAcceleration} m/s²
- reelSpeed         = ${p.reelSpeed} m/s
- maxHookSpeed      = ${p.maxHookSpeed} m/s
- tangentialBoost   = ${p.tangentialBoost}
- boostImpulse      = ${p.boostImpulse} m/s
- baseFov           = ${p.baseFov}° (+${p.maxFovBoost}° dinâmico)
- cableSegments     = ${Math.round(p.cableSegments)} vértices
- wallRunSpeed      = ${p.wallRunSpeed} m/s

INPUT HANDLING
Open Edit > Project Settings > Player > Other Settings > Active Input Handling
and select "Both" or "Input Manager (Old)".

BASE ENXUTA (4 SISTEMAS):
1. Core ODM:  ODMGearProfile, ODMInputReader, ODMHook, ODMController, PlayerMovement, PlayerCamera, ODMMenuBridge
2. Systems:   ODMGasSystem, PlayerHealth, AnimationController, ODMAudioFeedback, ODMVFXController, ODMDebugVisualizer, CharacterModelSwitcher
3. UI Básica: CrosshairController, ODMHUDController (HP + Barra + Mira + Velocidade + Gás), StartMenuController
4. Terreno:   ProceduralTerrain (NoiseGenerator, ProceduralTextureFactory, InfiniteTerrainManager, PauseMenuController)
`,
  },
  {
    id: 'ODMMasterSetupBuilder',
    fileName: 'ODMMasterSetupBuilder.cs',
    path: 'Assets/ODMStarter/Editor/ODMMasterSetupBuilder.cs',
    category: 'Editor',
    status: 'new',
    summary:
      'Botão mestre de 1 clique em Tools > ODM > 0. Configurar TUDO (1 Clique): gera o ODM_Player com Vida (HP) e HUD básico, garante luz direcional, configura o Terreno Infinito Procedural e os Menus Inicial/ESC.',
    highlights: [
      'Executa os 4 sistemas essenciais na ordem correta com apenas 1 clique',
      'Instancia o ODM_Player na cena e já gera o preview do terreno infinito',
      'Sem combate, armas, inventário ou survival',
    ],
    generate: () => `#if UNITY_EDITOR
using ODMStarter.ProceduralTerrain;
using ODMStarter.ProceduralTerrain.Editor;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace ODMStarter.Editor
{
    public static class ODMMasterSetupBuilder
    {
        private const string PlayerPrefabPath = "Assets/ODMStarter/Prefabs/ODM_Player.prefab";

        [MenuItem("Tools/ODM/0. Configurar TUDO (1 Clique)", priority = 0)]
        public static void SetupEverything()
        {
            // 1. Build Profiles, Cable/Clamp, basic HUD (HP + Crosshair + Gas/Speed) and ODM_Player.prefab.
            ODMStarterPrefabBuilder.CreatePrefabInternal(false);

            // 2. Ensure ODM_Player exists in the active scene.
            GameObject player = GameObject.Find("ODM_Player");
            if (player == null)
            {
                GameObject playerPrefab = AssetDatabase.LoadAssetAtPath<GameObject>(PlayerPrefabPath);
                if (playerPrefab != null)
                {
                    player = (GameObject)PrefabUtility.InstantiatePrefab(playerPrefab);
                    player.name = "ODM_Player";
                    player.transform.position = new Vector3(0f, 1.5f, 0f);
                    Undo.RegisterCreatedObjectUndo(player, "Instantiate ODM_Player");
                }
            }

            // Disable extra AudioListeners on stray default scene cameras so Unity logs no warnings.
            AudioListener[] listeners = Object.FindObjectsByType<AudioListener>(FindObjectsSortMode.None);
            AudioListener playerListener = player != null ? player.GetComponentInChildren<AudioListener>() : null;
            if (playerListener != null)
            {
                for (int i = 0; i < listeners.Length; i++)
                {
                    if (listeners[i] != playerListener)
                        listeners[i].enabled = false;
                }
            }

            // 3. Ensure at least one Directional Light exists.
            Light[] lights = Object.FindObjectsByType<Light>(FindObjectsSortMode.None);
            bool hasDirLight = false;
            for (int i = 0; i < lights.Length; i++)
            {
                if (lights[i].type == LightType.Directional)
                {
                    hasDirLight = true;
                    break;
                }
            }
            if (!hasDirLight)
            {
                GameObject lightGO = new GameObject("Directional Light");
                Light dirLight = lightGO.AddComponent<Light>();
                dirLight.type = LightType.Directional;
                dirLight.intensity = 1.15f;
                lightGO.transform.rotation = Quaternion.Euler(50f, -30f, 0f);
                Undo.RegisterCreatedObjectUndo(lightGO, "Create Directional Light");
            }

            // 4. Configure Infinite Procedural Terrain & ESC Menu.
            ODMProceduralSetupBuilder.SetupProceduralTerrainInternal(false);

            // 5. Configure Simple Start Menu (Jogar / Sair).
            ODMStartMenuBuilder.SetupStartMenuInternal(false);

            // 6. Build immediate Scene preview of the infinite procedural terrain.
            InfiniteTerrainManager terrainMgr = Object.FindFirstObjectByType<InfiniteTerrainManager>();
            if (terrainMgr != null)
                terrainMgr.RebuildWorld();

            // 7. Ensure CharacterModelSwitcher, PlayerHealth and URP Post-Processing are configured.
            if (player != null)
            {
                if (player.GetComponent<CharacterModelSwitcher>() == null)
                    Undo.AddComponent<CharacterModelSwitcher>(player);
                if (player.GetComponent<PlayerHealth>() == null)
                    Undo.AddComponent<PlayerHealth>(player);
                Camera mainCam = player.GetComponentInChildren<Camera>(true);
                if (mainCam == null) mainCam = Camera.main;
                ODMStarterPrefabBuilder.EnsureScenePostProcessing(mainCam);
                EditorSceneManager.MarkSceneDirty(player.scene);
                Selection.activeGameObject = player;
            }
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();

            EditorUtility.DisplayDialog(
                "Base ODM Configurada!",
                "Configuração concluída com sucesso (base enxuta de 4 sistemas):\\n\\n" +
                "- ODM_Player + Ganchos, Gás, Câmera 1P/3P e Seletor de Modelo 3D\\n" +
                "- Sistema de Vida (PlayerHealth - 100 HP)\\n" +
                "- UI básica (barra de vida, HP numérico, mira central e gás/velocidade)\\n" +
                "- Terreno Infinito Procedural + Menu de Pausa (ESC)\\n" +
                "- Menu Inicial simples (Jogar / Sair)\\n\\n" +
                "Agora é só apertar PLAY!",
                "OK");
        }
    }
}
#endif
`,
  },
  {
    id: 'StartMenuController',
    fileName: 'StartMenuController.cs',
    path: 'Assets/ODMStarter/Scripts/Systems/StartMenuController.cs',
    category: 'UI',
    status: 'new',
    summary:
      'Menu inicial simples ao entrar no jogo: exibe o título e os botões Jogar e Sair, pausa o jogo enquanto aberto e devolve o controle total do mouse e personagem ao clicar em Jogar.',
    highlights: [
      'Integrado ao ODMMenuBridge para impedir conflito com ESC e Inventário',
      'Botão Jogar libera Time.timeScale = 1 e trava o cursor imediatamente',
    ],
    generate: () => `using UnityEngine;

namespace ODMStarter
{
    public class StartMenuController : MonoBehaviour
    {
        [SerializeField] private GameObject menuPanel;
        [SerializeField] private bool showOnStart = true;

        public void Setup(GameObject panel)
        {
            menuPanel = panel;
        }

        private void Awake()
        {
            ODMMenuBridge.ResetAllStates();
            ODMMenuBridge.RegisterManagedUI();
        }

        private void Start()
        {
            if (showOnStart)
            {
                OpenStartMenu();
            }
            else
            {
                if (menuPanel != null) menuPanel.SetActive(false);
                ODMMenuBridge.ApplyGameplayState();
            }
        }

        private void LateUpdate()
        {
            ODMMenuBridge.TickCursorRelock();
        }

        public void OpenStartMenu()
        {
            if (menuPanel != null) menuPanel.SetActive(true);
            ODMMenuBridge.IsStartMenuOpen = true;
            ODMMenuBridge.ApplyMenuState();
        }

        public void StartGame()
        {
            if (menuPanel != null) menuPanel.SetActive(false);
            ODMMenuBridge.IsStartMenuOpen = false;
            ODMMenuBridge.ApplyGameplayState();
        }

        public void QuitGame()
        {
            Time.timeScale = 1f;
#if UNITY_EDITOR
            UnityEditor.EditorApplication.isPlaying = false;
#else
            Application.Quit();
#endif
        }
    }
}
`,
  },
  {
    id: 'ODMStartMenuBuilder',
    fileName: 'ODMStartMenuBuilder.cs',
    path: 'Assets/ODMStarter/Editor/ODMStartMenuBuilder.cs',
    category: 'Editor',
    status: 'new',
    summary:
      'Ferramenta de 1 clique (Tools > ODM > 4. Setup Simple Start Menu) que cria um Menu Inicial simples com título, subtítulo e botões Jogar / Sair.',
    highlights: [
      'Também é criado automaticamente pelo botão Tools > ODM > 0. Configurar TUDO (1 Clique)',
      'Garante EventSystem presente para cliques funcionarem imediatamente',
    ],
    generate: () => `#if UNITY_EDITOR
using UnityEditor;
using UnityEditor.Events;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace ODMStarter.Editor
{
    public static class ODMStartMenuBuilder
    {
        [MenuItem("Tools/ODM/4. Setup Simple Start Menu", priority = 40)]
        public static void SetupStartMenu() => SetupStartMenuInternal(true);

        public static void SetupStartMenuInternal(bool showDialog)
        {
            GameObject old = GameObject.Find("StartMenu_Canvas");
            if (old != null) Object.DestroyImmediate(old);

            if (Object.FindFirstObjectByType<EventSystem>() == null)
            {
                GameObject es = new GameObject("EventSystem", typeof(EventSystem), typeof(StandaloneInputModule));
                Undo.RegisterCreatedObjectUndo(es, "Create EventSystem");
            }

            GameObject canvasGO = new GameObject("StartMenu_Canvas", typeof(RectTransform), typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster));
            Canvas canvas = canvasGO.GetComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 50;
            CanvasScaler scaler = canvasGO.GetComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920, 1080);

            GameObject panel = new GameObject("StartMenuPanel", typeof(RectTransform), typeof(Image));
            panel.transform.SetParent(canvasGO.transform, false);
            RectTransform pRT = panel.GetComponent<RectTransform>();
            pRT.anchorMin = Vector2.zero;
            pRT.anchorMax = Vector2.one;
            pRT.offsetMin = Vector2.zero;
            pRT.offsetMax = Vector2.zero;
            panel.GetComponent<Image>().color = new Color(0.04f, 0.05f, 0.08f, 0.88f);

            GameObject card = new GameObject("MenuCard", typeof(RectTransform), typeof(Image));
            card.transform.SetParent(panel.transform, false);
            card.GetComponent<RectTransform>().sizeDelta = new Vector2(460f, 340f);
            card.GetComponent<Image>().color = new Color(0.07f, 0.09f, 0.13f, 1f);

            CreateText(card.transform, "Title", new Vector2(0f, 95f), new Vector2(400f, 56f), "ODM GEAR", 40, Color.white);
            CreateText(card.transform, "Subtitle", new Vector2(0f, 44f), new Vector2(400f, 30f), "Aventura Aérea & Terreno Procedural", 16, new Color(0.65f, 0.72f, 0.82f, 1f));

            Button playBtn = CreateButton(card.transform, "PlayButton", new Vector2(0f, -26f), new Vector2(280f, 52f), new Color(0.96f, 0.62f, 0.04f, 1f), "JOGAR", new Color(0.05f, 0.06f, 0.08f, 1f), 20);
            Button quitBtn = CreateButton(card.transform, "QuitButton", new Vector2(0f, -94f), new Vector2(280f, 44f), new Color(0.16f, 0.20f, 0.28f, 1f), "SAIR", Color.white, 16);

            StartMenuController ctrl = canvasGO.AddComponent<StartMenuController>();
            ctrl.Setup(panel);

            UnityEventTools.AddPersistentListener(playBtn.onClick, ctrl.StartGame);
            UnityEventTools.AddPersistentListener(quitBtn.onClick, ctrl.QuitGame);

            Undo.RegisterCreatedObjectUndo(canvasGO, "Create StartMenu_Canvas");
            EditorSceneManager.MarkSceneDirty(canvasGO.scene);
            AssetDatabase.SaveAssets();

            if (showDialog)
            {
                EditorUtility.DisplayDialog(
                    "Menu Inicial Criado",
                    "StartMenu_Canvas simples (Jogar / Sair) criado com sucesso! Ao apertar Play, o menu inicial aparecerá automaticamente.",
                    "OK");
            }
        }

        private static Button CreateButton(Transform parent, string name, Vector2 pos, Vector2 size, Color bgColor, string label, Color textColor, int fontSize)
        {
            GameObject go = new GameObject(name, typeof(RectTransform), typeof(Image), typeof(Button));
            go.transform.SetParent(parent, false);
            RectTransform rt = go.GetComponent<RectTransform>();
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            go.GetComponent<Image>().color = bgColor;
            CreateText(go.transform, "Label", Vector2.zero, size, label, fontSize, textColor);
            return go.GetComponent<Button>();
        }

        private static Text CreateText(Transform parent, string name, Vector2 pos, Vector2 size, string content, int fontSize, Color color)
        {
            GameObject go = new GameObject(name, typeof(RectTransform), typeof(Text));
            go.transform.SetParent(parent, false);
            RectTransform rt = go.GetComponent<RectTransform>();
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            Text text = go.GetComponent<Text>();
            text.text = content;
            text.fontSize = fontSize;
            text.alignment = TextAnchor.MiddleCenter;
            text.color = color;
            text.font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            return text;
        }
    }
}
#endif
`,
  },
  {
    id: 'CharacterModelSwitcher',
    fileName: 'CharacterModelSwitcher.cs',
    path: 'Assets/ODMStarter/Scripts/Systems/CharacterModelSwitcher.cs',
    category: 'Systems',
    status: 'new',
    summary:
      'Componente no personagem que permite trocar o modelo 3D (qualquer FBX/GLB/Prefab ou modelos prontos internos) diretamente pelo Inspector, mantendo física, câmera 1P/3P, ODM e colisores intactos.',
    highlights: [
      'Arraste qualquer prefab/modelo 3D ou mantenha uma biblioteca de vários personagens',
      'Ajuste offset de posição, rotação, escala, Avatar e Animator Controller sem alterar código',
    ],
    generate: () => `using UnityEngine;

namespace ODMStarter
{
    public enum CharacterModelMode
    {
        CapsuleDefault = 0,
        ScoutHumanoid = 1,
        ArmoredSoldier = 2,
        TacticalMech = 3,
        CustomPrefab = 4,
    }

    public class CharacterModelSwitcher : MonoBehaviour
    {
        [Header("Container Visual")]
        [SerializeField] private Transform visualContainer;

        [Header("Modo de Modelo 3D")]
        [SerializeField] private CharacterModelMode modelMode = CharacterModelMode.CapsuleDefault;

        [Header("Seu Modelo 3D (FBX / GLB / Prefab)")]
        [SerializeField] private GameObject customModelPrefab;
        [SerializeField] private GameObject[] modelLibrary;
        [SerializeField] private bool applyOnStart = true;

        [Header("Ajustes de Encaixe")]
        [SerializeField] private Vector3 positionOffset = Vector3.zero;
        [SerializeField] private Vector3 rotationOffset = Vector3.zero;
        [SerializeField] private float scaleMultiplier = 1f;

        [Header("Animação Opcional")]
        [SerializeField] private Avatar customAvatar;
        [SerializeField] private RuntimeAnimatorController customAnimatorController;

        public CharacterModelMode ModelMode
        {
            get => modelMode;
            set => modelMode = value;
        }

        public GameObject CustomModelPrefab
        {
            get => customModelPrefab;
            set => customModelPrefab = value;
        }

        public GameObject[] ModelLibrary => modelLibrary;

        private void Start()
        {
            if (applyOnStart && modelMode != CharacterModelMode.CapsuleDefault)
                ApplyCurrentModel();
        }

        public Transform EnsureVisualContainer()
        {
            if (visualContainer == null)
            {
                Transform existing = transform.Find("Visual_ReplaceWithYourCharacter");
                if (existing != null)
                {
                    visualContainer = existing;
                }
                else
                {
                    GameObject go = new GameObject("Visual_ReplaceWithYourCharacter");
                    go.transform.SetParent(transform, false);
                    visualContainer = go.transform;
                }
            }
            return visualContainer;
        }

        public void ApplyLibraryPrefab(int index)
        {
            if (modelLibrary == null || index < 0 || index >= modelLibrary.Length) return;
            GameObject prefab = modelLibrary[index];
            if (prefab == null) return;
            customModelPrefab = prefab;
            modelMode = CharacterModelMode.CustomPrefab;
            ApplyCurrentModel();
        }

        public void RestoreDefaultCapsule()
        {
            modelMode = CharacterModelMode.CapsuleDefault;
            ApplyCurrentModel();
        }

        public void ApplyCurrentModel()
        {
            Transform container = EnsureVisualContainer();

            // Clear old visual children while preserving ODM_GearVisual if parented inside.
            for (int i = container.childCount - 1; i >= 0; i--)
            {
                Transform child = container.GetChild(i);
                if (child.name == "ODM_GearVisual") continue;
                if (Application.isPlaying) Destroy(child.gameObject);
                else DestroyImmediate(child.gameObject);
            }

            GameObject spawned = null;
            switch (modelMode)
            {
                case CharacterModelMode.CustomPrefab:
                    if (customModelPrefab != null)
                    {
                        spawned = Instantiate(customModelPrefab, container);
                        spawned.name = customModelPrefab.name;
                    }
                    else
                    {
                        spawned = BuildCapsuleVisual(container);
                    }
                    break;
                case CharacterModelMode.ScoutHumanoid:
                    spawned = BuildHumanoidVisual(container, new Color(0.24f, 0.36f, 0.28f), new Color(0.42f, 0.28f, 0.16f), new Color(0.88f, 0.74f, 0.62f), true);
                    break;
                case CharacterModelMode.ArmoredSoldier:
                    spawned = BuildHumanoidVisual(container, new Color(0.22f, 0.27f, 0.34f), new Color(0.12f, 0.15f, 0.20f), new Color(0.18f, 0.22f, 0.28f), false);
                    break;
                case CharacterModelMode.TacticalMech:
                    spawned = BuildMechVisual(container);
                    break;
                default:
                    spawned = BuildCapsuleVisual(container);
                    break;
            }

            if (spawned != null)
            {
                spawned.transform.localPosition = positionOffset;
                spawned.transform.localRotation = Quaternion.Euler(rotationOffset);
                spawned.transform.localScale = Vector3.one * Mathf.Max(0.05f, scaleMultiplier);

                // Strip colliders from purely visual models so CharacterController stays clean.
                Collider[] cols = spawned.GetComponentsInChildren<Collider>(true);
                for (int i = 0; i < cols.Length; i++)
                {
                    if (cols[i] == null) continue;
                    if (Application.isPlaying) Destroy(cols[i]);
                    else DestroyImmediate(cols[i]);
                }

                // Wire optional Animator / Avatar / Controller (Root Motion OFF to avoid jitter).
                if (customAvatar != null || customAnimatorController != null)
                {
                    Animator anim = spawned.GetComponentInChildren<Animator>(true);
                    if (anim == null) anim = spawned.AddComponent<Animator>();
                    if (customAvatar != null) anim.avatar = customAvatar;
                    if (customAnimatorController != null) anim.runtimeAnimatorController = customAnimatorController;
                    anim.applyRootMotion = false;
                }
            }

            // Refresh PlayerCamera first-person hidden body renderers so head never clips camera.
            PlayerCamera cam = GetComponentInChildren<PlayerCamera>(true);
            if (cam != null)
            {
                cam.RefreshBodyRenderers(container.GetComponentsInChildren<Renderer>(true));
            }
        }

        private static GameObject BuildCapsuleVisual(Transform parent)
        {
            GameObject cap = GameObject.CreatePrimitive(PrimitiveType.Capsule);
            cap.name = "CapsulePlaceholder";
            cap.transform.SetParent(parent, false);
            cap.transform.localPosition = new Vector3(0f, 1f, 0f);
            cap.transform.localScale = new Vector3(0.72f, 1f, 0.72f);
            Paint(cap, new Color(0.9f, 0.92f, 0.94f));
            return cap;
        }

        private static GameObject BuildHumanoidVisual(Transform parent, Color torsoCol, Color gearCol, Color headCol, bool withCloak)
        {
            GameObject root = new GameObject("HumanoidModel");
            root.transform.SetParent(parent, false);

            AddPart(root.transform, PrimitiveType.Cube, "Torso", new Vector3(0f, 1.18f, 0f), new Vector3(0.52f, 0.62f, 0.28f), torsoCol);
            AddPart(root.transform, PrimitiveType.Sphere, "Head", new Vector3(0f, 1.72f, 0f), new Vector3(0.36f, 0.36f, 0.36f), headCol);
            AddPart(root.transform, PrimitiveType.Capsule, "LeftLeg", new Vector3(-0.14f, 0.44f, 0f), new Vector3(0.2f, 0.44f, 0.2f), gearCol);
            AddPart(root.transform, PrimitiveType.Capsule, "RightLeg", new Vector3(0.14f, 0.44f, 0f), new Vector3(0.2f, 0.44f, 0.2f), gearCol);
            AddPart(root.transform, PrimitiveType.Capsule, "LeftArm", new Vector3(-0.37f, 1.16f, 0f), new Vector3(0.15f, 0.36f, 0.15f), torsoCol);
            AddPart(root.transform, PrimitiveType.Capsule, "RightArm", new Vector3(0.37f, 1.16f, 0f), new Vector3(0.15f, 0.36f, 0.15f), torsoCol);

            if (withCloak)
                AddPart(root.transform, PrimitiveType.Cube, "Cloak", new Vector3(0f, 1.18f, -0.20f), new Vector3(0.62f, 0.68f, 0.06f), new Color(0.16f, 0.34f, 0.22f));
            else
                AddPart(root.transform, PrimitiveType.Cube, "Visor", new Vector3(0f, 1.73f, 0.15f), new Vector3(0.28f, 0.1f, 0.08f), new Color(0.22f, 0.74f, 0.97f));

            return root;
        }

        private static GameObject BuildMechVisual(Transform parent)
        {
            GameObject root = new GameObject("TacticalMechModel");
            root.transform.SetParent(parent, false);

            Color hull = new Color(0.84f, 0.56f, 0.14f);
            Color dark = new Color(0.18f, 0.22f, 0.28f);
            AddPart(root.transform, PrimitiveType.Cube, "Chassis", new Vector3(0f, 1.24f, 0f), new Vector3(0.72f, 0.68f, 0.52f), hull);
            AddPart(root.transform, PrimitiveType.Cube, "EyeVisor", new Vector3(0f, 1.34f, 0.27f), new Vector3(0.42f, 0.14f, 0.06f), new Color(0.18f, 0.9f, 0.72f));
            AddPart(root.transform, PrimitiveType.Cube, "LeftLeg", new Vector3(-0.22f, 0.45f, 0f), new Vector3(0.26f, 0.88f, 0.28f), dark);
            AddPart(root.transform, PrimitiveType.Cube, "RightLeg", new Vector3(0.22f, 0.45f, 0f), new Vector3(0.26f, 0.88f, 0.28f), dark);
            AddPart(root.transform, PrimitiveType.Cube, "LeftShoulder", new Vector3(-0.49f, 1.34f, 0f), new Vector3(0.26f, 0.42f, 0.34f), dark);
            AddPart(root.transform, PrimitiveType.Cube, "RightShoulder", new Vector3(0.49f, 1.34f, 0f), new Vector3(0.26f, 0.42f, 0.34f), dark);
            return root;
        }

        private static void AddPart(Transform parent, PrimitiveType type, string partName, Vector3 pos, Vector3 scale, Color color)
        {
            GameObject p = GameObject.CreatePrimitive(type);
            p.name = partName;
            p.transform.SetParent(parent, false);
            p.transform.localPosition = pos;
            p.transform.localScale = scale;
            Paint(p, color);
        }

        private static void Paint(GameObject go, Color color)
        {
            Renderer r = go.GetComponent<Renderer>();
            if (r == null) return;
            Shader shader = Shader.Find("Universal Render Pipeline/Lit");
            if (shader == null) shader = Shader.Find("Standard");
            Material mat = new Material(shader) { color = color };
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", color);
            r.sharedMaterial = mat;
        }
    }
}
`,
  },

  {
    id: 'CharacterModelSwitcherEditor',
    fileName: 'CharacterModelSwitcherEditor.cs',
    path: 'Assets/ODMStarter/Editor/CharacterModelSwitcherEditor.cs',
    category: 'Editor',
    status: 'new',
    summary:
      'Inspector personalizado para o CharacterModelSwitcher no personagem: adiciona botões de 1 clique para aplicar qualquer modelo 3D (FBX/Prefab ou modelos prontos), trocar entre itens da biblioteca e restaurar a cápsula padrão.',
    highlights: [
      'Botão "Aplicar Modelo 3D" com Undo seguro e atualização automática da câmera 1P',
      'Botões rápidos para cada modelo salvo em Model Library',
    ],
    generate: () => `#if UNITY_EDITOR
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace ODMStarter.Editor
{
    [CustomEditor(typeof(CharacterModelSwitcher))]
    public class CharacterModelSwitcherEditor : UnityEditor.Editor
    {
        public override void OnInspectorGUI()
        {
            DrawDefaultInspector();

            CharacterModelSwitcher switcher = (CharacterModelSwitcher)target;
            GUILayout.Space(10f);

            EditorGUILayout.HelpBox(
                "Escolha um modelo pronto em Model Mode ou selecione Custom Prefab e arraste qualquer modelo 3D (FBX/GLB/Prefab) para o campo Custom Model Prefab. Depois clique em Aplicar Modelo 3D.",
                MessageType.Info);

            GUI.backgroundColor = new Color(0.28f, 0.85f, 0.56f);
            if (GUILayout.Button("Aplicar Modelo 3D", GUILayout.Height(34f)))
            {
                Undo.RegisterFullObjectHierarchyUndo(switcher.gameObject, "Trocar Modelo 3D do Personagem");
                switcher.ApplyCurrentModel();
                EditorSceneManager.MarkSceneDirty(switcher.gameObject.scene);
            }
            GUI.backgroundColor = Color.white;

            if (switcher.ModelLibrary != null && switcher.ModelLibrary.Length > 0)
            {
                GUILayout.Space(6f);
                EditorGUILayout.LabelField("Troca Rápida (Model Library)", EditorStyles.boldLabel);
                for (int i = 0; i < switcher.ModelLibrary.Length; i++)
                {
                    GameObject item = switcher.ModelLibrary[i];
                    if (item == null) continue;
                    if (GUILayout.Button($"Usar: {item.name}", GUILayout.Height(24f)))
                    {
                        Undo.RegisterFullObjectHierarchyUndo(switcher.gameObject, "Trocar Modelo da Biblioteca");
                        switcher.ApplyLibraryPrefab(i);
                        EditorSceneManager.MarkSceneDirty(switcher.gameObject.scene);
                    }
                }
            }

            GUILayout.Space(4f);
            if (GUILayout.Button("Restaurar Cápsula Padrão", GUILayout.Height(26f)))
            {
                Undo.RegisterFullObjectHierarchyUndo(switcher.gameObject, "Restaurar Cápsula Padrão");
                switcher.RestoreDefaultCapsule();
                EditorSceneManager.MarkSceneDirty(switcher.gameObject.scene);
            }
        }
    }
}
#endif
`,
  },
  {
    id: 'ODMCompleteStudioWindow',
    fileName: 'ODMCompleteStudioWindow.cs',
    path: 'Assets/ODMStarter/Editor/ODMCompleteStudioWindow.cs',
    category: 'Editor',
    status: 'upgraded',
    summary:
      'Central unificada em Tools > ODM Complete Studio com aba principal "Player Completo": configure modelo 3D, movimentação (até 4 air dashes), controles, ODM, gás, câmera 1P/3P, pós-processamento URP, vida (HP), HUD, mira, vento e áudio em um só lugar.',
    highlights: [
      'Aba "Player Completo" concentra todos os sistemas do personagem com seções expansíveis',
      'Botões de 1 clique: criar/atualizar player na cena, reparar componentes faltantes e ativar URP',
      'Testes rápidos de Vida (HP) direto no Play Mode (-15, +15, Reiniciar)',
    ],
    generate: () => `#if UNITY_EDITOR
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using ODMStarter;
using ODMStarter.ProceduralTerrain;
using ODMStarter.ProceduralTerrain.Editor;

namespace ODMStarter.Editor
{
    public class ODMCompleteStudioWindow : EditorWindow
    {
        private enum StudioTab
        {
            PlayerCompleto = 0,
            Modulos = 1,
            Terreno = 2,
            Menus = 3,
        }

        private static readonly string[] TabNames =
        {
            "Player Completo",
            "Módulos",
            "Terreno",
            "Menus",
        };

        private StudioTab activeTab = StudioTab.PlayerCompleto;
        private Vector2 scrollPos;
        private string statusLog = "Tudo do player em uma só aba: câmera, vida, HUD, 4 air dashes, ODM e efeitos de vento.";

        // Foldout states for Player Completo tab
        private bool foldModel = true;
        private bool foldMovement = true;
        private bool foldInput = false;
        private bool foldODM = false;
        private bool foldGas = false;
        private bool foldCamera = true;
        private bool foldHealth = true;
        private bool foldHUD = true;
        private bool foldVFXAudio = false;

        // Selective module toggles
        private bool modPlayerPrefab = true;
        private bool modCharacterModelSwitcher = true;
        private bool modArena = false;
        private bool modTerrain = true;
        private bool modStartMenu = true;

        [MenuItem("Tools/ODM Complete Studio (Configurar Tudo ou Só o Que Quiser)", priority = -10)]
        public static void OpenWindow()
        {
            ODMCompleteStudioWindow win = GetWindow<ODMCompleteStudioWindow>("ODM Complete Studio");
            win.minSize = new Vector2(680f, 540f);
            win.Show();
        }

        [MenuItem("Tools/ODM/Configurar Player Completo", priority = -5)]
        public static void OpenPlayerCompleto()
        {
            ODMCompleteStudioWindow win = GetWindow<ODMCompleteStudioWindow>("ODM Complete Studio");
            win.activeTab = StudioTab.PlayerCompleto;
            win.minSize = new Vector2(680f, 540f);
            win.Show();
        }

        private void OnGUI()
        {
            DrawHeader();

            GUILayout.Space(6f);
            activeTab = (StudioTab)GUILayout.Toolbar((int)activeTab, TabNames, GUILayout.Height(30f));
            GUILayout.Space(6f);

            scrollPos = EditorGUILayout.BeginScrollView(scrollPos);
            GameObject player = FindPlayerObject();

            switch (activeTab)
            {
                case StudioTab.PlayerCompleto:
                    DrawPlayerCompletoTab(player);
                    break;
                case StudioTab.Modulos:
                    DrawModulesTab(player);
                    break;
                case StudioTab.Terreno:
                    DrawTerrainTab();
                    break;
                case StudioTab.Menus:
                    DrawMenusTab();
                    break;
            }

            EditorGUILayout.EndScrollView();

            GUILayout.Space(6f);
            EditorGUILayout.HelpBox(statusLog, MessageType.None);
        }

        private void DrawHeader()
        {
            EditorGUILayout.BeginHorizontal(EditorStyles.toolbar);
            GUILayout.Label("ODM COMPLETE STUDIO — Player Completo (Unity 6)", EditorStyles.boldLabel);
            GUILayout.FlexibleSpace();
            GameObject player = FindPlayerObject();
            if (player != null && GUILayout.Button("Selecionar Player", EditorStyles.toolbarButton, GUILayout.Width(120f)))
                Selection.activeGameObject = player;
            EditorGUILayout.EndHorizontal();
        }

        private void DrawPlayerCompletoTab(GameObject player)
        {
            EditorGUILayout.BeginVertical("box");
            EditorGUILayout.BeginHorizontal();
            GUI.backgroundColor = new Color(0.28f, 0.85f, 0.56f);
            if (GUILayout.Button(player == null ? "Criar Player Completo na Cena" : "Recriar / Atualizar Prefab do Player", GUILayout.Height(32f)))
            {
                CreateOrEnsureCompletePlayer();
                player = FindPlayerObject();
            }
            GUI.backgroundColor = new Color(0.35f, 0.72f, 0.98f);
            if (player != null && GUILayout.Button("Garantir Componentes Faltantes", GUILayout.Height(32f)))
            {
                EnsureMissingPlayerComponents(player);
            }
            GUI.backgroundColor = Color.white;
            EditorGUILayout.EndHorizontal();

            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Expandir Tudo", GUILayout.Height(22f))) SetAllPlayerFolds(true);
            if (GUILayout.Button("Recolher Tudo", GUILayout.Height(22f))) SetAllPlayerFolds(false);
            if (GUILayout.Button("Ativar Pós-Processamento URP", GUILayout.Height(22f)))
            {
                Camera mainCam = player != null ? player.GetComponentInChildren<Camera>(true) : Camera.main;
                if (mainCam == null) mainCam = Camera.main;
                ODMStarterPrefabBuilder.EnsureScenePostProcessing(mainCam);
                statusLog = "Pós-processamento URP garantido na câmera principal e no Global Volume.";
            }
            EditorGUILayout.EndHorizontal();
            EditorGUILayout.EndVertical();

            if (player == null)
            {
                GUILayout.Space(8f);
                EditorGUILayout.HelpBox("Nenhum ODM_Player está na cena ainda. Clique em 'Criar Player Completo na Cena' acima para montar personagem, câmera 1P/3P, vida, HUD, 4 air dashes e vento automaticamente.", MessageType.Info);
                return;
            }

            GUILayout.Space(6f);

            // 1. Modelo 3D & Corpo
            foldModel = EditorGUILayout.BeginFoldoutHeaderGroup(foldModel, "1. Modelo 3D do Personagem (CharacterModelSwitcher)");
            if (foldModel)
            {
                CharacterModelSwitcher switcher = player.GetComponent<CharacterModelSwitcher>();
                if (switcher == null)
                {
                    DrawMissingBox("CharacterModelSwitcher não encontrado.", "Adicionar", () => AddMissingComponent<CharacterModelSwitcher>(player));
                }
                else
                {
                    DrawObjectInspector("Seletor de Modelo 3D", switcher);
                    EditorGUILayout.BeginHorizontal();
                    GUI.backgroundColor = new Color(0.28f, 0.85f, 0.56f);
                    if (GUILayout.Button("Aplicar Modelo 3D Agora", GUILayout.Height(26f)))
                    {
                        Undo.RegisterFullObjectHierarchyUndo(switcher.gameObject, "Aplicar Modelo 3D");
                        switcher.ApplyCurrentModel();
                        EditorSceneManager.MarkSceneDirty(switcher.gameObject.scene);
                        statusLog = "Modelo 3D aplicado ao personagem!";
                    }
                    GUI.backgroundColor = Color.white;
                    if (GUILayout.Button("Restaurar Cápsula Padrão", GUILayout.Height(26f)))
                    {
                        Undo.RegisterFullObjectHierarchyUndo(switcher.gameObject, "Restaurar Cápsula");
                        switcher.RestoreDefaultCapsule();
                        EditorSceneManager.MarkSceneDirty(switcher.gameObject.scene);
                        statusLog = "Cápsula padrão restaurada.";
                    }
                    EditorGUILayout.EndHorizontal();
                }
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 2. Movimentação & 4 Air Dashes
            foldMovement = EditorGUILayout.BeginFoldoutHeaderGroup(foldMovement, "2. Movimentação, Pulo, Wall-Run & Air Dash (até 4x)");
            if (foldMovement)
            {
                PlayerMovement movement = player.GetComponent<PlayerMovement>();
                if (movement == null)
                    DrawMissingBox("PlayerMovement não encontrado.", "Adicionar", () => AddMissingComponent<PlayerMovement>(player));
                else
                    DrawObjectInspector("PlayerMovement (Configure Walk/Run/Accel/Decel/Air Dash)", movement);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 3. Controles / Teclas
            foldInput = EditorGUILayout.BeginFoldoutHeaderGroup(foldInput, "3. Controles & Teclas (ODMInputReader)");
            if (foldInput)
            {
                ODMInputReader input = player.GetComponent<ODMInputReader>();
                if (input == null)
                    DrawMissingBox("ODMInputReader não encontrado.", "Adicionar", () => AddMissingComponent<ODMInputReader>(player));
                else
                    DrawObjectInspector("Teclas de Entrada", input);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 4. ODM Gear & Perfil
            foldODM = EditorGUILayout.BeginFoldoutHeaderGroup(foldODM, "4. Equipamento ODM, Ganchos & Perfil");
            if (foldODM)
            {
                ODMController odm = player.GetComponent<ODMController>();
                if (odm == null)
                {
                    DrawMissingBox("ODMController não encontrado.", "Adicionar", () => AddMissingComponent<ODMController>(player));
                }
                else
                {
                    DrawObjectInspector("ODMController", odm);
                    if (odm.Profile != null)
                        DrawObjectInspector($"Perfil Ativo ({odm.Profile.name})", odm.Profile);
                }
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 5. Gás Pressurizado
            foldGas = EditorGUILayout.BeginFoldoutHeaderGroup(foldGas, "5. Gás Pressurizado (ODMGasSystem)");
            if (foldGas)
            {
                ODMGasSystem gas = player.GetComponent<ODMGasSystem>();
                if (gas == null)
                    DrawMissingBox("ODMGasSystem não encontrado.", "Adicionar", () => AddMissingComponent<ODMGasSystem>(player));
                else
                    DrawObjectInspector("Sistema de Gás", gas);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 6. Câmera 1P / 3P, FOV & Pós-Processamento
            foldCamera = EditorGUILayout.BeginFoldoutHeaderGroup(foldCamera, "6. Câmera 1P FPS / 3P, FOV Dinâmico & Pós-Processamento");
            if (foldCamera)
            {
                PlayerCamera camCtrl = player.GetComponentInChildren<PlayerCamera>(true);
                if (camCtrl == null) camCtrl = Object.FindFirstObjectByType<PlayerCamera>();
                if (camCtrl == null)
                    DrawMissingBox("PlayerCamera não encontrado na cena.", "Criar Player Completo", CreateOrEnsureCompletePlayer);
                else
                    DrawObjectInspector("PlayerCamera (Distância, Pullback, FOV 1P/3P, Colisão & URP)", camCtrl);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 7. Sistema de Vida (HP)
            foldHealth = EditorGUILayout.BeginFoldoutHeaderGroup(foldHealth, "7. Vida do Personagem (PlayerHealth)");
            if (foldHealth)
            {
                PlayerHealth ph = player.GetComponent<PlayerHealth>();
                if (ph == null)
                {
                    DrawMissingBox("PlayerHealth não encontrado.", "Adicionar PlayerHealth", () => AddMissingComponent<PlayerHealth>(player));
                }
                else
                {
                    DrawObjectInspector("PlayerHealth (HP Máximo / Atual)", ph);
                    EditorGUILayout.BeginHorizontal();
                    if (Application.isPlaying)
                    {
                        if (GUILayout.Button("Testar Dano (-15 HP)", GUILayout.Height(26f))) ph.TakeDamage(15f);
                        if (GUILayout.Button("Curar (+15 HP)", GUILayout.Height(26f))) ph.Heal(15f);
                        if (GUILayout.Button("Reiniciar Vida", GUILayout.Height(26f))) ph.ResetHealth();
                    }
                    else
                    {
                        EditorGUILayout.HelpBox("Entre em Play Mode para testar Dano (-15), Cura (+15) e Reiniciar Vida.", MessageType.Info);
                    }
                    EditorGUILayout.EndHorizontal();
                }
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 8. HUD Básico & Mira Central
            foldHUD = EditorGUILayout.BeginFoldoutHeaderGroup(foldHUD, "8. HUD Básico & Mira Central");
            if (foldHUD)
            {
                ODMHUDController hud = player.GetComponentInChildren<ODMHUDController>(true);
                if (hud == null) hud = Object.FindFirstObjectByType<ODMHUDController>();
                CrosshairController cross = player.GetComponentInChildren<CrosshairController>(true);
                if (cross == null) cross = Object.FindFirstObjectByType<CrosshairController>();

                if (hud != null) DrawObjectInspector("HUD (Barra de Vida, HP, Gás, Velocidade)", hud);
                else EditorGUILayout.HelpBox("ODMHUDController ainda não existe. Clique em 'Recriar / Atualizar Prefab do Player'.", MessageType.Warning);

                if (cross != null) DrawObjectInspector("Mira Central (CrosshairController)", cross);
                else EditorGUILayout.HelpBox("CrosshairController ainda não existe. Clique em 'Recriar / Atualizar Prefab do Player'.", MessageType.Warning);
            }
            EditorGUILayout.EndFoldoutHeaderGroup();

            // 9. Efeitos de Vento, Áudio & Animação
            foldVFXAudio = EditorGUILayout.BeginFoldoutHeaderGroup(foldVFXAudio, "9. Linhas de Vento, Áudio & Animação");
            if (foldVFXAudio)
            {
                ODMVFXController vfx = player.GetComponent<ODMVFXController>();
                if (vfx != null) DrawObjectInspector("Vento & Velocidade (ODMVFXController)", vfx);
                else DrawMissingBox("ODMVFXController não encontrado.", "Adicionar", () => AddMissingComponent<ODMVFXController>(player));

                ODMAudioFeedback aud = player.GetComponent<ODMAudioFeedback>();
                if (aud != null)
                {
                    EditorGUILayout.HelpBox("Arraste seus próprios arquivos .wav / .mp3 / .ogg nos campos de Passos, Ganchos, Gás, Air Dash, Pouso e Vento abaixo. Campos vazios usam os novos sons suaves integrados (sem apito metálico no gancho).", MessageType.Info);
                    DrawObjectInspector("Áudio Completo (ODMAudioFeedback)", aud);
                    if (Application.isPlaying)
                    {
                        EditorGUILayout.BeginHorizontal();
                        if (GUILayout.Button("Testar Passo")) aud.PlayFootstep(false);
                        if (GUILayout.Button("Testar Gancho")) aud.PlayHookAttach(HookSide.Left);
                        if (GUILayout.Button("Testar Gás")) aud.PlayGasBurst();
                        if (GUILayout.Button("Testar Dash")) aud.PlayAirDash(2);
                        if (GUILayout.Button("Testar Pouso")) aud.PlayLanding(15f);
                        EditorGUILayout.EndHorizontal();
                        GUILayout.Space(4f);
                    }
                }
                else DrawMissingBox("ODMAudioFeedback não encontrado.", "Adicionar", () => AddMissingComponent<ODMAudioFeedback>(player));

                AnimationController anim = player.GetComponent<AnimationController>();
                if (anim != null) DrawObjectInspector("Animação (AnimationController)", anim);
                else DrawMissingBox("AnimationController não encontrado.", "Adicionar", () => AddMissingComponent<AnimationController>(player));
            }
            EditorGUILayout.EndFoldoutHeaderGroup();
        }

        private void DrawModulesTab(GameObject player)
        {
            EditorGUILayout.LabelField("Instalação Seletiva (4 sistemas essenciais)", EditorStyles.boldLabel);
            EditorGUILayout.BeginVertical("box");

            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Marcar Tudo", GUILayout.Width(110f))) SetAllModules(true);
            if (GUILayout.Button("Desmarcar Tudo", GUILayout.Width(120f))) SetAllModules(false);
            GUILayout.FlexibleSpace();
            EditorGUILayout.LabelField(player != null ? $"Player na cena: {player.name}" : "Player na cena: ainda não criado", EditorStyles.miniLabel);
            EditorGUILayout.EndHorizontal();

            GUILayout.Space(4f);
            modPlayerPrefab = DrawModuleRow(modPlayerPrefab, "Prefab Base do Player (ODM_Player + Vida + Câmera + HUD básico)", ODMStarterPrefabBuilder.CreatePrefab);
            modCharacterModelSwitcher = DrawModuleRow(modCharacterModelSwitcher, "Seletor de Modelo 3D no Inspector (CharacterModelSwitcher)", () => AddMissingComponent<CharacterModelSwitcher>(FindPlayerObject()));
            modArena = DrawModuleRow(modArena, "Arena Vertical de Treino (torres e arcos para testar ganchos)", ODMTestArenaBuilder.CreateArena);
            modTerrain = DrawModuleRow(modTerrain, "Terreno Infinito Procedural (Seed, Noise, Prefabs e Menu ESC)", () => ODMProceduralSetupBuilder.SetupProceduralTerrainInternal(false));
            modStartMenu = DrawModuleRow(modStartMenu, "Menu Inicial Simples (Jogar / Sair)", () => ODMStartMenuBuilder.SetupStartMenuInternal(false));

            EditorGUILayout.EndVertical();

            GUILayout.Space(8f);
            EditorGUILayout.BeginHorizontal();
            GUI.backgroundColor = new Color(0.28f, 0.85f, 0.56f);
            if (GUILayout.Button("Aplicar SOMENTE Selecionados", GUILayout.Height(36f)))
                ApplySelectedModules();
            GUI.backgroundColor = new Color(0.96f, 0.65f, 0.14f);
            if (GUILayout.Button("Configurar TUDO de Uma Vez (1 Clique)", GUILayout.Height(36f)))
            {
                ODMMasterSetupBuilder.SetupEverything();
                statusLog = "Configuração da base enxuta concluída!";
            }
            GUI.backgroundColor = Color.white;
            EditorGUILayout.EndHorizontal();

            GUILayout.Space(10f);
            EditorGUILayout.LabelField("Status dos Componentes na Cena", EditorStyles.boldLabel);
            EditorGUILayout.BeginVertical("box");
            DrawStatusLine("Player (ODMController)", player != null);
            DrawStatusLine("Sistema de Gás (ODMGasSystem)", player != null && player.GetComponent<ODMGasSystem>() != null);
            DrawStatusLine("Sistema de Vida (PlayerHealth)", player != null && player.GetComponent<PlayerHealth>() != null);
            DrawStatusLine("Movimento + 4 Air Dashes (PlayerMovement)", player != null && player.GetComponent<PlayerMovement>() != null);
            DrawStatusLine("Seletor de Modelo 3D (CharacterModelSwitcher)", player != null && player.GetComponent<CharacterModelSwitcher>() != null);
            DrawStatusLine("Linhas de Vento & VFX (ODMVFXController)", player != null && player.GetComponent<ODMVFXController>() != null);
            DrawStatusLine("Câmera 1P/3P (PlayerCamera)", Object.FindFirstObjectByType<PlayerCamera>() != null);
            DrawStatusLine("HUD Básico (ODMHUDController)", Object.FindFirstObjectByType<ODMHUDController>() != null);
            DrawStatusLine("Mira Central (CrosshairController)", Object.FindFirstObjectByType<CrosshairController>() != null);
            DrawStatusLine("Terreno Infinito (InfiniteTerrainManager)", Object.FindFirstObjectByType<InfiniteTerrainManager>() != null);
            DrawStatusLine("Menu Inicial (StartMenuController)", Object.FindFirstObjectByType<StartMenuController>() != null);
            DrawStatusLine("Menu de Pausa ESC (PauseMenuController)", Object.FindFirstObjectByType<PauseMenuController>() != null);
            EditorGUILayout.EndVertical();
        }

        private void DrawTerrainTab()
        {
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Adicionar / Reconfigurar Terreno Infinito", GUILayout.Height(28f)))
            {
                ODMProceduralSetupBuilder.SetupProceduralTerrainInternal(false);
                statusLog = "Terreno Infinito Procedural configurado!";
            }
            InfiniteTerrainManager mgr = Object.FindFirstObjectByType<InfiniteTerrainManager>();
            if (mgr != null && GUILayout.Button("Reconstruir Mundo na Cena", GUILayout.Height(28f)))
            {
                mgr.RebuildWorld();
                statusLog = "Terreno procedural reconstruído!";
            }
            EditorGUILayout.EndHorizontal();
            GUILayout.Space(6f);

            if (mgr == null)
            {
                DrawMissingBox("Terreno Infinito ainda não foi adicionado.", "Instalar Terreno Infinito", () => ODMProceduralSetupBuilder.SetupProceduralTerrainInternal(false));
                return;
            }
            DrawObjectInspector("Gerenciador de Chunks (InfiniteTerrainManager)", mgr);
            if (mgr.Config != null)
                DrawObjectInspector("Configurações: Seed, Noise, Prefabs & Texturas (ProceduralTerrainConfig)", mgr.Config);
        }

        private void DrawMenusTab()
        {
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Adicionar Menu Inicial", GUILayout.Height(28f)))
            {
                ODMStartMenuBuilder.SetupStartMenuInternal(false);
                statusLog = "Menu Inicial adicionado!";
            }
            if (GUILayout.Button("Adicionar Arena de Treino", GUILayout.Height(28f)))
            {
                ODMTestArenaBuilder.CreateArena();
                statusLog = "Arena de Treino criada!";
            }
            EditorGUILayout.EndHorizontal();
            GUILayout.Space(6f);

            DrawObjectInspector("Menu Inicial (StartMenuController)", Object.FindFirstObjectByType<StartMenuController>());
            DrawObjectInspector("Menu de Pausa & Configurações ESC (PauseMenuController)", Object.FindFirstObjectByType<PauseMenuController>());
            DrawObjectInspector("HUD Principal (ODMHUDController)", Object.FindFirstObjectByType<ODMHUDController>());
            DrawObjectInspector("Mira Central (CrosshairController)", Object.FindFirstObjectByType<CrosshairController>());
        }

        private void CreateOrEnsureCompletePlayer()
        {
            ODMStarterPrefabBuilder.CreatePrefabInternal(false);
            GameObject player = FindPlayerObject();
            if (player == null)
            {
                GameObject prefab = AssetDatabase.LoadAssetAtPath<GameObject>("Assets/ODMStarter/Prefabs/ODM_Player.prefab");
                if (prefab != null)
                {
                    player = (GameObject)PrefabUtility.InstantiatePrefab(prefab);
                    player.name = "ODM_Player";
                    player.transform.position = new Vector3(0f, 1.5f, 0f);
                    Undo.RegisterCreatedObjectUndo(player, "Instantiate ODM_Player");
                }
            }
            if (player != null)
            {
                EnsureMissingPlayerComponents(player);
                Camera mainCam = player.GetComponentInChildren<Camera>(true);
                if (mainCam == null) mainCam = Camera.main;
                ODMStarterPrefabBuilder.EnsureScenePostProcessing(mainCam);
                EditorSceneManager.MarkSceneDirty(player.scene);
                Selection.activeGameObject = player;
                statusLog = "Player Completo pronto (Câmera 1P/3P, Vida, HUD, 4 Air Dashes, Vento e URP)!";
            }
        }

        private void EnsureMissingPlayerComponents(GameObject player)
        {
            if (player == null) return;
            AddIfMissing<ODMInputReader>(player);
            AddIfMissing<PlayerMovement>(player);
            AddIfMissing<ODMGasSystem>(player);
            AddIfMissing<ODMController>(player);
            AddIfMissing<PlayerHealth>(player);
            AddIfMissing<AnimationController>(player);
            AddIfMissing<ODMAudioFeedback>(player);
            AddIfMissing<ODMVFXController>(player);
            AddIfMissing<CharacterModelSwitcher>(player);
            EditorSceneManager.MarkSceneDirty(player.scene);
            statusLog = "Componentes essenciais do ODM_Player verificados e garantidos!";
        }

        private void AddMissingComponent<T>(GameObject player) where T : Component
        {
            if (player == null)
            {
                statusLog = "Crie ou coloque o ODM_Player na cena primeiro.";
                return;
            }
            if (player.GetComponent<T>() == null)
            {
                Undo.AddComponent<T>(player);
                EditorSceneManager.MarkSceneDirty(player.scene);
                statusLog = $"{typeof(T).Name} adicionado ao ODM_Player!";
            }
            else
            {
                statusLog = $"{typeof(T).Name} já está instalado no ODM_Player.";
            }
            Selection.activeGameObject = player;
        }

        private static void AddIfMissing<T>(GameObject go) where T : Component
        {
            if (go.GetComponent<T>() == null)
                Undo.AddComponent<T>(go);
        }

        private void SetAllPlayerFolds(bool expanded)
        {
            foldModel = expanded;
            foldMovement = expanded;
            foldInput = expanded;
            foldODM = expanded;
            foldGas = expanded;
            foldCamera = expanded;
            foldHealth = expanded;
            foldHUD = expanded;
            foldVFXAudio = expanded;
        }

        private void SetAllModules(bool state)
        {
            modPlayerPrefab = state;
            modCharacterModelSwitcher = state;
            modArena = state;
            modTerrain = state;
            modStartMenu = state;
        }

        private bool DrawModuleRow(bool value, string label, System.Action runOnlyThis)
        {
            EditorGUILayout.BeginHorizontal();
            bool next = EditorGUILayout.ToggleLeft(label, value);
            if (GUILayout.Button("Adicionar Só Este", GUILayout.Width(130f)))
            {
                runOnlyThis?.Invoke();
                AssetDatabase.SaveAssets();
                AssetDatabase.Refresh();
                statusLog = $"Executado módulo individual: {label}";
            }
            EditorGUILayout.EndHorizontal();
            return next;
        }

        private void ApplySelectedModules()
        {
            int count = 0;
            if (modPlayerPrefab) { ODMStarterPrefabBuilder.CreatePrefabInternal(false); count++; }
            if (modCharacterModelSwitcher) { AddMissingComponent<CharacterModelSwitcher>(FindPlayerObject()); count++; }
            if (modArena) { ODMTestArenaBuilder.CreateArena(); count++; }
            if (modTerrain) { ODMProceduralSetupBuilder.SetupProceduralTerrainInternal(false); count++; }
            if (modStartMenu) { ODMStartMenuBuilder.SetupStartMenuInternal(false); count++; }

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            statusLog = count > 0
                ? $"Concluído! {count} módulo(s) aplicado(s)."
                : "Nenhum módulo marcado.";
        }

        private static GameObject FindPlayerObject()
        {
            if (Selection.activeGameObject != null && Selection.activeGameObject.GetComponent<ODMController>() != null)
                return Selection.activeGameObject;
            ODMController odm = Object.FindFirstObjectByType<ODMController>();
            return odm != null ? odm.gameObject : null;
        }

        private static void DrawStatusLine(string label, bool installed)
        {
            EditorGUILayout.BeginHorizontal();
            GUIStyle st = new GUIStyle(EditorStyles.label);
            st.normal.textColor = installed ? new Color(0.28f, 0.85f, 0.56f) : new Color(0.95f, 0.52f, 0.35f);
            GUILayout.Label(installed ? "[OK]" : "[--]", st, GUILayout.Width(36f));
            EditorGUILayout.LabelField(label);
            EditorGUILayout.EndHorizontal();
        }

        private static void DrawMissingBox(string msg, string btnLabel, System.Action onClick)
        {
            EditorGUILayout.BeginVertical("box");
            EditorGUILayout.HelpBox(msg, MessageType.Info);
            if (GUILayout.Button(btnLabel, GUILayout.Height(26f)))
                onClick?.Invoke();
            EditorGUILayout.EndVertical();
        }

        private static void DrawObjectInspector(string title, Object targetObj)
        {
            if (targetObj == null) return;
            EditorGUILayout.BeginVertical("box");
            EditorGUILayout.BeginHorizontal();
            EditorGUILayout.LabelField(title, EditorStyles.boldLabel);
            if (GUILayout.Button("Ping", GUILayout.Width(50f)))
                EditorGUIUtility.PingObject(targetObj);
            EditorGUILayout.EndHorizontal();

            SerializedObject so = new SerializedObject(targetObj);
            so.Update();
            SerializedProperty prop = so.GetIterator();
            bool enterChildren = true;
            while (prop.NextVisible(enterChildren))
            {
                enterChildren = false;
                if (prop.name == "m_Script") continue;
                EditorGUILayout.PropertyField(prop, true);
            }
            if (so.ApplyModifiedProperties())
            {
                EditorUtility.SetDirty(targetObj);
                if (targetObj is Component comp && comp.gameObject.scene.IsValid())
                    EditorSceneManager.MarkSceneDirty(comp.gameObject.scene);
            }
            EditorGUILayout.EndVertical();
            GUILayout.Space(4f);
        }
    }
}
#endif
`,
  },
];
