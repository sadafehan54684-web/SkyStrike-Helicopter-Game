const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Multitouch virtual stick, action buttons, and open-canvas finger-drag aiming + keyboard fallback.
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
    this.touchAimEnabled = false;
    this.controlPointerIds = new Set();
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
    this.controlPointerIds.clear();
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

    const preventTouchScroll = (el, always = false) => {
      if (!el) return;
      el.addEventListener('touchstart', (e) => { if (always || this.touchAimEnabled) e.preventDefault(); }, { passive: false });
      el.addEventListener('touchmove', (e) => { if (always || this.touchAimEnabled) e.preventDefault(); }, { passive: false });
    };

    // Virtual flight stick (left thumb, isolated from finger-drag aiming)
    const zone = $('stickZone'), knob = $('stickKnob');
    if (zone && knob) {
      preventTouchScroll(zone, true);
      const setStickCoords = (clientX, clientY) => {
        if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
        const r = zone.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const max = Math.max(12, r.width * 0.34);
        let dx = clientX - cx, dy = clientY - cy;
        const m = Math.hypot(dx, dy);
        if (m > max) { dx = (dx / m) * max; dy = (dy / m) * max; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        const dz = 0.06;
        const ax = dx / max, ay = -dy / max; // up = forward
        const shape = (v) => {
          const av = Math.abs(v);
          if (av <= dz) return 0;
          const n = (av - dz) / (1 - dz);
          // Progressive precision curve: fine control for small movements, 1.0 at full deflection
          return Math.sign(v) * (0.45 * n + 0.55 * n * n);
        };
        this.stick.x = shape(ax);
        this.stick.y = shape(ay);
      };
      const endStick = (pointerId) => {
        this.controlPointerIds.delete(pointerId);
        if (pointerId !== this.stickId) return;
        this.stickId = null;
        this.stick.x = 0;
        this.stick.y = 0;
        knob.style.transform = 'translate(0px, 0px)';
      };
      if (typeof window !== 'undefined' && 'PointerEvent' in window) {
        zone.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.controlPointerIds.add(e.pointerId);
          this.stickId = e.pointerId;
          setStickCoords(e.clientX, e.clientY);
          try { zone.setPointerCapture(e.pointerId); } catch {}
        });
        window.addEventListener('pointermove', (e) => {
          if (e.pointerId === this.stickId) setStickCoords(e.clientX, e.clientY);
        });
        zone.addEventListener('pointerup', (e) => endStick(e.pointerId));
        zone.addEventListener('pointercancel', (e) => endStick(e.pointerId));
        zone.addEventListener('lostpointercapture', (e) => endStick(e.pointerId));
        window.addEventListener('pointerup', (e) => endStick(e.pointerId));
        window.addEventListener('pointercancel', (e) => endStick(e.pointerId));
      } else {
        zone.addEventListener('touchstart', (e) => {
          const t = e.changedTouches?.[0];
          if (!t) return;
          e.preventDefault();
          e.stopPropagation();
          this.controlPointerIds.add(t.identifier);
          this.stickId = t.identifier;
          setStickCoords(t.clientX, t.clientY);
        }, { passive: false });
        window.addEventListener('touchmove', (e) => {
          if (this.stickId === null) return;
          const t = Array.from(e.changedTouches || []).find((x) => x.identifier === this.stickId);
          if (t) setStickCoords(t.clientX, t.clientY);
        }, { passive: false });
        const onTouchEnd = (e) => {
          for (const t of Array.from(e.changedTouches || [])) endStick(t.identifier);
        };
        window.addEventListener('touchend', onTouchEnd);
        window.addEventListener('touchcancel', onTouchEnd);
      }
    }

    // Multitouch hold buttons (altitude & fire — isolated from finger-drag aiming)
    const hold = (id, onDown, onUp) => {
      const el = $(id);
      if (!el) return;
      preventTouchScroll(el);
      const activeIds = new Set();
      const clear = () => {
        for (const pid of activeIds) this.controlPointerIds.delete(pid);
        activeIds.clear();
        el.classList.remove('down');
        onUp();
      };
      this.holdTrackers.push({ clear });

      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.controlPointerIds.add(e.pointerId);
        activeIds.add(e.pointerId);
        el.classList.add('down');
        onDown();
        try { el.setPointerCapture(e.pointerId); } catch {}
      });

      const release = (e) => {
        this.controlPointerIds.delete(e.pointerId);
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

    // Finger-drag aiming exclusively on the open gameplay canvas
    const canvas = $('game');
    if (canvas) {
      if (typeof window !== 'undefined' && 'PointerEvent' in window) {
        preventTouchScroll(canvas);

        canvas.addEventListener('pointerdown', (e) => {
          if (!this.touchAimEnabled || e.target !== canvas) return;
          if (e.pointerId === this.stickId || this.controlPointerIds.has(e.pointerId)) return;
          if (this.aimPointerId !== null) return;
          e.preventDefault();
          this.aimPointerId = e.pointerId;
          this.aimLastX = e.clientX;
          this.aimLastY = e.clientY;
          try { canvas.setPointerCapture(e.pointerId); } catch {}
        });

        window.addEventListener('pointermove', (e) => {
          if (!this.touchAimEnabled || e.pointerId !== this.aimPointerId) return;
          if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
          const dx = clamp(e.clientX - this.aimLastX, -220, 220);
          const dy = clamp(e.clientY - this.aimLastY, -220, 220);
          this.aimLastX = e.clientX;
          this.aimLastY = e.clientY;
          this.aimDx += dx;
          this.aimDy += dy;
        });

        const endAim = (e) => {
          if (e.pointerId === this.aimPointerId) this.aimPointerId = null;
        };
        canvas.addEventListener('lostpointercapture', endAim);
        window.addEventListener('pointerup', endAim);
        window.addEventListener('pointercancel', endAim);
      } else {
        // Touch-event fallback for environments without PointerEvent
        canvas.addEventListener('touchstart', (e) => {
          if (!this.touchAimEnabled || e.target !== canvas || this.aimPointerId !== null) return;
          const touch = e.changedTouches?.[0];
          if (!touch) return;
          e.preventDefault();
          this.aimPointerId = touch.identifier;
          this.aimLastX = touch.clientX;
          this.aimLastY = touch.clientY;
        }, { passive: false });

        canvas.addEventListener('touchmove', (e) => {
          if (!this.touchAimEnabled || this.aimPointerId === null) return;
          const touch = Array.from(e.changedTouches || []).find((t) => t.identifier === this.aimPointerId);
          if (!touch) return;
          e.preventDefault();
          const dx = clamp(touch.clientX - this.aimLastX, -220, 220);
          const dy = clamp(touch.clientY - this.aimLastY, -220, 220);
          this.aimLastX = touch.clientX;
          this.aimLastY = touch.clientY;
          this.aimDx += dx;
          this.aimDy += dy;
        }, { passive: false });

        const endTouchAim = (e) => {
          if (this.aimPointerId === null) return;
          const ended = Array.from(e.changedTouches || []).some((t) => t.identifier === this.aimPointerId);
          if (ended) this.aimPointerId = null;
        };
        window.addEventListener('touchend', endTouchAim);
        window.addEventListener('touchcancel', endTouchAim);
      }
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
