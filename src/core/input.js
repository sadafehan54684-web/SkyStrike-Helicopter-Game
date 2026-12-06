const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Touch (virtual stick + buttons) and keyboard. Exposes: throttle, turn, climb (-1..1), fire (bool).
export class Input {
  constructor() {
    this.throttle = 0; this.turn = 0; this.climb = 0; this.fire = false;
    this.stick = { x: 0, y: 0 };
    this.stickId = null;
    this.keys = new Set();
    this.altUp = false; this.altDown = false; this.fireBtn = false;
    this.bind();
  }

  bind() {
    document.addEventListener('contextmenu', (e) => e.preventDefault());

    // Virtual flight stick
    const zone = $('stickZone'), knob = $('stickKnob');
    const setStick = (e) => {
      const r = zone.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const max = r.width * 0.34;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const m = Math.hypot(dx, dy);
      if (m > max) { dx = (dx / m) * max; dy = (dy / m) * max; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const dz = 0.1;
      const ax = dx / max, ay = -dy / max; // up = forward
      const f = (v) => (Math.abs(v) < dz ? 0 : Math.sign(v) * (Math.abs(v) - dz) / (1 - dz));
      this.stick.x = f(ax); this.stick.y = f(ay);
    };
    const endStick = () => {
      this.stickId = null; this.stick.x = 0; this.stick.y = 0;
      knob.style.transform = 'translate(0px, 0px)';
    };
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      zone.setPointerCapture(e.pointerId);
      this.stickId = e.pointerId;
      setStick(e);
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.stickId) setStick(e); });
    zone.addEventListener('pointerup', (e) => { if (e.pointerId === this.stickId) endStick(); });
    zone.addEventListener('pointercancel', (e) => { if (e.pointerId === this.stickId) endStick(); });
    zone.addEventListener('lostpointercapture', (e) => { if (e.pointerId === this.stickId) endStick(); });

    // Hold buttons
    const hold = (id, onDown, onUp) => {
      const el = $(id);
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('down'); onDown(); });
      const up = () => { el.classList.remove('down'); onUp(); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
    };
    hold('altUp', () => (this.altUp = true), () => (this.altUp = false));
    hold('altDown', () => (this.altDown = true), () => (this.altDown = false));
    hold('fireBtn', () => (this.fireBtn = true), () => (this.fireBtn = false));

    // Keyboard (desktop testing)
    window.addEventListener('keydown', (e) => this.keys.add(e.code));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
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
