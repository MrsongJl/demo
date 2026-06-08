// audio.js — 音效引擎：使用 Web Audio API 合成音效，无需外部音频文件

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.bgmEnabled = true;
    this.sfxVolume = 0.5;
    this.bgmVolume = 0.3;
    this.bgmOscillators = [];
    this.bgmInterval = null;
    this.initialized = false;
  }

  init() {
    if (this.initialized) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.initialized = true;
      if (this.bgmEnabled) this.playBGM();
    } catch (e) {
      console.warn('[Audio] Web Audio API 初始化失败:', e);
    }
  }

  _ensureContext() {
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx.state === 'running';
  }

  playStoneDrop() {
    if (!this.sfxEnabled || !this._ensureContext()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.08);
    gain.gain.setValueAtTime(this.sfxVolume * 0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playVictory() {
    if (!this.sfxEnabled || !this._ensureContext()) return;
    const notes = [523.25, 659.25, 783.99];
    const now = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const startTime = now + i * 0.15;
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(this.sfxVolume * 0.4, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.4);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + 0.4);
    });
  }

  playBGM() {
    if (!this.bgmEnabled || !this._ensureContext()) return;
    this.stopBGM();
    const now = this.ctx.currentTime;
    const freqs = [220, 330];
    freqs.forEach(freq => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(this.bgmVolume * 0.15, now + 0.5);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      this.bgmOscillators.push({ osc, gain });
    });
    this.bgmInterval = setInterval(() => {
      if (!this.bgmEnabled || !this._ensureContext()) return;
      const t = this.ctx.currentTime;
      this.bgmOscillators.forEach(({ gain }) => {
        gain.gain.setValueAtTime(gain.gain.value, t);
        gain.gain.linearRampToValueAtTime(this.bgmVolume * 0.05, t + 1.5);
        gain.gain.linearRampToValueAtTime(this.bgmVolume * 0.15, t + 3.5);
      });
    }, 4000);
  }

  stopBGM() {
    if (this.bgmInterval) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmOscillators.forEach(({ gain }) => {
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + 0.5);
      });
      setTimeout(() => {
        this.bgmOscillators.forEach(({ osc }) => { try { osc.stop(); } catch (e) {} });
        this.bgmOscillators = [];
      }, 600);
    }
  }

  setSFXVolume(v) { this.sfxVolume = Math.max(0, Math.min(1, v)); }
  setBGMVolume(v) {
    this.bgmVolume = Math.max(0, Math.min(1, v));
    if (this.bgmEnabled && this.bgmOscillators.length > 0 && this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmOscillators.forEach(({ gain }) => {
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(this.bgmVolume * 0.15, now + 0.1);
      });
    }
  }
  toggleSFX(on) { this.sfxEnabled = on; }
  toggleBGM(on) { on ? this.playBGM() : this.stopBGM(); }
}
