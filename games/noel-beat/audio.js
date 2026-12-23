(function (global) {
  'use strict';

  class NoelAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
      this.volume = 0.8;
      this.muted = false;

      // Active song scheduling state
      this.schedulerTimer = null;
      this.isPlaying = false;
      this.isPaused = false;
      this.songStartCtxTime = 0;
      this.songData = null;
      this.melIdx = 0;
      this.bassIdx = 0;
      this.percIdx = 0;
      this.lookaheadSec = 0.2;

      // Preview state
      this.previewTimer = null;
      this.previewSongId = null;
      this.previewEndTime = 0;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx({ latencyHint: 'interactive' });
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this.createNoiseBuffer();
      }
      return this.ctx;
    }

    async unlock() {
      const ctx = this.ensureContext();
      if (!ctx) return false;
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        // Short silent buffer unlock for strict iOS Safari autoplay policies
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      } catch (_err) {
        // Ignore resume errors on restricted contexts
      }
      return ctx.state === 'running';
    }

    createNoiseBuffer() {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * 0.35);
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    setVolume(val) {
      const v = Math.max(0, Math.min(1, Number(val)));
      this.volume = Number.isFinite(v) ? v : 0.8;
      if (this.masterGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, now, 0.02);
      }
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      if (this.masterGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, now, 0.02);
      }
    }

    // Warm celesta / chime bell voice for Christmas melody
    scheduleMelodyNote(freq, startTime, dur, gainScale) {
      if (!this.ctx || !this.masterGain) return;
      const gScale = gainScale || 1;
      const end = startTime + Math.max(0.14, dur * 1.15);

      const mainOsc = this.ctx.createOscillator();
      const harmOsc = this.ctx.createOscillator();
      const sparkleOsc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const harmGain = this.ctx.createGain();
      const sparkleGain = this.ctx.createGain();

      mainOsc.type = 'triangle';
      mainOsc.frequency.setValueAtTime(freq, startTime);

      harmOsc.type = 'sine';
      harmOsc.frequency.setValueAtTime(freq * 2, startTime);
      harmGain.gain.setValueAtTime(0.28, startTime);

      sparkleOsc.type = 'sine';
      sparkleOsc.frequency.setValueAtTime(freq * 3, startTime);
      sparkleGain.gain.setValueAtTime(0.08, startTime);

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(0.2 * gScale, startTime + 0.012);
      env.gain.exponentialRampToValueAtTime(0.085 * gScale, startTime + Math.min(0.18, dur * 0.45));
      env.gain.exponentialRampToValueAtTime(0.0001, end);

      mainOsc.connect(env);
      harmOsc.connect(harmGain);
      harmGain.connect(env);
      sparkleOsc.connect(sparkleGain);
      sparkleGain.connect(env);
      env.connect(this.masterGain);

      mainOsc.start(startTime);
      harmOsc.start(startTime);
      sparkleOsc.start(startTime);
      mainOsc.stop(end + 0.02);
      harmOsc.stop(end + 0.02);
      sparkleOsc.stop(end + 0.02);
    }

    // Warm filtered bass
    scheduleBassNote(freq, startTime, dur) {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, startTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, startTime);
      filter.frequency.exponentialRampToValueAtTime(160, startTime + Math.min(0.3, dur));

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(0.16, startTime + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);

      osc.start(startTime);
      osc.stop(startTime + dur + 0.03);
    }

    schedulePerc(type, startTime) {
      if (!this.ctx || !this.masterGain) return;
      if (type === 'kick') {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(132, startTime);
        osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.14);
        env.gain.setValueAtTime(0.24, startTime);
        env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.18);
        osc.connect(env);
        env.connect(this.masterGain);
        osc.start(startTime);
        osc.stop(startTime + 0.2);
      } else if (type === 'chime-soft') {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1046.5, startTime);
        env.gain.setValueAtTime(0.0001, startTime);
        env.gain.linearRampToValueAtTime(0.035, startTime + 0.008);
        env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.28);
        osc.connect(env);
        env.connect(this.masterGain);
        osc.start(startTime);
        osc.stop(startTime + 0.3);
      } else if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(type === 'sleigh' ? 7600 : 8800, startTime);
        hp.Q.setValueAtTime(type === 'sleigh' ? 2.4 : 3.2, startTime);
        const env = this.ctx.createGain();
        const peak = type === 'sleigh' ? 0.085 : type === 'shaker' ? 0.042 : 0.025;
        const len = type === 'sleigh' ? 0.13 : 0.065;
        env.gain.setValueAtTime(0.0001, startTime);
        env.gain.linearRampToValueAtTime(peak, startTime + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, startTime + len);
        src.connect(hp);
        hp.connect(env);
        env.connect(this.masterGain);
        src.start(startTime);
        src.stop(startTime + len + 0.02);
      }
    }

    playCountdownTick(isGo) {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime + 0.01;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = isGo ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(isGo ? 880 : 523.25, now);
      if (isGo) {
        osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.18);
      }
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(isGo ? 0.22 : 0.14, now + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, now + (isGo ? 0.34 : 0.15));
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.38);
    }

    // Subtle crisp hit chime layered under music without distracting
    playHitFeedback(judgment) {
      if (!this.ctx || !this.masterGain || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      if (judgment === 'perfect') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1568, now);
        env.gain.setValueAtTime(0.045, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      } else if (judgment === 'great') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1175, now);
        env.gain.setValueAtTime(0.032, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      } else if (judgment === 'good') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(660, now);
        env.gain.setValueAtTime(0.024, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
        env.gain.setValueAtTime(0.035, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      }
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    startSong(songData) {
      this.stopAll();
      const ctx = this.ensureContext();
      if (!ctx) return false;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      this.songData = songData;
      this.melIdx = 0;
      this.bassIdx = 0;
      this.percIdx = 0;
      this.songStartCtxTime = ctx.currentTime + 0.06;
      this.isPlaying = true;
      this.isPaused = false;

      this.runScheduler();
      this.schedulerTimer = setInterval(() => this.runScheduler(), 25);
      return true;
    }

    runScheduler() {
      if (!this.isPlaying || this.isPaused || !this.ctx || !this.songData) return;
      const horizon = this.ctx.currentTime + this.lookaheadSec;

      while (this.melIdx < this.songData.melodyEvents.length) {
        const ev = this.songData.melodyEvents[this.melIdx];
        const when = this.songStartCtxTime + ev.time;
        if (when > horizon) break;
        if (when >= this.ctx.currentTime - 0.04) {
          this.scheduleMelodyNote(ev.freq, Math.max(this.ctx.currentTime, when), ev.dur, 1.0);
        }
        this.melIdx++;
      }

      while (this.bassIdx < this.songData.bassEvents.length) {
        const ev = this.songData.bassEvents[this.bassIdx];
        const when = this.songStartCtxTime + ev.time;
        if (when > horizon) break;
        if (when >= this.ctx.currentTime - 0.04) {
          this.scheduleBassNote(ev.freq, Math.max(this.ctx.currentTime, when), ev.dur);
        }
        this.bassIdx++;
      }

      while (this.percIdx < this.songData.percEvents.length) {
        const ev = this.songData.percEvents[this.percIdx];
        const when = this.songStartCtxTime + ev.time;
        if (when > horizon) break;
        if (when >= this.ctx.currentTime - 0.04) {
          this.schedulePerc(ev.type, Math.max(this.ctx.currentTime, when));
        }
        this.percIdx++;
      }
    }

    getSongTime() {
      if (!this.ctx || !this.isPlaying) return 0;
      return this.ctx.currentTime - this.songStartCtxTime;
    }

    pauseSong() {
      if (!this.isPlaying || this.isPaused || !this.ctx) return;
      this.isPaused = true;
      if (this.schedulerTimer) {
        clearInterval(this.schedulerTimer);
        this.schedulerTimer = null;
      }
      if (this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }

    resumeSong() {
      if (!this.isPlaying || !this.isPaused || !this.ctx) return;
      this.isPaused = false;
      this.ctx.resume().catch(() => {});
      this.runScheduler();
      if (!this.schedulerTimer) {
        this.schedulerTimer = setInterval(() => this.runScheduler(), 25);
      }
    }

    stopSong() {
      this.isPlaying = false;
      this.isPaused = false;
      this.songData = null;
      if (this.schedulerTimer) {
        clearInterval(this.schedulerTimer);
        this.schedulerTimer = null;
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    // Plays a crisp short synthesized preview of the selected song
    async playPreview(songId, onDone) {
      this.stopAll();
      await this.unlock();
      const ctx = this.ensureContext();
      if (!ctx) return;

      const data = global.NoelSongs.buildSongData(songId, 'medium');
      const song = data.song;
      const startBeat = song.previewStartBeat || 0;
      const endBeat = startBeat + (song.previewBeats || 14);
      const startSec = startBeat * data.secPerBeat;
      const endSec = endBeat * data.secPerBeat;
      const baseTime = ctx.currentTime + 0.05;

      this.previewSongId = songId;
      this.previewEndTime = baseTime + (endSec - startSec) + 0.4;

      const baseOffset = data.leadInSec + startSec;
      data.melodyEvents.forEach((ev) => {
        if (ev.beat >= startBeat && ev.beat < endBeat) {
          const when = baseTime + (ev.time - baseOffset);
          if (when >= ctx.currentTime) {
            this.scheduleMelodyNote(ev.freq, when, ev.dur, 0.85);
          }
        }
      });
      data.bassEvents.forEach((ev) => {
        if (ev.beat >= startBeat && ev.beat < endBeat) {
          const when = baseTime + (ev.time - baseOffset);
          if (when >= ctx.currentTime) {
            this.scheduleBassNote(ev.freq, when, ev.dur);
          }
        }
      });
      data.percEvents.forEach((ev) => {
        const beatEst = (ev.time - data.leadInSec) / data.secPerBeat;
        if (beatEst >= startBeat && beatEst < endBeat) {
          const when = baseTime + (ev.time - baseOffset);
          if (when >= ctx.currentTime) {
            this.schedulePerc(ev.type, when);
          }
        }
      });

      const ms = Math.max(500, Math.ceil((this.previewEndTime - ctx.currentTime) * 1000));
      this.previewTimer = setTimeout(() => {
        this.previewSongId = null;
        this.previewTimer = null;
        if (typeof onDone === 'function') onDone();
      }, ms);
    }

    stopPreview() {
      if (this.previewTimer) {
        clearTimeout(this.previewTimer);
        this.previewTimer = null;
      }
      this.previewSongId = null;
      // Gently fade & rebuild gain so already-scheduled preview notes cut cleanly
      if (this.ctx && this.masterGain && !this.isPlaying) {
        const oldGain = this.masterGain;
        const now = this.ctx.currentTime;
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(oldGain.gain.value, now);
        oldGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        setTimeout(() => {
          try { oldGain.disconnect(); } catch (_err) {}
        }, 120);
        const newGain = this.ctx.createGain();
        newGain.gain.value = this.muted ? 0 : this.volume;
        newGain.connect(this.ctx.destination);
        this.masterGain = newGain;
      }
    }

    stopAll() {
      this.stopPreview();
      this.stopSong();
    }
  }

  global.NoelAudio = new NoelAudioEngine();
})(window);
