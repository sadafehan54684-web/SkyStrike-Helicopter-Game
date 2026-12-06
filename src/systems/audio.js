// Procedural Web Audio: no downloaded audio files or large memory assets.
export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.volume = 0.42;
    this.lastShot = 0;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineActive = false;
    this.unlocked = false;
    this.unlock = () => this.resume();
    window.addEventListener('pointerdown', this.unlock, { passive: true });
  }
  async resume() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!this.ctx) {
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? this.volume : 0;
      this.master.connect(this.ctx.destination);
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 72;
      this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = this.engineActive ? 0.018 : 0;
      const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 180;
      this.engineOsc.connect(filter); filter.connect(this.engineGain); this.engineGain.connect(this.master);
      this.engineOsc.start();
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this.unlocked = true;
  }
  setEngineActive(active) {
    this.engineActive = !!active;
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(this.engineActive ? 0.018 : 0, this.ctx.currentTime, 0.06);
    }
  }
  setEnabled(value) { this.enabled = !!value; if (this.master) this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.ctx.currentTime, .04); }
  setVolume(value) { const n = Number(value); this.volume = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : this.volume; if (this.master && this.enabled) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, .04); }
  engine(speed = 0) { if (this.engineOsc && this.ctx && this.engineActive) this.engineOsc.frequency.setTargetAtTime(62 + Math.max(0, speed) * 46, this.ctx.currentTime, .12); }
  tone(freq, duration, type = 'sawtooth', gain = .12, endFreq = null) {
    if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, osc = this.ctx.createOscillator(), amp = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    amp.gain.setValueAtTime(gain, now); amp.gain.exponentialRampToValueAtTime(.001, now + duration);
    osc.connect(amp); amp.connect(this.master); osc.start(now); osc.stop(now + duration + .02);
  }
  uiClick(pitch = 520) {
    this.tone(pitch, 0.045, 'triangle', 0.055, pitch * 0.72);
  }
  shot(kind = 'gun') {
    const now = performance.now(); if (now - this.lastShot < (kind === 'gun' ? 95 : 280)) return; this.lastShot = now;
    if (kind === 'missile') this.tone(190, .42, 'sawtooth', .19, 48);
    else if (kind === 'rocket') this.tone(125, .28, 'triangle', .16, 38);
    else this.tone(95, .09, 'square', .085, 42);
  }
  impact() { this.tone(72, .32, 'triangle', .14, 25); this.tone(420, .07, 'square', .045, 90); }
  dispose() { window.removeEventListener('pointerdown', this.unlock); try { this.engineOsc?.stop(); this.ctx?.close(); } catch {} }
}
