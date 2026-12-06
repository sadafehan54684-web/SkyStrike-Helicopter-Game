export const PRESETS = {
  LOW:    { scale: 0.6, shadows: false, particles: 60,  far: 700 },
  MEDIUM: { scale: 0.8, shadows: false, particles: 150, far: 1000 },
  HIGH:   { scale: 1.0, shadows: true,  particles: 300, far: 1400 },
};
const KEY = 'skystrike.quality';

export class QualityManager {
  constructor() {
    let name = 'MEDIUM';
    try { const s = localStorage.getItem(KEY); if (s && PRESETS[s]) name = s; } catch (e) {}
    this.name = name;
    this.scale = PRESETS[name].scale; // current (dynamic) resolution scale
    this.timer = 0;
  }
  get preset() { return PRESETS[this.name]; }
  set(name) {
    if (!PRESETS[name]) return;
    this.name = name;
    this.scale = PRESETS[name].scale;
    this.timer = 0;
    try { localStorage.setItem(KEY, name); } catch (e) {}
  }
  // Dynamic resolution: returns true when scale changed. Never exceeds the preset's scale.
  dynamic(avgFps, dt) {
    this.timer += dt;
    if (this.timer < 2) return false;
    this.timer = 0;
    const old = this.scale;
    if (avgFps > 0 && avgFps < 28) this.scale = Math.max(0.5, this.scale - 0.05);
    else if (avgFps > 55) this.scale = Math.min(this.preset.scale, this.scale + 0.05);
    return Math.abs(old - this.scale) > 1e-6;
  }
}
