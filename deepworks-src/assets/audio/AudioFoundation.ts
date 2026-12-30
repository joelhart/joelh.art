/**
 * Multi-channel procedural Web Audio synthesizer for Deepworks.
 * Supports independent Master, SFX, Ambient, and Music volume controls, mute,
 * per-effect cooldown throttling, biome-specific cave ambience, and clean teardown.
 */
export class AudioFoundation {
  private ctx: AudioContext | null = null;
  private masterVolume = 0.7;
  private sfxVolume = 0.85;
  private ambientVolume = 0.5;
  private musicVolume = 0.45;
  private muted = false;

  private readonly lastPlayedMs = new Map<string, number>();

  private ambientOsc: OscillatorNode | null = null;
  private ambientSubOsc: OscillatorNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private currentBiomeId = -1;

  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;

  setConfig(
    masterVolume: number,
    muted: boolean,
    sfxVolume = this.sfxVolume,
    ambientVolume = this.ambientVolume,
    musicVolume = this.musicVolume
  ): void {
    this.masterVolume = clamp01(masterVolume);
    this.sfxVolume = clamp01(sfxVolume);
    this.ambientVolume = clamp01(ambientVolume);
    this.musicVolume = clamp01(musicVolume);
    this.muted = Boolean(muted);
    this.syncAmbientGain();
    if (this.muted || this.masterVolume <= 0.01 || this.musicVolume <= 0.01) {
      this.stopMusicLoop();
    } else if (this.currentBiomeId >= 0) {
      this.ensureMusicLoop();
    }
  }

  playUiConfirm(): void {
    this.playTone('ui-confirm', 440, 580, 0.06, 0.08, 'triangle', 40);
  }

  playUiClick(): void {
    this.playTone('ui-click', 320, 260, 0.038, 0.045, 'triangle', 35);
  }

  playMineChip(): void {
    this.playTone('mine-chip', 180 + Math.random() * 35, 115, 0.035, 0.04, 'triangle', 75);
  }

  playBlockBreak(): void {
    this.playTone('block-break', 240 + Math.random() * 30, 88, 0.08, 0.065, 'square', 90);
  }

  playPickup(): void {
    this.playTone('pickup', 540, 790, 0.065, 0.055, 'sine', 90);
  }

  playBuildPlace(): void {
    this.playTone('build-place', 190, 310, 0.09, 0.075, 'triangle', 80);
  }

  playDismantle(): void {
    this.playTone('dismantle', 260, 120, 0.09, 0.065, 'sawtooth', 80);
  }

  playScanPulse(): void {
    this.playTone('scan-pulse', 280, 620, 0.24, 0.055, 'sine', 220);
  }

  playDiscovery(): void {
    this.playChord('discovery', [392, 523.25, 659.25], 0.28, 0.05, 300);
  }

  playResearchComplete(): void {
    this.playChord('research-complete', [440, 554.37, 659.25, 880], 0.36, 0.055, 450);
  }

  playMilestone(): void {
    this.playChord('milestone', [329.63, 440, 523.25, 659.25], 0.44, 0.06, 600);
  }

  playHazardAlert(): void {
    this.playTone('hazard-alert', 520, 390, 0.16, 0.055, 'sawtooth', 1600);
  }

  updateAmbientBiome(biomeId: number): void {
    if (biomeId === this.currentBiomeId) return;
    this.currentBiomeId = biomeId;

    if (this.muted || this.masterVolume <= 0.01) {
      this.syncAmbientGain();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    // Gentle biome-tuned frequency & filter cutoff (Hz)
    const profiles: Record<number, { base: number; sub: number; cutoff: number }> = {
      0: { base: 62, sub: 38, cutoff: 190 }, // Upper Caverns
      1: { base: 56, sub: 34, cutoff: 170 }, // Limestone / Mines
      2: { base: 68, sub: 41, cutoff: 230 }, // Fungal Depths
      3: { base: 74, sub: 44, cutoff: 260 }, // Flooded Depths
      4: { base: 52, sub: 32, cutoff: 150 }, // Deep Strata
      5: { base: 48, sub: 30, cutoff: 220 }, // Magma Chambers
      6: { base: 82, sub: 49, cutoff: 290 }, // Frozen Hollows
      7: { base: 42, sub: 28, cutoff: 140 }, // The Abyss
    };
    const p = profiles[biomeId] ?? profiles[0];

    try {
      if (!this.ambientOsc || !this.ambientSubOsc || !this.ambientGain || !this.ambientFilter) {
        const osc = ctx.createOscillator();
        const sub = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sine';
        sub.type = 'triangle';
        filter.type = 'lowpass';
        filter.frequency.value = p.cutoff;
        filter.Q.value = 1.2;

        osc.frequency.value = p.base;
        sub.frequency.value = p.sub;
        gain.gain.value = 0.0001;

        osc.connect(filter);
        sub.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc.start();
        sub.start();

        this.ambientOsc = osc;
        this.ambientSubOsc = sub;
        this.ambientFilter = filter;
        this.ambientGain = gain;
      } else {
        const now = ctx.currentTime;
        this.ambientOsc.frequency.setTargetAtTime(p.base, now, 0.8);
        this.ambientSubOsc.frequency.setTargetAtTime(p.sub, now, 0.8);
        this.ambientFilter.frequency.setTargetAtTime(p.cutoff, now, 0.8);
      }
      this.syncAmbientGain();
      this.ensureMusicLoop();
    } catch {
      // Ignore Web Audio errors prior to user interaction.
    }
  }

  stopAmbient(): void {
    this.currentBiomeId = -1;
    this.stopMusicLoop();
    if (this.ambientGain && this.ctx) {
      try {
        this.ambientGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
      } catch {
        // Ignore teardown audio errors.
      }
    }
  }

  dispose(): void {
    this.stopAmbient();
    try {
      this.ambientOsc?.stop();
      this.ambientSubOsc?.stop();
      this.ambientOsc?.disconnect();
      this.ambientSubOsc?.disconnect();
      this.ambientFilter?.disconnect();
      this.ambientGain?.disconnect();
    } catch {
      // Ignore cleanup errors.
    }
    this.ambientOsc = null;
    this.ambientSubOsc = null;
    this.ambientFilter = null;
    this.ambientGain = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.lastPlayedMs.clear();
  }

  private ensureMusicLoop(): void {
    if (this.musicTimer || this.muted || this.masterVolume <= 0.01 || this.musicVolume <= 0.01) {
      return;
    }
    // Sparse atmospheric subterranean pentatonic pulse every 3.6s
    const notes = [146.83, 174.61, 196.0, 220.0, 261.63, 196.0, 164.81, 130.81];
    this.musicTimer = setInterval(() => {
      if (this.muted || this.masterVolume <= 0.01 || this.musicVolume <= 0.01 || this.currentBiomeId < 0) {
        return;
      }
      const freq = notes[this.musicStep % notes.length];
      this.musicStep += 1;
      const peak = 0.022 * this.masterVolume * this.musicVolume;
      this.emitRawTone(freq, freq * 0.992, 1.8, peak, 'sine');
    }, 3600);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private syncAmbientGain(): void {
    if (!this.ambientGain || !this.ctx) return;
    const target =
      this.muted || this.currentBiomeId < 0
        ? 0.0001
        : Math.max(0.0001, 0.028 * this.masterVolume * this.ambientVolume);
    try {
      this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
    } catch {
      // Ignore gain update errors.
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return null;
        this.ctx = new AudioCtor();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private canPlay(key: string, cooldownMs: number): boolean {
    if (this.muted || this.masterVolume <= 0.01 || this.sfxVolume <= 0.01) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this.lastPlayedMs.get(key) ?? -1e9;
    if (now - prev < cooldownMs) return false;
    this.lastPlayedMs.set(key, now);
    return true;
  }

  private playTone(
    key: string,
    startHz: number,
    endHz: number,
    durationSec: number,
    gainScale: number,
    wave: OscillatorType,
    cooldownMs: number
  ): void {
    if (!this.canPlay(key, cooldownMs)) return;
    const peak = gainScale * this.masterVolume * this.sfxVolume;
    this.emitRawTone(startHz, endHz, durationSec, peak, wave);
  }

  private playChord(
    key: string,
    freqs: number[],
    durationSec: number,
    gainScale: number,
    cooldownMs: number
  ): void {
    if (!this.canPlay(key, cooldownMs)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const peak = gainScale * this.masterVolume * this.sfxVolume;
    freqs.forEach((hz, idx) => {
      try {
        const now = ctx.currentTime + idx * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(hz, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + durationSec + 0.02);
      } catch {
        // Ignore playback errors before gesture unlock.
      }
    });
  }

  private emitRawTone(
    startHz: number,
    endHz: number,
    durationSec: number,
    peak: number,
    wave: OscillatorType
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || peak <= 0.0002) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(startHz, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endHz), now + durationSec);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), now + Math.min(0.03, durationSec * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Audio playback can be restricted prior to user gesture; ignore gracefully.
    }
  }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(0, Math.min(1, value));
}
