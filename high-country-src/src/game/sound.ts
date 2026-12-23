import type { ResourceCategory, WeatherId } from './types';

export interface AmbienceState {
  weather: WeatherId;
  inCave: boolean;
  nearWater: boolean;
  nearFire: boolean;
  active: boolean;
}

export class WildernessAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private longNoiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private caveGain: GainNode | null = null;
  private ambienceStarted = false;
  muted = false;
  volume = 0.7;

  setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      const len = Math.floor(this.ctx.sampleRate * 0.25);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      // 2.5s looped smooth noise buffer for subtle wilderness ambience
      const longLen = Math.floor(this.ctx.sampleRate * 2.5);
      const lbuf = this.ctx.createBuffer(1, longLen, this.ctx.sampleRate);
      const ld = lbuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < longLen; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.04 * w) / 1.04;
        ld[i] = last * 3.0;
      }
      this.longNoiseBuffer = lbuf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.ambienceStarted && this.ctx && this.longNoiseBuffer && this.masterGain) {
      this.startAmbienceLoops();
    }
  }

  private startAmbienceLoops(): void {
    if (!this.ctx || !this.longNoiseBuffer || !this.masterGain) return;
    this.ambienceStarted = true;

    const makeLoop = (filterType: BiquadFilterType, freq: number, q: number): GainNode => {
      const src = this.ctx!.createBufferSource();
      src.buffer = this.longNoiseBuffer!;
      src.loop = true;
      const filter = this.ctx!.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = this.ctx!.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      src.start();
      return gain;
    };

    this.windGain = makeLoop('bandpass', 260, 0.9);
    this.rainGain = makeLoop('highpass', 1100, 0.6);
    this.riverGain = makeLoop('lowpass', 540, 0.7);
    this.caveGain = makeLoop('lowpass', 135, 1.4);
  }

  updateAmbience(state: AmbienceState): void {
    if (!this.ctx || !this.ambienceStarted) return;
    const now = this.ctx.currentTime;
    const targetWind = !state.active || state.inCave
      ? 0
      : state.weather === 'snow'
        ? 0.065
        : state.weather === 'overcast'
          ? 0.045
          : state.weather === 'rain'
            ? 0.05
            : 0.025;
    const targetRain = !state.active || state.inCave || state.weather !== 'rain' ? 0 : 0.055;
    const targetRiver = !state.active || !state.nearWater ? 0 : 0.05;
    const targetCave = !state.active || !state.inCave ? 0 : 0.065;

    this.windGain?.gain.setTargetAtTime(targetWind, now, 0.45);
    this.rainGain?.gain.setTargetAtTime(targetRain, now, 0.45);
    this.riverGain?.gain.setTargetAtTime(targetRiver, now, 0.4);
    this.caveGain?.gain.setTargetAtTime(targetCave, now, 0.45);

    // Subtle campfire crackle or cave drip occasional transient
    if (state.active && !this.muted && this.noiseBuffer && this.masterGain) {
      if (state.nearFire && Math.random() < 0.08) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.setValueAtTime(1600 + Math.random() * 800, now);
        const env = this.ctx.createGain();
        env.gain.setValueAtTime(0.015 + Math.random() * 0.012, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
        src.connect(filt);
        filt.connect(env);
        env.connect(this.masterGain);
        src.start(now);
        src.stop(now + 0.045);
      } else if (state.inCave && Math.random() < 0.03) {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(920 + Math.random() * 300, now);
        osc.frequency.exponentialRampToValueAtTime(1320, now + 0.06);
        env.gain.setValueAtTime(0.018, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
        osc.connect(env);
        env.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.1);
      }
    }
  }

  private get out(): AudioNode | null {
    return this.masterGain ?? this.ctx?.destination ?? null;
  }

  playGatherHit(category: ResourceCategory): void {
    if (this.muted || !this.ctx || !this.out) return;
    const now = this.ctx.currentTime;

    if (category === 'organic' || category === 'natural') {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(category === 'organic' ? 165 : 320, now);
      osc.frequency.exponentialRampToValueAtTime(category === 'organic' ? 82 : 190, now + 0.08);
      env.gain.setValueAtTime(0.08, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(env);
      env.connect(this.out);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (category === 'geological' || category === 'metal' || category === 'rare') {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      const base = category === 'rare' ? 1180 : category === 'metal' ? 920 : 620;
      osc.frequency.setValueAtTime(base + Math.random() * 90, now);
      osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.09);
      env.gain.setValueAtTime(0.06, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      osc.connect(env);
      env.connect(this.out);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (category === 'water' && this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(980, now);
      filter.Q.setValueAtTime(1.5, now);
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.06, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      src.connect(filter);
      filter.connect(env);
      env.connect(this.out);
      src.start(now);
      src.stop(now + 0.17);
    }
  }

  playPickup(): void {
    if (this.muted || !this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.09);
    env.gain.setValueAtTime(0.055, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(env);
    env.connect(this.out);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playCommand(): void {
    if (this.muted || !this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.05);
    env.gain.setValueAtTime(0.03, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(env);
    env.connect(this.out);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playDiscover(): void {
    if (this.muted || !this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.out) return;
      const t = now + idx * 0.085;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.065, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(env);
      env.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  playCraft(): void {
    if (this.muted || !this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    const freqs = [392, 587.33];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.out) return;
      const t = now + idx * 0.065;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.06, t);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(env);
      env.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  playBuild(): void {
    if (this.muted || !this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.14);
    env.gain.setValueAtTime(0.11, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(env);
    env.connect(this.out);
    osc.start(now);
    osc.stop(now + 0.17);
  }
}
