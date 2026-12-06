export const PRESETS = {
  LOW: {
    scale: 0.80,
    minScale: 0.72,
    shadows: false,
    shadowMapSize: 512,
    particles: 24,
    maxProjectiles: 18,
    maxEffects: 34,
    far: 780,
    pixelBudget: 1100000,
    terrainSegments: 48,
    vegFactor: 0.35,
    envDust: 0,
    anisotropy: 1,
  },
  MEDIUM: {
    scale: 0.95,
    minScale: 0.84,
    shadows: false,
    shadowMapSize: 512,
    particles: 48,
    maxProjectiles: 24,
    maxEffects: 52,
    far: 980,
    pixelBudget: 1550000,
    terrainSegments: 64,
    vegFactor: 0.65,
    envDust: 12,
    anisotropy: 2,
  },
  HIGH: {
    scale: 1.05,
    minScale: 0.92,
    shadows: true,
    shadowMapSize: 1024,
    particles: 72,
    maxProjectiles: 30,
    maxEffects: 68,
    far: 1240,
    pixelBudget: 2050000,
    terrainSegments: 80,
    vegFactor: 0.85,
    envDust: 18,
    anisotropy: 4,
  },
};

const KEY = 'skystrike.quality';

export class QualityManager {
  constructor() {
    let name = 'MEDIUM';
    try { const s = localStorage.getItem(KEY); if (s && PRESETS[s]) name = s; } catch {}
    this.name = name;
    this.scale = PRESETS[name].scale;
    this.timer = 0;
    this.lowFpsTime = 0;
    this.highFpsTime = 0;
  }

  get preset() { return PRESETS[this.name]; }

  set(name) {
    if (!PRESETS[name]) return;
    this.name = name;
    this.scale = PRESETS[name].scale;
    this.timer = 0;
    this.lowFpsTime = 0;
    this.highFpsTime = 0;
    try { localStorage.setItem(KEY, name); } catch {}
  }

  dynamic(avgFps, dt) {
    this.timer += dt;
    if (this.timer < 2) return false;
    this.timer = 0;
    const old = this.scale;
    const minS = this.preset.minScale ?? 0.72;
    if (Number.isFinite(avgFps) && avgFps > 0 && avgFps < 28) {
      this.lowFpsTime += 2;
      this.highFpsTime = 0;
    } else if (Number.isFinite(avgFps) && avgFps > 52) {
      this.highFpsTime += 2;
      this.lowFpsTime = 0;
    } else {
      this.lowFpsTime = 0;
      this.highFpsTime = 0;
    }
    if (this.lowFpsTime >= 4) {
      this.scale = Math.max(minS, this.scale - 0.04);
      this.lowFpsTime = 0;
    } else if (this.highFpsTime >= 8) {
      this.scale = Math.min(this.preset.scale, this.scale + 0.025);
      this.highFpsTime = 0;
    }
    return Math.abs(old - this.scale) > 1e-6;
  }
}
