/**
 * Procedural Web Audio synthesizer for Maré Bravia.
 * Zero external audio assets — all SFX, ambient weather & music generated in real time.
 */
export class BoatAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private sprayGain: GainNode | null = null;
  private sprayFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private muted = false;
  private sfxVolume = 0.85;
  private musicVolume = 0.55;
  private unlocked = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private isAmazonTheme = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.48, this.ctx.currentTime, 0.05);
    }
  }

  public setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.05);
    }
  }

  public setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.42, this.ctx.currentTime, 0.06);
    }
  }

  public setBiomeTheme(isAmazon: boolean): void {
    this.isAmazonTheme = isAmazon;
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    // Gentle upbeat maritime / tropical pentatonic pulse
    const oceanScale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    const oceanBass = [130.81, 130.81, 110.0, 110.0, 87.31, 87.31, 98.0, 98.0];
    const amazonScale = [220.0, 261.63, 293.66, 329.63, 392.0, 440.0];
    const amazonBass = [110.0, 110.0, 146.83, 146.83, 130.81, 130.81, 98.0, 98.0];

    const stepMs = 260;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted || this.musicVolume <= 0.01) return;
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const step = this.musicStep++;
      const scale = this.isAmazonTheme ? amazonScale : oceanScale;
      const bass = this.isAmazonTheme ? amazonBass : oceanBass;

      // Soft warm bass pulse on even beats
      if (step % 2 === 0) {
        const bFreq = bass[Math.floor(step / 2) % bass.length];
        const bOsc = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        bOsc.type = 'triangle';
        bOsc.frequency.setValueAtTime(bFreq, now);
        bGain.gain.setValueAtTime(0.001, now);
        bGain.gain.linearRampToValueAtTime(0.16, now + 0.03);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        bOsc.connect(bGain);
        bGain.connect(this.musicGain);
        bOsc.start(now);
        bOsc.stop(now + 0.45);
      }

      // Melodic pluck pattern (marimba-like in Amazon, crisp synth in Ocean)
      const pattern = this.isAmazonTheme
        ? [0, 2, 4, -1, 3, 2, 5, -1, 1, 3, 4, -1, 2, 0, 3, -1]
        : [0, -1, 2, 4, 3, -1, 5, 4, 2, -1, 3, 1, 0, -1, 4, 2];
      const noteIdx = pattern[step % pattern.length];
      if (noteIdx >= 0) {
        const freq = scale[noteIdx % scale.length];
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = this.isAmazonTheme ? 'sine' : 'triangle';
        filt.type = 'lowpass';
        filt.frequency.value = this.isAmazonTheme ? 1600 : 2100;
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(this.isAmazonTheme ? 0.14 : 0.1, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + (this.isAmazonTheme ? 0.24 : 0.34));
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.38);
      }
    }, stepMs);
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.48;
      master.connect(ctx.destination);
      this.masterGain = master;

      const sfx = ctx.createGain();
      sfx.gain.value = this.sfxVolume;
      sfx.connect(master);
      this.sfxGain = sfx;

      const music = ctx.createGain();
      music.gain.value = this.musicVolume * 0.42;
      music.connect(master);
      this.musicGain = music;

      // Engine harmonic oscillator pair (V8 marine outboard rumble)
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 260;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.001;

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 54;

      const sub = ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.value = 27;

      osc.connect(engineFilter);
      sub.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(sfx);
      osc.start();
      sub.start();

      this.engineOsc = osc;
      this.engineSubOsc = sub;
      this.engineGain = engineGain;
      this.engineFilter = engineFilter;

      // Shared white-noise buffer for water spray & rain
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Hull water spray noise
      const spraySource = ctx.createBufferSource();
      spraySource.buffer = noiseBuffer;
      spraySource.loop = true;
      const sprayFilter = ctx.createBiquadFilter();
      sprayFilter.type = 'bandpass';
      sprayFilter.frequency.value = 950;
      sprayFilter.Q.value = 0.7;
      const sprayGain = ctx.createGain();
      sprayGain.gain.value = 0;
      spraySource.connect(sprayFilter);
      sprayFilter.connect(sprayGain);
      sprayGain.connect(sfx);
      spraySource.start();
      this.sprayFilter = sprayFilter;
      this.sprayGain = sprayGain;

      // Ambient rain bed
      const rainSource = ctx.createBufferSource();
      rainSource.buffer = noiseBuffer;
      rainSource.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1400;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSource.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(sfx);
      rainSource.start();
      this.rainGain = rainGain;

      this.unlocked = true;
      this.startMusicLoop();
    } catch {
      // Ignore if AudioContext is blocked
    }
  }

  public updateContinuous(
    active: boolean,
    speedNorm: number,
    isBoosting: boolean,
    isAirborne: boolean,
    rainIntensity: number,
  ): void {
    if (!this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineGain || !this.engineFilter || !this.sprayGain || !this.sprayFilter || !this.rainGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const clampedSpeed = Math.max(0, Math.min(1.4, speedNorm));

    if (!active) {
      this.engineGain.gain.setTargetAtTime(0.02, now, 0.12);
      this.engineOsc.frequency.setTargetAtTime(44, now, 0.15);
      this.engineSubOsc.frequency.setTargetAtTime(22, now, 0.15);
      this.sprayGain.gain.setTargetAtTime(0.015, now, 0.18);
      this.rainGain.gain.setTargetAtTime(rainIntensity * 0.08, now, 0.25);
      return;
    }

    const boostPitch = isBoosting ? 36 : 0;
    const airPitch = isAirborne ? 24 : 0;
    const freq = 52 + clampedSpeed * 98 + boostPitch + airPitch;
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
    this.engineSubOsc.frequency.setTargetAtTime(freq * 0.5, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(220 + clampedSpeed * 520 + (isBoosting ? 420 : 0), now, 0.08);
    this.engineGain.gain.setTargetAtTime(0.09 + clampedSpeed * 0.09 + (isBoosting ? 0.06 : 0), now, 0.08);

    const sprayLevel = isAirborne ? 0.02 : Math.min(0.24, clampedSpeed * 0.18);
    this.sprayGain.gain.setTargetAtTime(sprayLevel, now, 0.09);
    this.sprayFilter.frequency.setTargetAtTime(650 + clampedSpeed * 950, now, 0.1);
    this.rainGain.gain.setTargetAtTime(rainIntensity * 0.14, now, 0.25);
  }

  public playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.22,
  ): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  public playCountdownBeep(isGo: boolean): void {
    this.playTone(isGo ? 880 : 440, isGo ? 1046 : 440, isGo ? 0.34 : 0.16, 'triangle', isGo ? 0.26 : 0.18);
  }

  public playRingCollect(combo: number): void {
    const base = 520 + Math.min(6, combo) * 65;
    this.playTone(base, base * 1.4, 0.16, 'sine', 0.22);
    setTimeout(() => this.playTone(base * 1.5, base * 2.0, 0.22, 'triangle', 0.18), 55);
  }

  public playCoin(streak = 0): void {
    const lift = Math.min(6, streak) * 55;
    this.playTone(987 + lift, 1046 + lift, 0.08, 'sine', 0.16);
    setTimeout(() => this.playTone(1318 + lift, 1568 + lift, 0.16, 'triangle', 0.14), 42);
  }

  public playPurchase(): void {
    this.playTone(587.33, 587.33, 0.1, 'triangle', 0.2);
    setTimeout(() => this.playTone(880, 880, 0.12, 'triangle', 0.22), 70);
    setTimeout(() => this.playTone(1174.66, 1318.5, 0.24, 'sine', 0.24), 145);
  }

  public playCheckpoint(): void {
    this.playTone(523.25, 523.25, 0.14, 'triangle', 0.2);
    setTimeout(() => this.playTone(659.25, 659.25, 0.16, 'triangle', 0.2), 70);
    setTimeout(() => this.playTone(783.99, 1046.5, 0.28, 'sine', 0.22), 140);
  }

  public playJumpLaunch(): void {
    this.playTone(180, 480, 0.24, 'sawtooth', 0.14);
  }

  public playSplash(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.38);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.32));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.35);
    const g = this.ctx.createGain();
    g.gain.value = 0.32;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  public playImpact(): void {
    this.playTone(135, 38, 0.32, 'sawtooth', 0.34);
    this.playSplash();
  }

  public playThunder(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 1.9);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 1.5);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(85, now + 1.8);
    const g = this.ctx.createGain();
    g.gain.value = 0.38;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, n, 0.28, 'triangle', 0.22), idx * 110);
    });
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
