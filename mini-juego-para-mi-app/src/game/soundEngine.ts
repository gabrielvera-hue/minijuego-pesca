import type { HitGrade } from './constants.ts';

const SOUND_KEY = 'daily_fishing_sound_enabled';
const VIBRATION_KEY = 'daily_fishing_vibration_enabled';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private oceanGain: GainNode | null = null;
  private oceanSource: AudioBufferSourceNode | null = null;
  private soundEnabled = true;
  private vibrationEnabled = true;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const s = window.localStorage.getItem(SOUND_KEY);
        const v = window.localStorage.getItem(VIBRATION_KEY);
        if (s !== null) this.soundEnabled = s === 'true';
        if (v !== null) this.vibrationEnabled = v === 'true';
      } catch {
        // Ignore storage errors
      }
    }
  }

  public isSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  public isVibrationEnabled(): boolean {
    return this.vibrationEnabled;
  }

  public setSoundEnabled(enabled: boolean): void {
    this.soundEnabled = enabled;
    try {
      window.localStorage.setItem(SOUND_KEY, String(enabled));
    } catch {
      // Ignore
    }
    if (this.oceanGain && this.ctx) {
      this.oceanGain.gain.setTargetAtTime(enabled ? 0.045 : 0, this.ctx.currentTime, 0.2);
    }
    if (enabled) {
      this.ensureContext();
      this.startOceanAmbience();
    }
  }

  public setVibrationEnabled(enabled: boolean): void {
    this.vibrationEnabled = enabled;
    try {
      window.localStorage.setItem(VIBRATION_KEY, String(enabled));
    } catch {
      // Ignore
    }
  }

  public unlock(): void {
    this.ensureContext();
    if (this.soundEnabled) {
      this.startOceanAmbience();
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public startOceanAmbience(): void {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || this.oceanSource) return;

    // Gentle looping soft filtered noise modulated like ocean swells
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.025 * white) / 1.025;
      lastOut = data[i];
      data[i] *= 2.8;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;

    // LFO gently swells wave frequency
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    const gain = ctx.createGain();
    gain.gain.value = this.soundEnabled ? 0.045 : 0;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.oceanSource = source;
    this.oceanGain = gain;
  }

  public vibrate(pattern: number | number[]): void {
    if (!this.vibrationEnabled || typeof navigator === 'undefined') return;
    if (typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore unsupported environments
      }
    }
  }

  public playCountdown(step: number): void {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const freq = step === 0 ? 784 : 440 + (3 - step) * 45;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(step === 0 ? 0.22 : 0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (step === 0 ? 0.34 : 0.18));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (step === 0 ? 0.36 : 0.2));
    this.vibrate(step === 0 ? [25, 30, 45] : 18);
  }

  public playHit(grade: HitGrade, comboCount: number): void {
    if (grade === 'PERFECTO') {
      this.playToneBurst([587.33, 880, 1174.66 + Math.min(comboCount, 5) * 65], 'triangle', 0.26, 0.16);
      if (comboCount >= 2) {
        // Sparkling combo chime harmonic
        this.playToneBurst([1318.5 + comboCount * 85], 'sine', 0.28, 0.1, 0.07);
      }
      this.vibrate([22, 18, 30]);
    } else if (grade === 'EXCELENTE') {
      this.playToneBurst([523.25, 659.25], 'triangle', 0.2, 0.14);
      this.vibrate(20);
    } else if (grade === 'BUENO') {
      this.playToneBurst([440, 523.25], 'sine', 0.15, 0.12);
      this.vibrate(12);
    } else {
      this.playMiss();
    }
  }

  public playMiss(): void {
    if (this.soundEnabled) {
      const ctx = this.ensureContext();
      if (ctx) {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(195, now);
        osc.frequency.exponentialRampToValueAtTime(92, now + 0.24);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 520;

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.28);
      }
    }
    this.vibrate([45, 30, 45]);
  }

  public playLifeLost(): void {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.3);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  private noiseBufferCache: AudioBuffer | null = null;

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBufferCache && this.noiseBufferCache.sampleRate === ctx.sampleRate) {
      return this.noiseBufferCache;
    }
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Pink-weighted natural noise for water, mist, and animal breath
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    this.noiseBufferCache = buf;
    return buf;
  }

  /**
   * Realistic animal breach splash + heavy tail thump + rising bubbles (Giant Fish)
   */
  private playFishBreachSplash(ctx: AudioContext, intensity = 1): void {
    const now = ctx.currentTime;
    const noiseBuf = this.getNoiseBuffer(ctx);

    // 1. Sub-bass body breach thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(118, now);
    thump.frequency.exponentialRampToValueAtTime(36, now + 0.28);
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.28 * intensity, now + 0.015);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    thump.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.34);

    // 2. Crisp ocean splash crash sweeping down
    const splash = ctx.createBufferSource();
    splash.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.exponentialRampToValueAtTime(380, now + 0.68);

    const splashGain = ctx.createGain();
    splashGain.gain.setValueAtTime(0.001, now);
    splashGain.gain.exponentialRampToValueAtTime(0.32 * intensity, now + 0.025);
    splashGain.gain.exponentialRampToValueAtTime(0.08 * intensity, now + 0.22);
    splashGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    splash.connect(bp);
    bp.connect(splashGain);
    splashGain.connect(ctx.destination);
    splash.start(now);
    splash.stop(now + 0.74);

    // 3. Cascading water bubbles & droplets rising after the leap
    const bubbleCount = Math.round(9 * intensity);
    for (let i = 0; i < bubbleCount; i++) {
      const start = now + 0.12 + i * 0.058 + Math.random() * 0.03;
      const f0 = 360 + Math.random() * 520;
      const bOsc = ctx.createOscillator();
      const bGain = ctx.createGain();
      bOsc.type = 'sine';
      bOsc.frequency.setValueAtTime(f0, start);
      bOsc.frequency.exponentialRampToValueAtTime(f0 * 1.65, start + 0.065);
      bGain.gain.setValueAtTime(0.001, start);
      bGain.gain.exponentialRampToValueAtTime(0.075 * intensity, start + 0.01);
      bGain.gain.exponentialRampToValueAtTime(0.001, start + 0.075);
      bOsc.connect(bGain);
      bGain.connect(ctx.destination);
      bOsc.start(start);
      bOsc.stop(start + 0.085);
    }
  }

  /**
   * Realistic throaty Sea Lion Bark ("AORF! AORF! AORF!") via dual formant synthesis
   */
  private playSingleSeaLionBark(
    ctx: AudioContext,
    startTime: number,
    basePitch: number,
    duration: number,
    volume: number,
  ): void {
    // Glottal raspy vocal fold source (sawtooth + sub pulse)
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(basePitch * 1.18, startTime);
    osc1.frequency.exponentialRampToValueAtTime(basePitch, startTime + duration * 0.35);
    osc1.frequency.exponentialRampToValueAtTime(basePitch * 0.68, startTime + duration);

    // Throat grit vibrato
    const grit = ctx.createOscillator();
    const gritGain = ctx.createGain();
    grit.frequency.value = 34 + Math.random() * 8;
    gritGain.gain.value = 14;
    grit.connect(gritGain);
    gritGain.connect(osc1.frequency);

    // Breath air rasp blended softly into the bark
    const breath = ctx.createBufferSource();
    breath.buffer = this.getNoiseBuffer(ctx);
    const breathGain = ctx.createGain();
    breathGain.gain.setValueAtTime(0.22, startTime);

    const mix = ctx.createGain();
    mix.gain.value = 1;

    osc1.connect(mix);
    breath.connect(breathGain);
    breathGain.connect(mix);

    // Dual vocal-tract formants (gives authentic "AORF / ARRK" seal quality)
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 2.8;
    f1.frequency.setValueAtTime(420, startTime);
    f1.frequency.exponentialRampToValueAtTime(640, startTime + duration * 0.28);
    f1.frequency.exponentialRampToValueAtTime(340, startTime + duration);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 3.5;
    f2.frequency.setValueAtTime(1020, startTime);
    f2.frequency.exponentialRampToValueAtTime(1320, startTime + duration * 0.3);
    f2.frequency.exponentialRampToValueAtTime(760, startTime + duration);

    const g1 = ctx.createGain();
    g1.gain.value = 0.78;
    const g2 = ctx.createGain();
    g2.gain.value = 0.36;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, startTime);
    env.gain.exponentialRampToValueAtTime(volume, startTime + 0.028);
    env.gain.setValueAtTime(volume * 0.9, startTime + duration * 0.48);
    env.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    mix.connect(f1);
    mix.connect(f2);
    f1.connect(g1);
    f2.connect(g2);
    g1.connect(env);
    g2.connect(env);
    env.connect(ctx.destination);

    osc1.start(startTime);
    grit.start(startTime);
    breath.start(startTime);
    osc1.stop(startTime + duration + 0.03);
    grit.stop(startTime + duration + 0.03);
    breath.stop(startTime + duration + 0.03);
  }

  private playSeaLionCall(ctx: AudioContext, barks = 3, volume = 0.38): void {
    const now = ctx.currentTime;
    // Slight splash as the sea lion pokes its head up
    this.playFishBreachSplash(ctx, 0.45);
    for (let i = 0; i < barks; i++) {
      const pitch = 178 + (i === 1 ? 18 : i === 2 ? -8 : 0);
      const dur = 0.21 + (i === barks - 1 ? 0.06 : 0);
      this.playSingleSeaLionBark(ctx, now + 0.06 + i * 0.27, pitch, dur, volume);
    }
  }

  /**
   * Deep Final Boss Brass/Sub-Bass Boom + Impact Slam ("BRRMMM!")
   */
  private playFinalBossHorn(
    ctx: AudioContext,
    rootFreq: number,
    chordRatio: number,
    duration = 1.45,
    volume = 0.34,
  ): void {
    const now = ctx.currentTime;

    // 1. Massive sub-bass impact drop (makes phone speakers/headphones feel the shake!)
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(rootFreq * 2.2, now);
    sub.frequency.exponentialRampToValueAtTime(rootFreq * 0.72, now + 0.42);
    sub.frequency.exponentialRampToValueAtTime(rootFreq * 0.55, now + duration);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.exponentialRampToValueAtTime(volume * 1.15, now + 0.03);
    subGain.gain.setValueAtTime(volume * 0.82, now + 0.32);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + duration + 0.05);

    // 2. Ominous detuned brass/sawtooth final-boss chord through opening lowpass filter
    const ratios = [1, 1.008, chordRatio, 2];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3.2;
    lp.frequency.setValueAtTime(rootFreq * 2.4, now);
    lp.frequency.exponentialRampToValueAtTime(rootFreq * 8.5, now + 0.16);
    lp.frequency.exponentialRampToValueAtTime(rootFreq * 2.6, now + duration);

    const hornEnv = ctx.createGain();
    hornEnv.gain.setValueAtTime(0.001, now);
    hornEnv.gain.exponentialRampToValueAtTime(volume * 0.62, now + 0.045);
    hornEnv.gain.setValueAtTime(volume * 0.5, now + 0.42);
    hornEnv.gain.exponentialRampToValueAtTime(0.001, now + duration);

    lp.connect(hornEnv);
    hornEnv.connect(ctx.destination);

    ratios.forEach((r) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(rootFreq * r, now);
      osc.frequency.exponentialRampToValueAtTime(rootFreq * r * 0.94, now + duration);
      osc.connect(lp);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    });
  }

  /**
   * GAMBA MUSCULOSA — Deep power-flex boss boom + heavy splash slam
   */
  private playBuffShrimpBossTheme(ctx: AudioContext): void {
    this.playFishBreachSplash(ctx, 1.15);
    this.playFinalBossHorn(ctx, 65.41, 1.498, 1.45, 0.36); // C2 + fifth power chord!
  }

  /**
   * RAYA VOLADORA — Abyssal gliding boss drone + soaring wing wave crash
   */
  private playMantaRayBossTheme(ctx: AudioContext): void {
    const now = ctx.currentTime;
    this.playFishBreachSplash(ctx, 1.0);
    // Darker minor-second ominous brass swell (B1)
    this.playFinalBossHorn(ctx, 61.74, 1.189, 1.65, 0.34);

    // Sweeping airy sea-wing whoosh
    const whoosh = ctx.createBufferSource();
    whoosh.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(220, now);
    bp.frequency.exponentialRampToValueAtTime(1280, now + 0.45);
    bp.frequency.exponentialRampToValueAtTime(260, now + 1.2);
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.001, now);
    wg.gain.exponentialRampToValueAtTime(0.28, now + 0.25);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    whoosh.connect(bp);
    bp.connect(wg);
    wg.connect(ctx.destination);
    whoosh.start(now);
    whoosh.stop(now + 1.3);
  }

  /**
   * TIBURÓN — Apex predator iconic deep two-note pulse + thunderous breach roar!
   */
  private playSharkBossTheme(ctx: AudioContext): void {
    const now = ctx.currentTime;
    this.playFishBreachSplash(ctx, 1.3);
    // Dramatic ominous low E1 -> F1 tension hit + colossal boom
    this.playFinalBossHorn(ctx, 41.2, 1.059, 0.52, 0.42);
    setTimeout(() => {
      try {
        this.playFinalBossHorn(ctx, 43.65, 1.498, 1.7, 0.42);
      } catch {
        // Ignore if context closed
      }
    }, 340);

    // Heavy ferocious low rumble swell
    const roar = ctx.createBufferSource();
    roar.buffer = this.getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    lp.frequency.exponentialRampToValueAtTime(110, now + 1.6);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.001, now);
    rg.gain.exponentialRampToValueAtTime(0.32, now + 0.14);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 1.65);
    roar.connect(lp);
    lp.connect(rg);
    rg.connect(ctx.destination);
    roar.start(now);
    roar.stop(now + 1.7);
  }

  public playBossSpawn(
    type: 'giant_fish' | 'sea_lion' | 'buff_shrimp' | 'manta_ray' | 'shark',
  ): void {
    if (this.soundEnabled) {
      const ctx = this.ensureContext();
      if (ctx) {
        if (type === 'giant_fish') {
          this.playFishBreachSplash(ctx, 1.0);
        } else if (type === 'sea_lion') {
          this.playSeaLionCall(ctx, 3, 0.36);
        } else if (type === 'buff_shrimp') {
          this.playBuffShrimpBossTheme(ctx);
        } else if (type === 'manta_ray') {
          this.playMantaRayBossTheme(ctx);
        } else {
          this.playSharkBossTheme(ctx);
        }
      }
    }
    this.vibrate(
      type === 'shark'
        ? [100, 35, 120, 35, 160]
        : type === 'buff_shrimp' || type === 'manta_ray'
          ? [85, 35, 110, 35, 130]
          : [45, 35, 65],
    );
  }

  public playBossHit(
    hitIndex: number,
    requiredHits: number,
    bossType?: 'giant_fish' | 'sea_lion' | 'buff_shrimp' | 'manta_ray' | 'shark',
  ): void {
    const pitchBoost = (hitIndex / Math.max(1, requiredHits)) * 180;
    this.playToneBurst([290 + pitchBoost, 440 + pitchBoost], 'triangle', 0.18, 0.14);
    if (this.soundEnabled) {
      const ctx = this.ensureContext();
      if (ctx) {
        if (bossType === 'sea_lion') {
          this.playSingleSeaLionBark(ctx, ctx.currentTime + 0.02, 195 + hitIndex * 12, 0.16, 0.24);
        } else if (bossType === 'buff_shrimp' || bossType === 'manta_ray' || bossType === 'shark') {
          this.playFinalBossHorn(
            ctx,
            bossType === 'shark' ? 52 : bossType === 'manta_ray' ? 62 : 68,
            1.5,
            0.34,
            0.22,
          );
          this.playFishBreachSplash(ctx, 0.52);
        } else {
          this.playFishBreachSplash(ctx, 0.55);
        }
      }
    }
    this.vibrate([26, 20, 26]);
  }

  public playBossCaptured(
    bossType?: 'giant_fish' | 'sea_lion' | 'buff_shrimp' | 'manta_ray' | 'shark',
  ): void {
    this.playToneBurst([440, 554.37, 659.25], 'triangle', 0.36, 0.15, 0);
    this.playToneBurst([880, 1108.73], 'sine', 0.48, 0.14, 0.12);
    if (this.soundEnabled) {
      const ctx = this.ensureContext();
      if (ctx) {
        this.playFishBreachSplash(ctx, 0.9);
        if (bossType === 'sea_lion') {
          this.playSeaLionCall(ctx, 2, 0.28);
        } else if (bossType === 'buff_shrimp' || bossType === 'manta_ray' || bossType === 'shark') {
          this.playFinalBossHorn(ctx, 73.42, 1.498, 0.85, 0.26);
        }
      }
    }
    this.vibrate([35, 25, 45, 25, 65]);
  }

  /**
   * Epic celebratory achievement fanfare song unlocked upon capturing the Shark!
   */
  public playSharkAchievementSong(): void {
    if (this.soundEnabled) {
      const ctx = this.ensureContext();
      if (ctx) {
        const now = ctx.currentTime + 0.16;

        // Helper for bright heroic brass/triangle note
        const playHeroNote = (
          freq: number,
          offset: number,
          dur: number,
          vol: number,
          wave: OscillatorType = 'triangle',
        ) => {
          const t0 = now + offset;
          const osc = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          osc.type = wave;
          osc2.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, t0);
          osc2.frequency.setValueAtTime(freq * 0.5, t0);

          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(freq * 4, t0);
          lp.frequency.exponentialRampToValueAtTime(freq * 1.8, t0 + dur);

          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, t0);
          g.gain.exponentialRampToValueAtTime(vol, t0 + 0.025);
          g.gain.setValueAtTime(vol * 0.78, t0 + dur * 0.65);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

          osc.connect(lp);
          osc2.connect(lp);
          lp.connect(g);
          g.connect(ctx.destination);
          osc.start(t0);
          osc2.start(t0);
          osc.stop(t0 + dur + 0.04);
          osc2.stop(t0 + dur + 0.04);
        };

        // Timpani bass drum hits
        const playTimpani = (freq: number, offset: number, vol = 0.24) => {
          const t0 = now + offset;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq * 1.5, t0);
          osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.14);
          g.gain.setValueAtTime(0.001, t0);
          g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
          osc.connect(g);
          g.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.38);
        };

        // Phrase 1: Triumphant rising fanfare (C5 - E5 - G5 - C6!)
        playTimpani(98, 0, 0.22);
        playHeroNote(523.25, 0.0, 0.14, 0.16);
        playHeroNote(659.25, 0.14, 0.14, 0.17);
        playHeroNote(783.99, 0.28, 0.14, 0.18);
        playTimpani(130.81, 0.42, 0.26);
        playHeroNote(1046.5, 0.42, 0.42, 0.21);
        playHeroNote(523.25, 0.42, 0.42, 0.12);

        // Phrase 2: Victorious bridge (G5 - A5 - B5 - C6 -> grand chord!)
        playHeroNote(783.99, 0.88, 0.13, 0.16);
        playHeroNote(880.0, 1.02, 0.13, 0.17);
        playHeroNote(987.77, 1.16, 0.16, 0.18);
        playTimpani(65.41, 1.34, 0.3);
        playTimpani(130.81, 1.34, 0.22);

        // Final radiant C Major victory chord
        [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          playHeroNote(f, 1.34 + idx * 0.025, 1.25, 0.1, idx < 2 ? 'sawtooth' : 'triangle');
        });

        // Shimmering sparkle arpeggio atop the victory chord
        [1318.51, 1567.98, 2093.0, 2637.02].forEach((f, i) => {
          const t0 = now + 1.52 + i * 0.095;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, t0);
          g.gain.setValueAtTime(0.001, t0);
          g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.65);
          osc.connect(g);
          g.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.68);
        });
      }
    }
    this.vibrate([50, 30, 50, 30, 90, 40, 140]);
  }

  public playExtraLife(): void {
    this.playToneBurst([523.25, 659.25, 783.99], 'triangle', 0.28, 0.16, 0);
    this.playToneBurst([1046.5, 1318.5], 'sine', 0.42, 0.15, 0.1);
    this.vibrate([30, 20, 45]);
  }

  public playBossEscaped(): void {
    if (this.soundEnabled) {
      const ctx = this.ensureContext();
      if (ctx) {
        this.playFishBreachSplash(ctx, 0.72);
      }
    }
    this.playMiss();
    this.playLifeLost();
  }

  public playMatchEnd(hadLivesLeft: boolean): void {
    if (this.soundEnabled) {
      if (hadLivesLeft) {
        this.playToneBurst([523.25, 659.25, 783.99], 'triangle', 0.42, 0.14, 0);
        this.playToneBurst([1046.5], 'sine', 0.55, 0.14, 0.14);
      } else {
        this.playToneBurst([329.63, 293.66], 'triangle', 0.32, 0.14, 0);
        this.playToneBurst([220], 'triangle', 0.46, 0.14, 0.18);
      }
    }
    this.vibrate(hadLivesLeft ? [35, 35, 55] : [70, 40, 70]);
  }

  private playToneBurst(
    freqs: number[],
    type: OscillatorType,
    duration: number,
    volume: number,
    delay = 0,
  ): void {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, now + idx * 0.035);
      gain.gain.setValueAtTime(0.001, now + idx * 0.035);
      gain.gain.exponentialRampToValueAtTime(volume / freqs.length + 0.04, now + idx * 0.035 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.035 + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.035);
      osc.stop(now + idx * 0.035 + duration + 0.03);
    });
  }
}

export const soundEngine = new SoundEngine();
