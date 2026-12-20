export type ODMSoundSlot =
  | 'footstep'
  | 'hookFire'
  | 'hookAttach'
  | 'hookRelease'
  | 'gasBurst'
  | 'gasLoop'
  | 'airDash'
  | 'jump'
  | 'landing'
  | 'windLoop';

export const ODM_SOUND_SLOT_LABELS: Record<ODMSoundSlot, string> = {
  footstep: 'Passos',
  hookFire: 'Disparo do Gancho',
  hookAttach: 'Gancho Preso na Parede',
  hookRelease: 'Soltar Gancho',
  gasBurst: 'Rajada de Gás',
  gasLoop: 'Gás Contínuo (Shift)',
  airDash: 'Air Dash (Espaço no ar)',
  jump: 'Pulo',
  landing: 'Aterrissagem / Pouso',
  windLoop: 'Vento Contínuo',
};

export class ODMAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterLP: BiquadFilterNode | null = null;

  private whiteBuffer: AudioBuffer | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;

  private windSrc: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  private gasLoopSrc: AudioBufferSourceNode | null = null;
  private gasLoopGain: GainNode | null = null;
  private gasLoopFilter: BiquadFilterNode | null = null;

  private customBuffers = new Map<ODMSoundSlot, AudioBuffer>();
  private customNames = new Map<ODMSoundSlot, string>();

  private enabled = true;
  private initialized = false;
  private stepToggle = false;
  private lastAttachTime = 0;

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.initialized = true;

    // Gentle master bus: soft lowpass ceiling eliminates harsh shrillness + compressor prevents clipping.
    this.masterLP = this.ctx.createBiquadFilter();
    this.masterLP.type = 'lowpass';
    this.masterLP.frequency.value = 5400;
    this.masterLP.Q.value = 0.55;

    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.14;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.enabled ? 0.92 : 0;

    this.masterLP.connect(compressor);
    compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.buildNoiseBuffers();
    this.startAmbientLoops();
  }

  private buildNoiseBuffers() {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const length = sr * 3;

    // 1. White noise (used sparingly for crisp tiny mechanical ticks)
    this.whiteBuffer = this.ctx.createBuffer(1, length, sr);
    const white = this.whiteBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      white[i] = Math.random() * 2 - 1;
    }

    // 2. Pink noise (Paul Kellet filter — smooth, organic air, stone, footsteps & pressurized gas)
    this.pinkBuffer = this.ctx.createBuffer(1, length, sr);
    const pink = this.pinkBuffer.getChannelData(0);
    let b0 = 0; let b1 = 0; let b2 = 0; let b3 = 0; let b4 = 0; let b5 = 0; let b6 = 0;
    for (let i = 0; i < length; i++) {
      const w = white[i];
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pink[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.095;
      b6 = w * 0.115926;
    }

    // 3. Brown noise (warm low-end wind rush & deep boot impacts)
    this.brownBuffer = this.ctx.createBuffer(1, length, sr);
    const brown = this.brownBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      lastOut = (lastOut + 0.025 * white[i]) / 1.025;
      brown[i] = Math.max(-1, Math.min(1, lastOut * 2.8));
    }
  }

  private startAmbientLoops() {
    if (!this.ctx || !this.masterLP || !this.brownBuffer || !this.pinkBuffer) return;

    // Warm wind bed (brown noise lowpassed — cinematic, never tiring)
    if (this.windSrc) {
      try { this.windSrc.stop(); } catch { /* ignore */ }
    }
    this.windSrc = this.ctx.createBufferSource();
    this.windSrc.buffer = this.customBuffers.get('windLoop') ?? this.brownBuffer;
    this.windSrc.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 180;
    this.windFilter.Q.value = 0.65;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    this.windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterLP);
    this.windSrc.start();

    // Continuous pressurized gas hiss loop (activates smoothly while holding Shift boost)
    if (this.gasLoopSrc) {
      try { this.gasLoopSrc.stop(); } catch { /* ignore */ }
    }
    this.gasLoopSrc = this.ctx.createBufferSource();
    this.gasLoopSrc.buffer = this.customBuffers.get('gasLoop') ?? this.pinkBuffer;
    this.gasLoopSrc.loop = true;

    this.gasLoopFilter = this.ctx.createBiquadFilter();
    this.gasLoopFilter.type = 'bandpass';
    this.gasLoopFilter.frequency.value = 920;
    this.gasLoopFilter.Q.value = 0.72;

    this.gasLoopGain = this.ctx.createGain();
    this.gasLoopGain.gain.value = 0;

    this.gasLoopSrc.connect(this.gasLoopFilter);
    this.gasLoopFilter.connect(this.gasLoopGain);
    this.gasLoopGain.connect(this.masterLP);
    this.gasLoopSrc.start();
  }

  public async loadCustomSound(slot: ODMSoundSlot, file: File): Promise<string> {
    this.unlock();
    if (!this.ctx) throw new Error('AudioContext indisponível');
    const arrayBuf = await file.arrayBuffer();
    const decoded = await this.ctx.decodeAudioData(arrayBuf.slice(0));
    this.customBuffers.set(slot, decoded);
    this.customNames.set(slot, file.name);
    if (slot === 'windLoop' || slot === 'gasLoop') {
      this.startAmbientLoops();
    }
    return file.name;
  }

  public clearCustomSound(slot: ODMSoundSlot) {
    this.customBuffers.delete(slot);
    this.customNames.delete(slot);
    if (slot === 'windLoop' || slot === 'gasLoop') {
      this.startAmbientLoops();
    }
  }

  public getCustomSoundNames(): Partial<Record<ODMSoundSlot, string>> {
    const out: Partial<Record<ODMSoundSlot, string>> = {};
    this.customNames.forEach((name, slot) => {
      out[slot] = name;
    });
    return out;
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.92 : 0, t, 0.04);
    }
    if (!enabled && this.windGain && this.gasLoopGain) {
      this.windGain.gain.setTargetAtTime(0, t, 0.06);
      this.gasLoopGain.gain.setTargetAtTime(0, t, 0.06);
    }
  }

  private playCustomBuffer(
    slot: ODMSoundSlot,
    volume: number,
    playbackRate = 1,
    pan = 0,
  ): boolean {
    const buf = this.customBuffers.get(slot);
    if (!buf || !this.ctx || !this.masterLP) return false;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.5, Math.min(2, playbackRate));

    const gain = this.ctx.createGain();
    gain.gain.value = volume;

    if (typeof this.ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      src.connect(gain);
      gain.connect(panner);
      panner.connect(this.masterLP);
    } else {
      src.connect(gain);
      gain.connect(this.masterLP);
    }
    src.start(now);
    return true;
  }

  private connectPanned(node: AudioNode, pan: number) {
    if (!this.ctx || !this.masterLP) return;
    if (typeof this.ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      panner.connect(this.masterLP);
    } else {
      node.connect(this.masterLP);
    }
  }

  public updateWind(speedMs: number, boosting: boolean) {
    if (!this.ctx || !this.windGain || !this.windFilter || !this.gasLoopGain || !this.gasLoopFilter) return;
    const now = this.ctx.currentTime;
    if (!this.enabled) {
      this.windGain.gain.setTargetAtTime(0, now, 0.07);
      this.gasLoopGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const customWind = this.customBuffers.has('windLoop');
    const ratio = Math.min(1, Math.max(0, (speedMs - 5) / 42));
    const windGainTarget = ratio * (customWind ? 0.36 : 0.19) + (boosting ? 0.05 : 0);
    const windFreqTarget = customWind ? 4600 : 175 + ratio * 390 + (boosting ? 140 : 0);
    this.windGain.gain.setTargetAtTime(windGainTarget, now, 0.08);
    this.windFilter.frequency.setTargetAtTime(windFreqTarget, now, 0.08);

    const customGasLoop = this.customBuffers.has('gasLoop');
    const gasGainTarget = boosting ? (customGasLoop ? 0.34 : 0.13) : 0;
    const gasFreqTarget = customGasLoop ? 4800 : 880 + ratio * 360;
    this.gasLoopGain.gain.setTargetAtTime(gasGainTarget, now, boosting ? 0.05 : 0.11);
    this.gasLoopFilter.frequency.setTargetAtTime(gasFreqTarget, now, 0.07);
  }

  /** Soft, grounded boot footsteps with alternating heel/toe tone and gritty sole scuff. */
  public playFootstep(sprinting: boolean) {
    if (!this.enabled || !this.ctx || !this.pinkBuffer || !this.brownBuffer) return;
    this.stepToggle = !this.stepToggle;
    const jitter = 0.92 + Math.random() * 0.16;
    const volScale = sprinting ? 1.0 : 0.68;
    const pan = this.stepToggle ? -0.09 : 0.09;

    if (this.playCustomBuffer('footstep', 0.48 * volScale, jitter, pan)) return;

    const now = this.ctx.currentTime;
    const offset = Math.random() * 1.4;

    // 1. Dull leather boot heel thud
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    const baseHz = (this.stepToggle ? 92 : 84) * jitter;
    thud.frequency.setValueAtTime(baseHz * 1.25, now);
    thud.frequency.exponentialRampToValueAtTime(38, now + 0.065);

    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.001, now);
    tGain.gain.linearRampToValueAtTime(0.11 * volScale, now + 0.006);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    thud.connect(tGain);
    this.connectPanned(tGain, pan);
    thud.start(now);
    thud.stop(now + 0.09);

    // 2. Subtle grit/sole scuff on stone or grass
    const grit = this.ctx.createBufferSource();
    grit.buffer = this.pinkBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((sprinting ? 860 : 680) * jitter, now);
    bp.Q.value = 1.0;

    const gGain = this.ctx.createGain();
    gGain.gain.setValueAtTime(0.001, now);
    gGain.gain.linearRampToValueAtTime(0.09 * volScale, now + 0.012);
    gGain.gain.exponentialRampToValueAtTime(0.001, now + (sprinting ? 0.095 : 0.115));

    grit.connect(bp);
    bp.connect(gGain);
    this.connectPanned(gGain, pan);
    grit.start(now, offset, 0.13);
  }

  /** Tight mechanical trigger snap + muffled pneumatic wire launch (no harsh ping). */
  public playHookFire(side: 'left' | 'right') {
    if (!this.enabled || !this.ctx || !this.pinkBuffer) return;
    const pan = side === 'left' ? -0.26 : 0.26;
    const jitter = 0.94 + Math.random() * 0.12;

    if (this.playCustomBuffer('hookFire', 0.55, jitter, pan)) return;

    const now = this.ctx.currentTime;
    const offset = Math.random() * 1.4;

    // 1. Wire zip rush (bandpass pink noise sweeping smoothly downward)
    const zip = this.ctx.createBufferSource();
    zip.buffer = this.pinkBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((side === 'left' ? 1480 : 1620) * jitter, now);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.085);
    bp.Q.value = 1.25;

    const zGain = this.ctx.createGain();
    zGain.gain.setValueAtTime(0.001, now);
    zGain.gain.linearRampToValueAtTime(0.18, now + 0.007);
    zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    zip.connect(bp);
    bp.connect(zGain);
    this.connectPanned(zGain, pan);
    zip.start(now, offset, 0.11);

    // 2. Soft low pneumatic kick from hip launcher
    const kick = this.ctx.createOscillator();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(165 * jitter, now);
    kick.frequency.exponentialRampToValueAtTime(58, now + 0.048);

    const kGain = this.ctx.createGain();
    kGain.gain.setValueAtTime(0.12, now);
    kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    kick.connect(kGain);
    this.connectPanned(kGain, pan);
    kick.start(now);
    kick.stop(now + 0.06);
  }

  /** Heavy, dry stone/masonry anchor bite — completely eliminates the annoying high-pitched metallic beep. */
  public playHookAttach(side: 'left' | 'right') {
    if (!this.enabled || !this.ctx || !this.pinkBuffer) return;
    const now = this.ctx.currentTime;
    if (now - this.lastAttachTime < 0.04) return;
    this.lastAttachTime = now;

    const pan = side === 'left' ? -0.32 : 0.32;
    const jitter = 0.9 + Math.random() * 0.2;

    if (this.playCustomBuffer('hookAttach', 0.6, jitter, pan)) return;

    const offset = Math.random() * 1.4;

    // 1. Solid masonry/wood impact thump (low & short, feels weighty)
    const body = this.ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime((side === 'left' ? 124 : 138) * jitter, now);
    body.frequency.exponentialRampToValueAtTime(44, now + 0.065);

    const bGain = this.ctx.createGain();
    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.linearRampToValueAtTime(0.24, now + 0.004);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    body.connect(bGain);
    this.connectPanned(bGain, pan);
    body.start(now);
    body.stop(now + 0.09);

    // 2. Concrete/stone chip crunch (warm low-passed pink noise)
    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.pinkBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(980 * jitter, now);
    lp.frequency.exponentialRampToValueAtTime(290, now + 0.062);
    lp.Q.value = 0.8;

    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.001, now);
    cGain.gain.linearRampToValueAtTime(0.28, now + 0.004);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.072);

    crunch.connect(lp);
    lp.connect(cGain);
    this.connectPanned(cGain, pan);
    crunch.start(now, offset, 0.085);

    // 3. Subtle damped mechanical clamp click (mid-low, NOT piercing!)
    const latch = this.ctx.createBufferSource();
    latch.buffer = this.pinkBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(580 * jitter, now + 0.01);
    bp.Q.value = 2.1;

    const lGain = this.ctx.createGain();
    lGain.gain.setValueAtTime(0.001, now + 0.01);
    lGain.gain.linearRampToValueAtTime(0.11, now + 0.014);
    lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);

    latch.connect(bp);
    bp.connect(lGain);
    this.connectPanned(lGain, pan);
    latch.start(now + 0.01, (offset + 0.7) % 1.5, 0.04);
  }

  /** Soft muffled cable release / winch retract click. */
  public playHookRelease(side: 'left' | 'right') {
    if (!this.enabled || !this.ctx || !this.pinkBuffer) return;
    const pan = side === 'left' ? -0.22 : 0.22;
    const jitter = 0.92 + Math.random() * 0.16;

    if (this.playCustomBuffer('hookRelease', 0.34, jitter, pan)) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(840 * jitter, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.045);
    bp.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);

    src.connect(bp);
    bp.connect(gain);
    this.connectPanned(gain, pan);
    src.start(now, Math.random() * 1.4, 0.06);
  }

  /** Layered pressurized CO2 gas burst (valve pop + shaped pink hiss + subtle chest punch). */
  public playGasBurst(intensity = 1) {
    if (!this.enabled || !this.ctx || !this.pinkBuffer) return;
    const clamped = Math.max(0.35, Math.min(1.25, intensity));
    const jitter = 0.94 + Math.random() * 0.12;

    if (this.playCustomBuffer('gasBurst', 0.58 * clamped, jitter, 0)) return;

    const now = this.ctx.currentTime;
    const offset = Math.random() * 1.3;

    // 1. Main pressurized hiss (warm pink noise — NO raw white static)
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.pinkBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1180 * jitter, now);
    bp.frequency.exponentialRampToValueAtTime(360, now + 0.24);
    bp.Q.value = 0.68;

    const hGain = this.ctx.createGain();
    hGain.gain.setValueAtTime(0.001, now);
    hGain.gain.linearRampToValueAtTime(0.3 * clamped, now + 0.018);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

    hiss.connect(bp);
    bp.connect(hGain);
    this.connectPanned(hGain, 0);
    hiss.start(now, offset, 0.29);

    // 2. Soft low pressure pop
    const pop = this.ctx.createOscillator();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(98 * jitter, now);
    pop.frequency.exponentialRampToValueAtTime(42, now + 0.09);

    const pGain = this.ctx.createGain();
    pGain.gain.setValueAtTime(0.14 * clamped, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    pop.connect(pGain);
    this.connectPanned(pGain, 0);
    pop.start(now);
    pop.stop(now + 0.12);
  }

  /** Crisp ascending short gas puff for chaining up to 4 mid-air dashes. */
  public playAirDash(dashNumber = 1) {
    if (!this.enabled || !this.ctx || !this.pinkBuffer) return;
    const stepPitch = 1 + Math.max(0, Math.min(4, dashNumber - 1)) * 0.055;

    if (this.playCustomBuffer('airDash', 0.56, stepPitch, 0)) return;

    const now = this.ctx.currentTime;
    const offset = Math.random() * 1.4;

    const jet = this.ctx.createBufferSource();
    jet.buffer = this.pinkBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1020 * stepPitch, now);
    bp.frequency.exponentialRampToValueAtTime(460 * stepPitch, now + 0.16);
    bp.Q.value = 0.85;

    const jGain = this.ctx.createGain();
    jGain.gain.setValueAtTime(0.001, now);
    jGain.gain.linearRampToValueAtTime(0.28, now + 0.012);
    jGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    jet.connect(bp);
    bp.connect(jGain);
    this.connectPanned(jGain, 0);
    jet.start(now, offset, 0.21);

    const punch = this.ctx.createOscillator();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(118 * stepPitch, now);
    punch.frequency.exponentialRampToValueAtTime(48, now + 0.08);

    const pGain = this.ctx.createGain();
    pGain.gain.setValueAtTime(0.15, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    punch.connect(pGain);
    this.connectPanned(pGain, 0);
    punch.start(now);
    punch.stop(now + 0.1);
  }

  /** Grounded boot push-off + light cloth rustle (no cartoonish sine blip). */
  public playJump() {
    if (!this.enabled || !this.ctx || !this.pinkBuffer) return;
    const jitter = 0.94 + Math.random() * 0.12;
    if (this.playCustomBuffer('jump', 0.42, jitter, 0)) return;

    const now = this.ctx.currentTime;
    const rustle = this.ctx.createBufferSource();
    rustle.buffer = this.pinkBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480 * jitter, now);
    bp.frequency.exponentialRampToValueAtTime(760 * jitter, now + 0.09);
    bp.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    rustle.connect(bp);
    bp.connect(gain);
    this.connectPanned(gain, 0);
    rustle.start(now, Math.random() * 1.4, 0.12);

    const push = this.ctx.createOscillator();
    push.type = 'sine';
    push.frequency.setValueAtTime(95 * jitter, now);
    push.frequency.exponentialRampToValueAtTime(52, now + 0.065);

    const pGain = this.ctx.createGain();
    pGain.gain.setValueAtTime(0.09, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    push.connect(pGain);
    this.connectPanned(pGain, 0);
    push.start(now);
    push.stop(now + 0.08);
  }

  /** Velocity-scaled dull landing boot thud + subtle gravel scatter. */
  public playLanding(impactSpeed: number) {
    if (!this.enabled || !this.ctx || !this.pinkBuffer) return;
    const intensity = Math.max(0.2, Math.min(1, impactSpeed / 22));
    const jitter = 0.92 + Math.random() * 0.16;

    if (this.playCustomBuffer('landing', 0.62 * intensity, jitter, 0)) return;

    const now = this.ctx.currentTime;
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(102 * jitter, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.1);

    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.001, now);
    tGain.gain.linearRampToValueAtTime(0.26 * intensity, now + 0.005);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);

    thud.connect(tGain);
    this.connectPanned(tGain, 0);
    thud.start(now);
    thud.stop(now + 0.13);

    const grit = this.ctx.createBufferSource();
    grit.buffer = this.pinkBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(760 * jitter, now);
    lp.frequency.exponentialRampToValueAtTime(220, now + 0.11);

    const gGain = this.ctx.createGain();
    gGain.gain.setValueAtTime(0.001, now);
    gGain.gain.linearRampToValueAtTime(0.22 * intensity, now + 0.008);
    gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    grit.connect(lp);
    lp.connect(gGain);
    this.connectPanned(gGain, 0);
    grit.start(now, Math.random() * 1.4, 0.15);
  }

  public previewSlot(slot: ODMSoundSlot) {
    this.unlock();
    const prev = this.enabled;
    this.enabled = true;
    switch (slot) {
      case 'footstep': this.playFootstep(false); break;
      case 'hookFire': this.playHookFire('left'); break;
      case 'hookAttach': this.playHookAttach('right'); break;
      case 'hookRelease': this.playHookRelease('left'); break;
      case 'gasBurst': this.playGasBurst(1); break;
      case 'airDash': this.playAirDash(2); break;
      case 'jump': this.playJump(); break;
      case 'landing': this.playLanding(16); break;
      case 'gasLoop': this.playCustomBuffer('gasLoop', 0.4, 1, 0); break;
      case 'windLoop': this.playCustomBuffer('windLoop', 0.4, 1, 0); break;
    }
    this.enabled = prev;
  }

  public dispose() {
    try { this.windSrc?.stop(); } catch { /* ignore */ }
    try { this.gasLoopSrc?.stop(); } catch { /* ignore */ }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
