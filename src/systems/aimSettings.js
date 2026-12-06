const STORAGE_KEY = 'skystrike.aim.v1';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const DEFAULT_AIM_SENSITIVITY = 1.0;
export const MIN_AIM_SENSITIVITY = 0.4;
export const MAX_AIM_SENSITIVITY = 2.2;

export class AimSettings {
  constructor() {
    this.sensitivity = this.read();
  }

  read() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      const val = Number(raw.sensitivity);
      if (Number.isFinite(val)) {
        return clamp(val, MIN_AIM_SENSITIVITY, MAX_AIM_SENSITIVITY);
      }
    } catch {
      /* ignore unavailable storage */
    }
    return DEFAULT_AIM_SENSITIVITY;
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ sensitivity: this.sensitivity }));
    } catch {
      /* ignore unavailable storage */
    }
  }

  setSensitivity(value) {
    const val = Number(value);
    if (!Number.isFinite(val)) return this.sensitivity;
    this.sensitivity = clamp(Math.round(val * 100) / 100, MIN_AIM_SENSITIVITY, MAX_AIM_SENSITIVITY);
    this.save();
    return this.sensitivity;
  }

  reset() {
    this.sensitivity = DEFAULT_AIM_SENSITIVITY;
    this.save();
    return this.sensitivity;
  }
}
