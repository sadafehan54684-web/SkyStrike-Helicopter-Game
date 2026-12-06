import * as THREE from 'three';

const STORAGE_KEY = 'skystrike.gyro.v1';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const ZEE = new THREE.Vector3(0, 0, 1);
const Q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -PI/2 around X
const MAX_AIM_YAW = 0.62;
const MAX_AIM_PITCH_UP = 0.38;
const MAX_AIM_PITCH_DOWN = -0.42;
const SENSOR_PROBE_TIMEOUT_MS = 1400;
const SENSOR_STALE_MS = 2800;

function getScreenAngle() {
  if (typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.angle === 'number') {
    return screen.orientation.angle;
  }
  if (typeof window !== 'undefined' && typeof window.orientation === 'number') {
    return window.orientation;
  }
  return 0;
}

export class GyroAimSystem {
  constructor() {
    this.settings = this.readSettings();
    this.orientationSupported = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
    this.motionSupported = typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
    this.supported = this.orientationSupported || this.motionSupported;

    const needOriPerm =
      this.orientationSupported && typeof window.DeviceOrientationEvent.requestPermission === 'function';
    const needMotPerm =
      this.motionSupported && typeof window.DeviceMotionEvent.requestPermission === 'function';
    this.requiresPermission = needOriPerm || needMotPerm;
    this.permissionState = this.requiresPermission ? 'prompt' : (this.supported ? 'granted' : 'unsupported');

    this.listening = false;
    this.hasOrientationData = false;
    this.hasMotionData = false;
    this.hasAlpha = false;
    this.hasData = false;
    this.probeTimedOut = !this.supported;
    this.probeTimer = null;
    this.lastEventTime = 0;
    this.lastMotionTime = 0;
    this.pendingCalibrate = false;

    this.aimYaw = 0;
    this.aimPitch = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;

    // Motion-rate fallback accumulator (used only when hardware emits rotationRate without full orientation alpha)
    this.motionYaw = 0;
    this.motionPitch = 0;

    this.qWorld = new THREE.Quaternion();
    this.qCalInv = new THREE.Quaternion();
    this.qRel = new THREE.Quaternion();
    this.q0 = new THREE.Quaternion();
    this.euler = new THREE.Euler();
    this.dir = new THREE.Vector3(0, 0, -1);
    this.calibrated = false;

    this.onOrientation = (e) => this.handleOrientation(e, false);
    this.onOrientationAbs = (e) => this.handleOrientation(e, true);
    this.onMotion = (e) => this.handleMotion(e);
    this.onSensorChange = null;
  }

  readSettings() {
    const defaults = {
      enabled: true,
      controlMode: 'gyro', // 'gyro' | 'touch'
      sensitivity: 1.0,
      sensX: 1.0,
      sensY: 1.0,
      invertY: false,
    };
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defaults.enabled,
        controlMode: raw.controlMode === 'touch' ? 'touch' : 'gyro',
        sensitivity: clamp(Number(raw.sensitivity) || defaults.sensitivity, 0.35, 2.5),
        sensX: clamp(Number(raw.sensX) || defaults.sensX, 0.35, 2.5),
        sensY: clamp(Number(raw.sensY) || defaults.sensY, 0.35, 2.5),
        invertY: typeof raw.invertY === 'boolean' ? raw.invertY : defaults.invertY,
      };
    } catch {
      return defaults;
    }
  }

  saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      /* ignore unavailable storage */
    }
  }

  isGyroActive() {
    return (
      this.settings.enabled &&
      this.settings.controlMode === 'gyro' &&
      this.supported &&
      this.permissionState === 'granted' &&
      this.hasData
    );
  }

  getStatusInfo() {
    if (!this.supported || this.permissionState === 'denied') {
      return {
        code: 'unavailable',
        label: 'UNAVAILABLE',
        text: this.permissionState === 'denied'
          ? 'UNAVAILABLE · PERMISSION DENIED (TOUCH AIM)'
          : 'UNAVAILABLE · NO SENSOR ACCESS (TOUCH AIM)',
      };
    }
    if (this.permissionState === 'prompt') {
      return {
        code: 'permission',
        label: 'PERMISSION REQUIRED',
        text: 'PERMISSION REQUIRED · TAP CALIBRATE TO ENABLE',
      };
    }
    if (!this.settings.enabled || this.settings.controlMode === 'touch') {
      return {
        code: 'touch',
        label: 'TOUCH MODE',
        text: 'TOUCH MODE · DRAG SCREEN TO AIM',
      };
    }
    if (this.hasData) {
      return {
        code: 'connected',
        label: 'CONNECTED',
        text: this.calibrated ? 'CONNECTED · CALIBRATED' : 'CONNECTED',
      };
    }
    if (this.probeTimedOut) {
      return {
        code: 'unavailable',
        label: 'UNAVAILABLE',
        text: 'UNAVAILABLE · NO GYRO EVENTS (TOUCH AIM)',
      };
    }
    return {
      code: 'connecting',
      label: 'CONNECTING',
      text: 'CHECKING GYRO SENSOR...',
    };
  }

  async requestAndStart() {
    if (!this.supported) {
      this.permissionState = 'unsupported';
      this.probeTimedOut = true;
      this.onSensorChange?.();
      return false;
    }

    if (this.requiresPermission && this.permissionState !== 'granted') {
      let oriGranted = !this.orientationSupported || typeof window.DeviceOrientationEvent.requestPermission !== 'function';
      let motGranted = !this.motionSupported || typeof window.DeviceMotionEvent.requestPermission !== 'function';

      if (!oriGranted) {
        try {
          oriGranted = (await window.DeviceOrientationEvent.requestPermission()) === 'granted';
        } catch {
          oriGranted = false;
        }
      }
      if (!motGranted) {
        try {
          motGranted = (await window.DeviceMotionEvent.requestPermission()) === 'granted';
        } catch {
          motGranted = false;
        }
      }

      this.permissionState = oriGranted || motGranted ? 'granted' : 'denied';
    }

    if (this.permissionState === 'granted') {
      this.startListening(true);
      this.calibrate();
      this.onSensorChange?.();
      return true;
    }
    this.onSensorChange?.();
    return false;
  }

  startListening(resetProbe = false) {
    if (!this.supported || this.permissionState !== 'granted') return;
    if (resetProbe) {
      this.probeTimedOut = false;
      this.hasData = this.hasOrientationData || this.hasMotionData;
    }
    if (!this.listening) {
      if (this.orientationSupported) {
        window.addEventListener('deviceorientation', this.onOrientation, true);
        window.addEventListener('deviceorientationabsolute', this.onOrientationAbs, true);
      }
      if (this.motionSupported) {
        window.addEventListener('devicemotion', this.onMotion, true);
      }
      this.listening = true;
    }
    if (!this.hasData && !this.probeTimer) {
      this.probeTimer = setTimeout(() => {
        this.probeTimer = null;
        if (!this.hasData) {
          this.probeTimedOut = true;
          this.onSensorChange?.();
        }
      }, SENSOR_PROBE_TIMEOUT_MS);
    }
  }

  stopListening() {
    if (this.probeTimer) {
      clearTimeout(this.probeTimer);
      this.probeTimer = null;
    }
    if (!this.listening) return;
    if (this.orientationSupported) {
      window.removeEventListener('deviceorientation', this.onOrientation, true);
      window.removeEventListener('deviceorientationabsolute', this.onOrientationAbs, true);
    }
    if (this.motionSupported) {
      window.removeEventListener('devicemotion', this.onMotion, true);
    }
    this.listening = false;
  }

  handleOrientation(e, isAbsolute) {
    if (e.beta === null && e.gamma === null && e.alpha === null) return;
    // Prefer standard relative deviceorientation when both fire unless relative lacked alpha
    if (isAbsolute && this.hasOrientationData && this.hasAlpha) return;

    const alphaRaw = typeof e.alpha === 'number' && Number.isFinite(e.alpha) ? e.alpha : null;
    const betaRaw = typeof e.beta === 'number' && Number.isFinite(e.beta) ? e.beta : 0;
    const gammaRaw = typeof e.gamma === 'number' && Number.isFinite(e.gamma) ? e.gamma : 0;

    if (alphaRaw !== null) this.hasAlpha = true;

    const alpha = THREE.MathUtils.degToRad(alphaRaw !== null ? alphaRaw : this.motionYaw * (180 / Math.PI));
    const beta = THREE.MathUtils.degToRad(betaRaw);
    const gamma = THREE.MathUtils.degToRad(gammaRaw);
    const orient = THREE.MathUtils.degToRad(getScreenAngle());

    this.euler.set(beta, alpha, -gamma, 'YXZ');
    this.qWorld.setFromEuler(this.euler);
    this.qWorld.multiply(Q1);
    this.qWorld.multiply(this.q0.setFromAxisAngle(ZEE, -orient));

    const firstSample = !this.hasData;
    this.hasOrientationData = true;
    this.hasData = true;
    this.probeTimedOut = false;
    if (this.probeTimer) {
      clearTimeout(this.probeTimer);
      this.probeTimer = null;
    }
    this.lastEventTime = performance.now();

    if (firstSample || this.pendingCalibrate || !this.calibrated) {
      this.qCalInv.copy(this.qWorld).invert();
      this.calibrated = true;
      this.pendingCalibrate = false;
      this.targetYaw = 0;
      this.targetPitch = 0;
      if (firstSample) this.onSensorChange?.();
    }
  }

  handleMotion(e) {
    const r = e.rotationRate;
    if (!r) return;
    const ra = typeof r.alpha === 'number' && Number.isFinite(r.alpha) ? r.alpha : null;
    const rb = typeof r.beta === 'number' && Number.isFinite(r.beta) ? r.beta : null;
    const rg = typeof r.gamma === 'number' && Number.isFinite(r.gamma) ? r.gamma : null;
    if (ra === null && rb === null && rg === null) return;

    const now = performance.now();
    const dt = this.lastMotionTime ? clamp((now - this.lastMotionTime) / 1000, 0.001, 0.1) : 0.016;
    this.lastMotionTime = now;
    this.lastEventTime = now;

    // Convert device rotationRate (deg/s) into landscape view axes
    const angle = ((getScreenAngle() % 360) + 360) % 360;
    const rateAlpha = THREE.MathUtils.degToRad(ra || 0);
    const rateBeta = THREE.MathUtils.degToRad(rb || 0);
    const rateGamma = THREE.MathUtils.degToRad(rg || 0);

    let yawRate = rateAlpha;
    let pitchRate = rateBeta;
    if (angle === 90) {
      yawRate = rateBeta;
      pitchRate = -rateGamma;
    } else if (angle === 270) {
      yawRate = -rateBeta;
      pitchRate = rateGamma;
    } else if (angle === 180) {
      yawRate = -rateAlpha;
      pitchRate = -rateBeta;
    }

    this.motionYaw = clamp(this.motionYaw + yawRate * dt, -1.2, 1.2);
    this.motionPitch = clamp(this.motionPitch + pitchRate * dt, -0.9, 0.9);

    const firstSample = !this.hasData;
    this.hasMotionData = true;
    this.hasData = true;
    this.probeTimedOut = false;
    if (this.probeTimer) {
      clearTimeout(this.probeTimer);
      this.probeTimer = null;
    }
    if (firstSample) {
      this.motionYaw = 0;
      this.motionPitch = 0;
      this.calibrated = true;
      this.onSensorChange?.();
    }
  }

  calibrate() {
    if (this.hasOrientationData) {
      this.qCalInv.copy(this.qWorld).invert();
      this.calibrated = true;
      this.pendingCalibrate = false;
    } else {
      this.pendingCalibrate = true;
    }
    this.motionYaw = 0;
    this.motionPitch = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.aimYaw = 0;
    this.aimPitch = 0;
    if (this.hasMotionData) this.calibrated = true;
    this.onSensorChange?.();
  }

  recenter() {
    this.calibrate();
  }

  setEnabled(val) {
    this.settings.enabled = !!val;
    if (this.settings.enabled && this.settings.controlMode === 'touch') {
      this.settings.controlMode = 'gyro';
    }
    this.saveSettings();
    if (this.settings.enabled && this.permissionState === 'granted') this.startListening(true);
    this.onSensorChange?.();
  }

  setControlMode(mode) {
    this.settings.controlMode = mode === 'touch' ? 'touch' : 'gyro';
    this.settings.enabled = this.settings.controlMode === 'gyro';
    this.saveSettings();
    if (this.settings.enabled && this.permissionState === 'granted') this.startListening(true);
    this.onSensorChange?.();
  }

  setSensitivity(key, value) {
    const v = clamp(Number(value) || 1, 0.35, 2.5);
    if (key === 'sensitivity' || key === 'sensX' || key === 'sensY') {
      this.settings[key] = v;
      this.saveSettings();
    }
  }

  setInvertY(val) {
    this.settings.invertY = !!val;
    this.saveSettings();
  }

  update(dt) {
    if (this.hasData && this.lastEventTime > 0 && performance.now() - this.lastEventTime > SENSOR_STALE_MS) {
      this.hasData = false;
      this.hasOrientationData = false;
      this.hasMotionData = false;
      this.probeTimedOut = true;
      this.onSensorChange?.();
      return;
    }

    if (!this.isGyroActive()) return;

    let rawYaw = 0;
    let rawPitch = 0;

    if (this.hasOrientationData) {
      this.qRel.multiplyQuaternions(this.qCalInv, this.qWorld);
      this.dir.set(0, 0, -1).applyQuaternion(this.qRel);
      rawYaw = Math.atan2(-this.dir.x, -this.dir.z);
      rawPitch = Math.asin(clamp(this.dir.y, -0.95, 0.95));
      if (!this.hasAlpha && this.hasMotionData) {
        rawYaw = this.motionYaw;
      }
    } else if (this.hasMotionData) {
      rawYaw = this.motionYaw;
      rawPitch = this.motionPitch;
    }

    // Small deadzone reduces natural hand micro-tremor without sluggish delay
    const dz = 0.0025;
    if (Math.abs(rawYaw) < dz) rawYaw = 0;
    if (Math.abs(rawPitch) < dz) rawPitch = 0;

    const sens = this.settings.sensitivity;
    const inv = this.settings.invertY ? -1 : 1;

    this.targetYaw = clamp(rawYaw * sens * this.settings.sensX, -MAX_AIM_YAW, MAX_AIM_YAW);
    this.targetPitch = clamp(rawPitch * sens * this.settings.sensY * inv, MAX_AIM_PITCH_DOWN, MAX_AIM_PITCH_UP);

    // Responsive 22 Hz smoothing avoids perceptible aiming lag
    const alpha = 1 - Math.exp(-22 * dt);
    this.aimYaw += (this.targetYaw - this.aimYaw) * alpha;
    this.aimPitch += (this.targetPitch - this.aimPitch) * alpha;
  }

  dispose() {
    this.stopListening();
  }
}
