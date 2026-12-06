export const PRESETS = {
  LOW:    { scale: 0.55, shadows: false, particles: 28,  maxProjectiles: 18, maxEffects: 38, far: 620, pixelBudget: 1100000 },
  MEDIUM: { scale: 0.75, shadows: false, particles: 72,  maxProjectiles: 26, maxEffects: 62, far: 900, pixelBudget: 1750000 },
  HIGH:   { scale: 0.9,  shadows: true,  particles: 130, maxProjectiles: 36, maxEffects: 90, far: 1250, pixelBudget: 2400000 },
};
const KEY = 'skystrike.quality';
export class QualityManager {
  constructor() {
    let name = 'MEDIUM';
    try { const s = localStorage.getItem(KEY); if (s && PRESETS[s]) name = s; } catch (e) {}
    this.name = name;
    this.scale = PRESETS[name].scale;
    this.timer = 0;
    this.lowFpsTime = 0;
    this.highFpsTime = 0;
  }
  get preset() { return PRESETS[this.name]; }
  set(name) {
    if (!PRESETS[name]) return;
    this.name = name; this.scale = PRESETS[name].scale;
    this.timer = 0; this.lowFpsTime = 0; this.highFpsTime = 0;
    try { localStorage.setItem(KEY, name); } catch (e) {}
  }
  dynamic(avgFps, dt) {
    this.timer += dt;
    if (this.timer < 2) return false;
    this.timer = 0;
    const old = this.scale;
    if (Number.isFinite(avgFps) && avgFps > 0 && avgFps < 30) { this.lowFpsTime += 2; this.highFpsTime = 0; }
    else if (Number.isFinite(avgFps) && avgFps > 53) { this.highFpsTime += 2; this.lowFpsTime = 0; }
    else { this.lowFpsTime = 0; this.highFpsTime = 0; }
    if (this.lowFpsTime >= 4) { this.scale = Math.max(0.4, this.scale - 0.05); this.lowFpsTime = 0; }
    else if (this.highFpsTime >= 8) { this.scale = Math.min(this.preset.scale, this.scale + 0.025); this.highFpsTime = 0; }
    return Math.abs(old - this.scale) > 1e-6;
  }
}
