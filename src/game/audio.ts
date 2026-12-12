import { BoosterId } from './types';

// Lydian / pentatonic ascending harmonic frequencies (Hz) for musical chain progressions
const MERGE_SCALE = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.0,  // G4
  440.0,  // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
];

export class AlchemyAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private hapticsEnabled = true;
  private lastSnapTickMs = 0;
  private repelOsc: OscillatorNode | null = null;
  private repelGain: GainNode | null = null;
  private twinBassOscA: OscillatorNode | null = null;
  private twinBassOscB: OscillatorNode | null = null;
  private twinBassGain: GainNode | null = null;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopRepelHum();
      this.stopTwinBassHum();
    }
  }

  setHapticsEnabled(enabled: boolean): void {
    this.hapticsEnabled = enabled;
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
        } catch {
          this.ctx = null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  vibrate(pattern: number | number[]): void {
    if (!this.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } })
        .userActivation;
      if (activation && !activation.hasBeenActive) return;
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore blocked vibration calls
      }
    }
  }

  playDock(): void {
    this.vibrate(10);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const pitchJitter = 0.94 + Math.random() * 0.12;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(115 * pitchJitter, now + 0.065);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playMerge(count: number, chain: number, forgedSupernova: boolean): void {
    this.vibrate(forgedSupernova ? [28, 20, 45] : count >= 4 ? [20, 15, 25] : 18);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const baseIdx = Math.min(MERGE_SCALE.length - 4, Math.max(0, (chain - 1) * 2 + (count - 3)));
    const chord = [
      MERGE_SCALE[baseIdx],
      MERGE_SCALE[Math.min(MERGE_SCALE.length - 1, baseIdx + 2)],
      MERGE_SCALE[Math.min(MERGE_SCALE.length - 1, baseIdx + 4)],
    ];

    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const delay = i * 0.032;

      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + delay);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.015, now + delay + 0.24);

      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.linearRampToValueAtTime(0.13 / (1 + i * 0.2), now + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + (forgedSupernova ? 0.52 : 0.3));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + (forgedSupernova ? 0.56 : 0.34));
    });

    if (forgedSupernova) {
      // Shimmering high octave bell for Supernova forging
      const shimmer = ctx.createOscillator();
      const sGain = ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(1046.5, now + 0.06);
      shimmer.frequency.exponentialRampToValueAtTime(1567.98, now + 0.42);
      sGain.gain.setValueAtTime(0.09, now + 0.06);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      shimmer.connect(sGain);
      sGain.connect(ctx.destination);
      shimmer.start(now + 0.06);
      shimmer.stop(now + 0.58);
    }
  }

  playSupernova(): void {
    this.vibrate([35, 20, 60]);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Deep sub-bass boom
    const bass = ctx.createOscillator();
    const bGain = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(150, now);
    bass.frequency.exponentialRampToValueAtTime(34, now + 0.52);
    bGain.gain.setValueAtTime(0.24, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    bass.connect(bGain);
    bGain.connect(ctx.destination);
    bass.start(now);
    bass.stop(now + 0.58);

    // Laser harmonic sweep
    const sweep = ctx.createOscillator();
    const sGain = ctx.createGain();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(880, now);
    sweep.frequency.exponentialRampToValueAtTime(220, now + 0.42);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.42);
    sGain.gain.setValueAtTime(0.09, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    sweep.connect(filter);
    filter.connect(sGain);
    sGain.connect(ctx.destination);
    sweep.start(now);
    sweep.stop(now + 0.46);
  }

  playBooster(booster: BoosterId): void {
    this.vibrate([22, 18, 30]);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (booster === 'black_hole') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.55);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.62);
    } else if (booster === 'transmute') {
      [440, 554.37, 659.25, 880].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.045;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.28);
      });
    } else {
      // Cryo time freeze crystal chime
      [987.77, 1318.51].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.06;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 0.92, t + 0.48);
        gain.gain.setValueAtTime(0.1, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.52);
      });
    }
  }

  playWaveClear(): void {
    this.vibrate([18, 24, 34]);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.06;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  playObsidianShatter(): void {
    this.vibrate([24, 14, 28]);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Crunchy mineral crack + resonant chime
    [185, 310, 620].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.02);
      osc.frequency.exponentialRampToValueAtTime(f * 0.45, now + 0.19 + i * 0.02);
      gain.gain.setValueAtTime(0.11 / (1 + i * 0.25), now + i * 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22 + i * 0.02);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.02);
      osc.stop(now + 0.24 + i * 0.02);
    });
  }

  playBinarySurge(): void {
    this.vibrate([30, 20, 30, 20, 45]);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Twin harmonic alarm pulse for Binary Surge boss wave
    [220, 330, 440, 659.25].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.075;
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1600;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  playDangerPulse(): void {
    this.vibrate(14);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.14);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playGameOver(): void {
    this.stopRepelHum();
    this.vibrate([45, 35, 80]);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [329.63, 293.66, 246.94, 174.61];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.095;
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  setRepelHum(active: boolean): void {
    if (active) {
      this.startRepelHum();
    } else {
      this.stopRepelHum();
    }
  }

  private startRepelHum(): void {
    this.vibrate(12);
    if (this.muted || this.repelOsc) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(78, now);
    osc.frequency.linearRampToValueAtTime(106, now + 0.25);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);

    this.repelOsc = osc;
    this.repelGain = gain;
  }

  stopRepelHum(): void {
    if (!this.repelOsc || !this.repelGain || !this.ctx) {
      this.repelOsc = null;
      this.repelGain = null;
      return;
    }
    const now = this.ctx.currentTime;
    try {
      this.repelGain.gain.cancelScheduledValues(now);
      this.repelGain.gain.setValueAtTime(this.repelGain.gain.value, now);
      this.repelGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      this.repelOsc.stop(now + 0.09);
    } catch {
      // Ignore already stopped oscillator
    }
    this.repelOsc = null;
    this.repelGain = null;
  }

  playQuestClaim(): void {
    this.vibrate([16, 18, 28]);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.055;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  playUpgrade(): void {
    this.vibrate([18, 14, 24]);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [329.63, 440.0, 659.25];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.05;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.03, t + 0.22);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  /** Subtle tactile magnetic detent click when rotating into a 3+ merge snap preview */
  playSnapTick(isSupernova = false): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastSnapTickMs < 110) return;
    this.lastSnapTickMs = nowMs;

    this.vibrate(isSupernova ? 12 : 6);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isSupernova ? 1174.66 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(isSupernova ? 1567.98 : 1046.5, now + 0.045);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playUiTap(): void {
    this.vibrate(5);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.035);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  /** 1.5-second dramatic sci-fi alarm synth sweep for Twin Singularity boss entry */
  playTwinWarning(): void {
    this.vibrate([35, 45, 35, 45, 65]);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 3 ascending alarm pulses across 1.5 seconds
    for (let pulse = 0; pulse < 3; pulse++) {
      const t = now + pulse * 0.48;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      oscA.type = 'sawtooth';
      oscB.type = 'triangle';
      const startFreq = 260 + pulse * 55;
      const endFreq = 520 + pulse * 95;
      oscA.frequency.setValueAtTime(startFreq, t);
      oscA.frequency.exponentialRampToValueAtTime(endFreq, t + 0.36);
      oscB.frequency.setValueAtTime(startFreq * 1.008, t);
      oscB.frequency.exponentialRampToValueAtTime(endFreq * 1.008, t + 0.36);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, t);
      filter.frequency.exponentialRampToValueAtTime(2200, t + 0.32);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.44);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      oscA.start(t);
      oscB.start(t);
      oscA.stop(t + 0.46);
      oscB.stop(t + 0.46);
    }
  }

  /** Dual-oscillator resonant sub-bass hum during active Twin Core Boss Waves */
  setTwinBassHum(active: boolean): void {
    if (!active || this.muted) {
      this.stopTwinBassHum();
      return;
    }
    if (this.twinBassOscA) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    // Detuned dual oscillators (55 Hz + 56.8 Hz) create a living gravitational beat pulse
    oscA.type = 'sine';
    oscB.type = 'triangle';
    oscA.frequency.setValueAtTime(55, now);
    oscB.frequency.setValueAtTime(56.8, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(165, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.65);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    oscA.start(now);
    oscB.start(now);

    this.twinBassOscA = oscA;
    this.twinBassOscB = oscB;
    this.twinBassGain = gain;
  }

  stopTwinBassHum(): void {
    if (!this.twinBassOscA || !this.twinBassGain || !this.ctx) {
      this.twinBassOscA = null;
      this.twinBassOscB = null;
      this.twinBassGain = null;
      return;
    }
    const now = this.ctx.currentTime;
    try {
      this.twinBassGain.gain.cancelScheduledValues(now);
      this.twinBassGain.gain.setValueAtTime(Math.max(0.001, this.twinBassGain.gain.value), now);
      this.twinBassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      this.twinBassOscA.stop(now + 0.28);
      this.twinBassOscB?.stop(now + 0.28);
    } catch {
      // Ignore already stopped oscillators
    }
    this.twinBassOscA = null;
    this.twinBassOscB = null;
    this.twinBassGain = null;
  }

  /** High-energy electric harmonic burst for Cross-Core Binary Bridge x2 fusion */
  playBinaryBridge(): void {
    this.vibrate([22, 14, 34]);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [523.25, 783.99, 1046.5, 1318.51];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.032;
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, t);
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /** Triumphant harmonic brass-synth fanfare chord on Twin Core Boss Wave completion */
  playBossVictory(): void {
    this.vibrate([45, 25, 45, 25, 95]);
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep implosion impact sub-boom
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.65);
    subGain.gain.setValueAtTime(0.24, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.75);

    // Warm detuned brass-synth major 9th chord (C4, E4, G4, B4, D5, C5)
    const chord = [261.63, 329.63, 392.0, 493.88, 587.33];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now + 0.06);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.42);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 1.35);
    filter.connect(ctx.destination);

    chord.forEach((f, idx) => {
      const t = now + 0.06 + idx * 0.045;
      for (const detune of [-6, 6]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        osc.detune.setValueAtTime(detune, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.055, t + 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 1.25);
        osc.connect(gain);
        gain.connect(filter);
        osc.start(t);
        osc.stop(t + 1.3);
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (!this.ctx) this.unlock();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }
}
