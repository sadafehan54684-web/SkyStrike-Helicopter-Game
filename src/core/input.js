const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Touch (virtual stick + buttons + canvas touch-aim fallback) and keyboard.
export class Input {
  constructor() {
    this.throttle = 0;
    this.turn = 0;
    this.climb = 0;
    this.fire = false;
    this.stick = { x: 0, y: 0 };
    this.stickId = null;
    this.aimPointerId = null;
    this.aimLastX = 0;
    this.aimLastY = 0;
    this.aimDx = 0;
    this.aimDy = 0;
    this.keys = new Set();
    this.altUp = false;
    this.altDown = false;
    this.fireBtn = false;
    this.touchAimEnabled = true;
    this.holdTrackers = [];
    this.bind();
  }

  setTouchAimEnabled(enabled) {
    this.touchAimEnabled = !!enabled;
    if (!this.touchAimEnabled) {
      this.aimPointerId = null;
      this.aimDx = 0;
      this.aimDy = 0;
    }
  }

  reset() {
    this.keys.clear();
    this.stickId = null;
    this.stick.x = 0;
    this.stick.y = 0;
    const knob = $('stickKnob');
    if (knob) knob.style.transform = 'translate(0px, 0px)';
    this.aimPointerId = null;
    this.aimDx = 0;
    this.aimDy = 0;
    this.altUp = false;
    this.altDown = false;
    this.fireBtn = false;
    for (const tracker of this.holdTrackers) tracker.clear();
    this.throttle = 0;
    this.turn = 0;
    this.climb = 0;
    this.fire = false;
  }

  bind() {
    document.addEventListener('contextmenu', (e) => e.preventDefault());

    // Virtual flight stick (left thumb, independent from aiming)
    const zone = $('stickZone'), knob = $('stickKnob');
    if (zone && knob) {
      const setStick = (e) => {
        const r = zone.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const max = Math.max(12, r.width * 0.34);
        let dx = e.clientX - cx, dy = e.clientY - cy;
        const m = Math.hypot(dx, dy);
        if (m > max) { dx = (dx / m) * max; dy = (dy / m) * max; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        const dz = 0.1;
        const ax = dx / max, ay = -dy / max; // up = forward
        const f = (v) => (Math.abs(v) < dz ? 0 : Math.sign(v) * (Math.abs(v) - dz) / (1 - dz));
        this.stick.x = f(ax);
        this.stick.y = f(ay);
      };
      const endStick = () => {
        this.stickId = null;
        this.stick.x = 0;
        this.stick.y = 0;
        knob.style.transform = 'translate(0px, 0px)';
      };
      zone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.stickId = e.pointerId;
        setStick(e);
        try { zone.setPointerCapture(e.pointerId); } catch {}
      });
      zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.stickId) setStick(e); });
      window.addEventListener('pointerup', (e) => { if (e.pointerId === this.stickId) endStick(); });
      window.addEventListener('pointercancel', (e) => { if (e.pointerId === this.stickId) endStick(); });
    }

    // Reliable multi-touch hold buttons (never fail if setPointerCapture is unsupported)
    const hold = (id, onDown, onUp) => {
      const el = $(id);
      if (!el) return;
      const activeIds = new Set();
      const clear = () => {
        activeIds.clear();
        el.classList.remove('down');
        onUp();
      };
      this.holdTrackers.push({ clear });

      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        activeIds.add(e.pointerId);
        el.classList.add('down');
        onDown();
        try { el.setPointerCapture(e.pointerId); } catch {}
      });

      const release = (e) => {
        if (!activeIds.has(e.pointerId)) return;
        activeIds.delete(e.pointerId);
        if (activeIds.size === 0) {
          el.classList.remove('down');
          onUp();
        }
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
    };

    hold('altUp', () => (this.altUp = true), () => (this.altUp = false));
    hold('altDown', () => (this.altDown = true), () => (this.altDown = false));
    hold('fireBtn', () => (this.fireBtn = true), () => (this.fireBtn = false));

    // Touch-drag aiming on the open game canvas (never interferes with flight stick or HUD buttons)
    const canvas = $('game');
    if (canvas) {
      canvas.addEventListener('pointerdown', (e) => {
        if (!this.touchAimEnabled || e.target !== canvas || e.pointerId === this.stickId) return;
        this.aimPointerId = e.pointerId;
        this.aimLastX = e.clientX;
        this.aimLastY = e.clientY;
      });
      window.addEventListener('pointermove', (e) => {
        if (!this.touchAimEnabled || e.pointerId !== this.aimPointerId) return;
        this.aimDx += e.clientX - this.aimLastX;
        this.aimDy += e.clientY - this.aimLastY;
        this.aimLastX = e.clientX;
        this.aimLastY = e.clientY;
      });
      const endAim = (e) => {
        if (e.pointerId === this.aimPointerId) this.aimPointerId = null;
      };
      window.addEventListener('pointerup', endAim);
      window.addEventListener('pointercancel', endAim);
    }

    // Keyboard (desktop testing)
    window.addEventListener('keydown', (e) => this.keys.add(e.code));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.reset());
  }

  consumeAimDelta() {
    const dx = this.aimDx;
    const dy = this.aimDy;
    this.aimDx = 0;
    this.aimDy = 0;
    return { dx, dy };
  }

  // Merge sources into this.throttle/turn/climb/fire.
  poll() {
    const k = this.keys;
    let kt = 0, kx = 0, kc = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) kt += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) kt -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) kx += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) kx -= 1;
    if (k.has('KeyE') || k.has('PageUp')) kc += 1;
    if (k.has('KeyQ') || k.has('PageDown')) kc -= 1;
    const pick = (a, b) => (Math.abs(a) >= Math.abs(b) ? a : b);
    this.throttle = clamp(pick(this.stick.y, kt), -1, 1);
    this.turn = clamp(pick(this.stick.x, kx), -1, 1);
    const tc = (this.altUp ? 1 : 0) - (this.altDown ? 1 : 0);
    this.climb = clamp(pick(tc, kc), -1, 1);
    this.fire = this.fireBtn || k.has('Space');
    return this;
  }
}
