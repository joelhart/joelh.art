/**
 * Lightweight Web Audio synthesizer foundation for subtle UI feedback ticks
 * and future dynamic audio channels without requiring external sound files in Phase 1.
 */
export class AudioFoundation {
  private ctx: AudioContext | null = null;
  private volume = 0.7;
  private muted = false;

  setConfig(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
  }

  playUiConfirm(): void {
    this.playTone(440, 580, 0.06, 0.08);
  }

  playUiClick(): void {
    this.playTone(320, 260, 0.04, 0.05);
  }

  playJump(): void {
    this.playTone(210, 360, 0.07, 0.05);
  }

  playMineChip(): void {
    this.playTone(170, 120, 0.035, 0.04);
  }

  playBlockBreak(): void {
    this.playTone(240, 95, 0.08, 0.07);
  }

  playPickup(): void {
    this.playTone(540, 790, 0.065, 0.06);
  }

  private playTone(startHz: number, endHz: number, durationSec: number, gainScale: number): void {
    if (this.muted || this.volume <= 0.01 || typeof window === 'undefined') return;
    try {
      if (!this.ctx) {
        const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return;
        this.ctx = new AudioCtor();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(startHz, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), now + durationSec);

      const peak = gainScale * this.volume;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.01);
    } catch {
      // Audio playback can be restricted prior to user gesture; ignore gracefully.
    }
  }
}
