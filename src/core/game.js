import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Data, validateData } from './data.js';
import { FpsMeter } from './fps.js';
import { QualityManager } from './quality.js';
import { Input } from './input.js';
import { buildWorld } from '../world/world.js';
import { createPlaceholderHeli } from '../entities/heli.js';
import { FlightModel } from '../systems/flight.js';
import { ChaseCamera } from '../systems/camera.js';
import { WeaponSystem } from '../systems/weapons.js';
import { TargetingSystem } from '../systems/targeting.js';
import { EnemyAISystem } from '../systems/enemyAI.js';
import { CampaignSystem } from '../systems/campaign.js';
import { AudioSystem } from '../systems/audio.js';
import { GyroAimSystem } from '../systems/gyro.js';
import { isFullscreenActive, onFullscreenChange, toggleFullscreenLandscape } from './fullscreen.js';
import { createHangarScene } from '../menu/hangarScene.js';
import { MenuUI } from '../menu/menuUI.js';

const FIXED_DT = 1 / 60;
const BENCH_SKIP = 5;     // seconds ignored at benchmark start
const BENCH_TOTAL = 65;   // 5 s skipped + 60 s measured

const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

const GAMEPLAY_HUD_IDS = [
  'topbar',
  'flightInfo',
  'flightStatus',
  'aimReticle',
  'weaponHud',
  'controls',
];

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy?.() || 2);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(Data.camera.fov, 1, 0.5, 1600);
    this.envMap = null;
    this.fps = new FpsMeter();
    this.quality = new QualityManager();
    this.input = null;
    this.flight = null;
    this.chase = null;
    this.cameraMode = 'CHASE';
    this.heli = null;
    this.weapons = null;
    this.targeting = null;
    this.enemyAI = null;
    this.sun = null;
    this.worldUpdate = null;
    this.worldSetQuality = null;
    this.heightAt = () => 0;
    this.mission = null;
    this.campaign = null;
    this.hangar = null;
    this.menu = null;
    this.audio = new AudioSystem();
    this.gyro = new GyroAimSystem();

    this.aimYaw = 0;
    this.aimPitch = 0;
    this.aimDir = new THREE.Vector3(0, 0, 1);
    this.aimTargetPoint = new THREE.Vector3();
    this.aimProjected = new THREE.Vector3();

    this.mode = 'LOADING';
    this.diagnosticsEnabled = false;
    this.menuElapsed = 0;
    this.accum = 0;
    this.last = 0;
    this.statsTimer = 0;
    this.bench = { active: false, t: 0, frames: [] };
    this.running = false;
    this.uiBound = false;

    this.gyro.onSensorChange = () => {
      this.syncPauseGyroUI();
      this.menu?.refreshSettingsIfOpen?.();
    };

    window.addEventListener('resize', () => this.resize());
  }

  // ---------- loading ----------
  setLoading(text, p) {
    $('loadText').textContent = text;
    $('loadFill').style.width = Math.round(p * 100) + '%';
  }

  showLoading(show) {
    $('loading').classList.toggle('hidden', !show);
  }

  syncStatsVisibility() {
    const show = (this.mode === 'PLAYING' || this.mode === 'PAUSED') && (this.diagnosticsEnabled || this.bench.active);
    $('stats')?.classList.toggle('hidden', !show);
    const diagBtn = $('diagBtn');
    if (diagBtn) {
      diagBtn.textContent = this.diagnosticsEnabled ? 'DIAG: ON' : 'DIAG: OFF';
      diagBtn.classList.toggle('active', this.diagnosticsEnabled);
    }
  }

  setGameplayHudVisible(visible) {
    for (const id of GAMEPLAY_HUD_IDS) {
      const el = $(id);
      if (el) el.classList.toggle('hidden', !visible);
    }
    if (!visible) {
      $('stats')?.classList.add('hidden');
      $('benchResult')?.classList.add('hidden');
      $('pauseOverlay')?.classList.add('hidden');
    } else {
      this.syncStatsVisibility();
    }
  }

  async start() {
    this.showLoading(true);
    this.setLoading('Loading data...', 0.12);
    validateData();

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    } catch {
      this.envMap = null;
    }

    this.input = new Input();
    this.bindUI();

    this.menu = new MenuUI({
      onPlay: (missionId, weaponId) => this.startMission(missionId, weaponId, false),
      onStartBenchmark: (missionId, weaponId) => this.startMission(missionId, weaponId, true),
      onSelectCameraPreset: (preset) => this.hangar?.setPreset(preset),
      onQualityChange: (name) => this.changeQuality(name),
      onToggleSound: async () => {
        await this.audio.resume();
        if (!this.audio.unlocked) return;
        this.audio.setEnabled(!this.audio.enabled);
        this.audio.uiClick();
        this.syncSoundButton();
      },
      onVolumeChange: (val) => {
        this.audio.setVolume(val);
        const slider = $('soundVolume');
        if (slider) slider.value = String(this.audio.volume);
      },
      onCameraModeChange: (mode) => {
        this.cameraMode = mode === 'CLOSE' ? 'CLOSE' : 'CHASE';
        const cameraBtn = $('cameraBtn');
        if (cameraBtn) cameraBtn.textContent = this.cameraMode === 'CHASE' ? 'CAM: FAR' : 'CAM: CLOSE';
      },
      onUiClick: (pitch) => this.audio.uiClick(pitch),
      getSettingsState: () => ({
        quality: this.quality.name,
        sfxEnabled: this.audio.enabled,
        volume: this.audio.volume,
        cameraMode: this.cameraMode,
      }),
      getGyroState: () => ({
        ...this.gyro.settings,
        status: this.gyro.getStatusInfo(),
      }),
      onGyroToggle: async () => {
        const next = !this.gyro.settings.enabled;
        this.gyro.setEnabled(next);
        if (next) {
          if (this.gyro.requiresPermission && this.gyro.permissionState === 'prompt') {
            await this.gyro.requestAndStart();
          } else if (this.gyro.permissionState === 'granted') {
            this.gyro.startListening();
            this.gyro.calibrate();
          }
        }
      },
      onControlModeChange: async (mode) => {
        this.gyro.setControlMode(mode);
        if (mode === 'gyro' && this.gyro.requiresPermission && this.gyro.permissionState === 'prompt') {
          await this.gyro.requestAndStart();
        }
      },
      onGyroSensitivityChange: (key, val) => this.gyro.setSensitivity(key, val),
      onGyroInvertYChange: (val) => this.gyro.setInvertY(val),
      onGyroCalibrate: async () => {
        await this.gyro.requestAndStart();
        this.recenterAim();
      },
      onGyroRecenter: () => this.recenterAim(),
      onOpenSettings: () => {
        if (this.gyro.settings.enabled && this.gyro.settings.controlMode === 'gyro' && this.gyro.permissionState === 'granted') {
          this.gyro.startListening(true);
        }
      },
    });

    await this.enterMenu(true);
  }

  async enterMenu(initial = false) {
    this.running = false;
    this.mode = 'MENU';
    this.audio.setEngineActive(false);
    this.gyro.stopListening();
    this.aimYaw = 0;
    this.aimPitch = 0;
    this.input?.reset();
    this.setGameplayHudVisible(false);

    if (!initial) {
      this.showLoading(true);
      this.setLoading('Returning to carrier deck...', 0.25);
    } else {
      this.setLoading('Preparing carrier hangar...', 0.3);
    }

    this.disposeMission();

    this.hangar = createHangarScene(this.renderer, this.camera, this.envMap, (preset) => {
      this.audio.uiClick(580);
      this.menu?.inspectPresetLabel(preset);
    });
    this.scene = this.hangar.scene;
    this.sun = null;
    this.worldUpdate = null;
    this.menuElapsed = 0;

    this.applyQuality();
    await this.warmup('Compiling shaders...', 0.45);
    this.showLoading(false);

    this.menu?.show();
    this.syncFullscreenButtons();
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  async startMission(missionId = null, weaponId = 'gun_20mm', runBenchmark = false) {
    if (this.mode === 'PLAYING') return;
    this.running = false;
    this.menu?.hide();
    this.showLoading(true);
    this.setLoading('Deploying to operation...', 0.15);

    if (this.hangar) {
      this.hangar.dispose();
      this.hangar = null;
    }
    this.disposeMission();

    this.scene = new THREE.Scene();
    if (this.envMap) this.scene.environment = this.envMap;

    // Request sensor permission inside the user-click launch gesture before heavy async work
    if (this.gyro.settings.enabled && this.gyro.settings.controlMode === 'gyro') {
      if (this.gyro.requiresPermission && this.gyro.permissionState === 'prompt') {
        await this.gyro.requestAndStart();
      } else if (this.gyro.permissionState === 'granted') {
        this.gyro.startListening(true);
      }
    }

    this.setLoading('Building world...', 0.3);
    this.mission = (missionId && Data.missions[missionId]) || Object.values(Data.missions)[0];
    const env = Data.environments[this.mission.environment];
    const world = buildWorld(this.scene, env, this.quality.preset, this.maxAnisotropy);
    this.sun = world.sun;
    this.worldUpdate = world.update;
    this.worldSetQuality = world.setQuality;
    this.heightAt = world.heightAt;

    this.heli = createPlaceholderHeli(); // Phase 3/22 procedural Viper model (no external model download required).
    this.scene.add(this.heli.group);
    this.heli.group.rotation.order = 'YXZ';

    this.flight = new FlightModel(Object.values(Data.helis)[0]);
    this.chase = new ChaseCamera(this.camera, Data.camera);
    this.chase.setMode(this.cameraMode);
    const cameraBtn = $('cameraBtn');
    if (cameraBtn) cameraBtn.textContent = this.cameraMode === 'CHASE' ? 'CAM: FAR' : 'CAM: CLOSE';

    this.targeting = new TargetingSystem(this.scene, this.mission, Data.units);
    this.enemyAI = new EnemyAISystem(this.scene, this.targeting, () => this.audio.impact());
    this.campaign = new CampaignSystem(this.scene, this.mission, this.targeting);
    this.weapons = new WeaponSystem(
      this.scene,
      Data.weapons,
      (amount) => this.chase.shake(amount),
      this.targeting,
      this.quality.preset,
    );
    if (weaponId) this.weapons.select(weaponId);

    this.aimYaw = 0;
    this.aimPitch = 0;
    if (this.gyro.settings.enabled && this.gyro.settings.controlMode === 'gyro' && this.gyro.permissionState === 'granted') {
      this.gyro.calibrate();
    }

    this.resetFlight();
    this.applyQuality();
    this.refreshButtons();
    this.syncSoundButton();
    this.syncFullscreenButtons();
    this.syncPauseGyroUI();

    await this.warmup('Compiling shaders...', 0.45);
    this.showLoading(false);

    this.mode = 'PLAYING';
    this.setGameplayHudVisible(true);
    this.recenterAim();
    this.audio.setEngineActive(true);
    this.fps.reset();
    this.accum = 0;

    if (runBenchmark) this.startBenchmark();

    this.running = true;
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  disposeMission() {
    this.bench.active = false;
    if (this.weapons) { this.weapons.dispose(); this.weapons = null; }
    if (this.enemyAI) { this.enemyAI.dispose(); this.enemyAI = null; }
    if (this.targeting) { this.targeting.dispose(); this.targeting = null; }
    if (this.campaign) { this.campaign.dispose(); this.campaign = null; }
    if (this.scene && (!this.hangar || this.scene !== this.hangar.scene)) {
      this.scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose?.();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => m.dispose?.());
        }
      });
    }
    this.heli = null;
    this.flight = null;
    this.chase = null;
    this.sun = null;
    this.worldUpdate = null;
    this.worldSetQuality = null;
    this.heightAt = () => 0;
    this.renderer.renderLists?.dispose?.();
  }

  togglePause(forceState = null) {
    if (this.mode !== 'PLAYING' && this.mode !== 'PAUSED') return;
    const shouldPause = forceState !== null ? !!forceState : this.mode === 'PLAYING';
    if (shouldPause && this.mode === 'PLAYING') {
      this.mode = 'PAUSED';
      this.audio.setEngineActive(false);
      this.input?.reset();
      this.syncPauseGyroUI();
      $('pauseOverlay')?.classList.remove('hidden');
    } else if (!shouldPause && this.mode === 'PAUSED') {
      $('pauseOverlay')?.classList.add('hidden');
      this.mode = 'PLAYING';
      this.audio.setEngineActive(true);
      this.last = performance.now();
    }
  }

  recenterAim() {
    this.aimYaw = 0;
    this.aimPitch = 0;
    this.gyro.recenter();
    const reticle = $('aimReticle');
    if (reticle) {
      reticle.style.left = '50%';
      reticle.style.top = '50%';
      reticle.classList.toggle('locked', (this.targeting?.lock ?? 0) >= 1);
    }
  }

  resetFlight() {
    this.flight.reset(this.mission.start);
    this.aimYaw = 0;
    this.aimPitch = 0;
    this.applyHeliTransform();
    this.chase.snap(this.flight.pos, this.flight.yaw);
  }

  // Compile shaders and render a few frames before showing the game.
  async warmup(label, from) {
    this.setLoading(label, from);
    this.renderer.compile(this.scene, this.camera);
    const n = 5;
    for (let i = 0; i < n; i++) {
      this.renderer.render(this.scene, this.camera);
      this.setLoading('Preparing graphics...', from + (0.55 * (i + 1)) / n);
      await nextFrame();
    }
  }

  // ---------- quality ----------
  applyQuality() {
    const p = this.quality.preset;
    this.renderer.shadowMap.enabled = p.shadows;

    if (this.hangar && this.scene === this.hangar.scene) {
      this.hangar.applyQuality(this.quality.name, p);
      this.resize();
      return;
    }

    this.camera.far = p.far;
    this.camera.updateProjectionMatrix();
    const hadShadowCast = this.sun ? this.sun.castShadow : p.shadows;
    if (this.worldSetQuality) {
      this.worldSetQuality(p, this.maxAnisotropy);
    } else if (this.scene.fog) {
      this.scene.fog.near = p.far * 0.28;
      this.scene.fog.far = p.far * 0.94;
    }
    if (this.weapons) this.weapons.setQuality(p);
    if (this.sun && hadShadowCast !== p.shadows) {
      this.scene.traverse((o) => {
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true));
      });
    }
    this.resize();
  }

  resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const deviceDpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelBudgetScale = Math.sqrt(this.quality.preset.pixelBudget / (w * h));
    const minScale = this.quality.preset.minScale ?? 0.72;
    const safeScale = Math.max(minScale, Math.min(this.quality.scale, deviceDpr, Math.max(minScale, pixelBudgetScale)));
    this.renderer.setPixelRatio(safeScale);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  async changeQuality(name) {
    if (this.bench.active) return;
    if (this.mode === 'MENU') {
      this.quality.set(name);
      this.applyQuality();
      this.refreshButtons();
      return;
    }
    this.running = false;
    this.showLoading(true);
    this.quality.set(name);
    this.applyQuality();
    this.refreshButtons();
    await this.warmup('Applying ' + name + '...', 0.2);
    this.fps.reset();
    this.showLoading(false);
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- UI ----------
  syncSoundButton() {
    const soundBtn = $('soundBtn');
    if (soundBtn) {
      soundBtn.textContent = this.audio.enabled ? 'SFX ON' : 'SFX OFF';
      soundBtn.classList.toggle('active', this.audio.enabled);
    }
  }

  syncFullscreenButtons() {
    const active = isFullscreenActive();
    const menuFsBtn = $('menuFullscreenBtn');
    const menuFsText = $('menuFullscreenText');
    if (menuFsBtn) menuFsBtn.classList.toggle('active', active);
    if (menuFsText) menuFsText.textContent = active ? 'EXIT FS' : 'FULLSCREEN';

    const hudFsBtn = $('fullscreenBtn');
    if (hudFsBtn) {
      hudFsBtn.textContent = active ? 'EXIT FS' : 'FS';
      hudFsBtn.classList.toggle('active', active);
    }
  }

  syncPauseGyroUI() {
    const statusEl = $('pauseGyroStatus');
    const toggleBtn = $('pauseGyroToggleBtn');
    const info = this.gyro.getStatusInfo();
    if (statusEl) statusEl.textContent = info.text;
    if (toggleBtn) {
      const enabled = this.gyro.settings.enabled && this.gyro.settings.controlMode === 'gyro';
      toggleBtn.textContent = enabled ? 'GYRO: ON' : 'GYRO: OFF';
      toggleBtn.classList.toggle('active', enabled);
    }
  }

  bindUI() {
    if (this.uiBound) return;
    this.uiBound = true;

    document.querySelectorAll('button[data-q]').forEach((b) =>
      b.addEventListener('click', () => this.changeQuality(b.dataset.q)));

    $('benchBtn')?.addEventListener('click', () => {
      this.togglePause(false);
      this.startBenchmark();
    });

    $('diagBtn')?.addEventListener('click', () => {
      this.audio.uiClick();
      this.diagnosticsEnabled = !this.diagnosticsEnabled;
      this.syncStatsVisibility();
    });

    const cameraBtn = $('cameraBtn');
    if (cameraBtn) cameraBtn.addEventListener('click', () => {
      if (!this.chase || !this.flight) return;
      const mode = this.chase.toggleMode();
      this.cameraMode = mode;
      cameraBtn.textContent = mode === 'CHASE' ? 'CAM: FAR' : 'CAM: CLOSE';
      this.chase.snap(this.flight.pos, this.flight.yaw);
    });

    const resetBtn = $('resetCamBtn');
    if (resetBtn) resetBtn.addEventListener('click', () => {
      if (this.chase && this.flight) this.chase.snap(this.flight.pos, this.flight.yaw);
    });

    $('recenterBtn')?.addEventListener('click', () => {
      this.audio.uiClick(560);
      this.recenterAim();
    });

    const handleFullscreen = async () => {
      this.audio.uiClick(600);
      await toggleFullscreenLandscape();
      this.syncFullscreenButtons();
    };
    $('menuFullscreenBtn')?.addEventListener('click', handleFullscreen);
    $('fullscreenBtn')?.addEventListener('click', handleFullscreen);
    onFullscreenChange(() => this.syncFullscreenButtons());
    this.syncFullscreenButtons();

    $('benchResult')?.addEventListener('click', () => $('benchResult')?.classList.add('hidden'));
    document.querySelectorAll('[data-weapon]').forEach((b) => b.addEventListener('click', () => this.weapons?.select(b.dataset.weapon)));

    $('profileBtn')?.addEventListener('click', () => {
      this.togglePause(false);
      this.campaign?.toggleProfile();
    });

    const soundBtn = $('soundBtn'), volume = $('soundVolume');
    soundBtn?.addEventListener('click', async () => {
      await this.audio.resume();
      if (!this.audio.unlocked) return;
      this.audio.setEnabled(!this.audio.enabled);
      this.syncSoundButton();
    });
    volume?.addEventListener('input', () => this.audio.setVolume(volume.value));

    $('pauseBtn')?.addEventListener('click', () => this.togglePause());
    $('pauseResumeBtn')?.addEventListener('click', () => this.togglePause(false));
    $('pauseReturnMenuBtn')?.addEventListener('click', () => {
      this.campaign?.saveProgress();
      this.enterMenu(false);
    });

    $('pauseGyroToggleBtn')?.addEventListener('click', async () => {
      this.audio.uiClick();
      const next = !(this.gyro.settings.enabled && this.gyro.settings.controlMode === 'gyro');
      this.gyro.setControlMode(next ? 'gyro' : 'touch');
      if (next && this.gyro.requiresPermission && this.gyro.permissionState === 'prompt') {
        await this.gyro.requestAndStart();
      }
      this.syncPauseGyroUI();
    });
    $('pauseCalibrateBtn')?.addEventListener('click', async () => {
      this.audio.uiClick(620);
      await this.gyro.requestAndStart();
      this.recenterAim();
      this.syncPauseGyroUI();
    });
    $('pauseRecenterBtn')?.addEventListener('click', () => {
      this.audio.uiClick(560);
      this.recenterAim();
      this.syncPauseGyroUI();
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && (this.mode === 'PLAYING' || this.mode === 'PAUSED')) {
        this.togglePause();
      }
    });
  }

  refreshButtons() {
    document.querySelectorAll('button[data-q]').forEach((b) =>
      b.classList.toggle('active', b.dataset.q === this.quality.name));
  }

  // ---------- benchmark (autopilot flies a fixed loop so runs are comparable) ----------
  startBenchmark() {
    if (this.bench.active || this.mode !== 'PLAYING') return;
    $('benchResult')?.classList.add('hidden');
    this.resetFlight();
    this.bench = { active: true, t: 0, frames: [] };
    this.fps.reset();
    this.syncStatsVisibility();
  }

  finishBenchmark() {
    const f = this.bench.frames;
    this.bench.active = false;
    this.syncStatsVisibility();
    if (!f.length) return;
    const sum = f.reduce((a, b) => a + b, 0);
    const sorted = [...f].sort((a, b) => a - b);
    const avg = f.length / sum;
    const low1 = 1 / sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))];
    const min = 1 / sorted[sorted.length - 1];
    const el = $('benchResult');
    if (el) {
      el.textContent =
        `BENCHMARK (${this.quality.name}, scale ${this.quality.scale.toFixed(2)})\n` +
        `Avg FPS: ${avg.toFixed(1)}\n1% low: ${low1.toFixed(1)}\nMin FPS: ${min.toFixed(1)}\n` +
        `AI enemies: ${this.enemyAI?.getDiagnostics().activeEnemies ?? 0} | AI shots: ${this.enemyAI?.getDiagnostics().shotsFired ?? 0}\n` +
        `AI hits: ${this.enemyAI?.getDiagnostics().hits ?? 0} | Player HP: ${this.enemyAI?.getDiagnostics().playerHp ?? 100}%\n` +
        `(tap to close)`;
      el.classList.remove('hidden');
    }
  }

  autopilot() {
    return { throttle: 0.8, turn: 0.22, climb: 0, fire: false };
  }

  // ---------- simulation ----------
  applyHeliTransform() {
    const f = this.flight, g = this.heli.group;
    g.position.copy(f.pos);
    g.rotation.y = f.yaw;
    g.rotation.x = f.pitch;
    g.rotation.z = f.bank;
  }

  step(dt) {
    const input = this.bench.active ? this.autopilot() : this.input.poll();
    this.flight.update(dt, input, this.heightAt);
    const power = 0.85 + 0.25 * this.flight.speedNorm + 0.1 * Math.abs(input.climb);
    this.heli.update(dt, power);
    this.applyHeliTransform();

    this.gyro.update(dt);
    const gyroActive = this.gyro.isGyroActive();
    this.input.setTouchAimEnabled(!gyroActive && !this.bench.active);

    if (this.bench.active) {
      this.aimYaw = 0;
      this.aimPitch = 0;
    } else if (gyroActive) {
      this.aimYaw = this.gyro.aimYaw;
      this.aimPitch = this.gyro.aimPitch;
    } else {
      const { dx, dy } = this.input.consumeAimDelta();
      const sens = this.gyro.settings.sensitivity;
      const inv = this.gyro.settings.invertY ? -1 : 1;
      if (dx !== 0 || dy !== 0) {
        this.aimYaw = Math.max(-0.62, Math.min(0.62, this.aimYaw - dx * 0.0028 * this.gyro.settings.sensX * sens));
        this.aimPitch = Math.max(-0.42, Math.min(0.38, this.aimPitch - dy * 0.0024 * this.gyro.settings.sensY * sens * inv));
      }
      const k = this.input.keys;
      const ky = (k.has('KeyJ') ? 1 : 0) - (k.has('KeyL') ? 1 : 0);
      const kp = (k.has('KeyI') ? 1 : 0) - (k.has('KeyK') ? 1 : 0);
      if (ky) this.aimYaw = Math.max(-0.62, Math.min(0.62, this.aimYaw + ky * 1.15 * sens * dt));
      if (kp) this.aimPitch = Math.max(-0.42, Math.min(0.38, this.aimPitch + kp * 0.95 * sens * inv * dt));
    }

    const aimWorldYaw = this.flight.yaw + this.aimYaw;
    const cosPitch = Math.cos(this.aimPitch);
    this.aimDir.set(
      Math.sin(aimWorldYaw) * cosPitch,
      Math.sin(this.aimPitch),
      Math.cos(aimWorldYaw) * cosPitch,
    ).normalize();
    this.aimTargetPoint.copy(this.flight.pos).addScaledVector(this.aimDir, 240);

    this.targeting.update(dt, this.flight.pos, this.flight.yaw, this.heli, this.aimDir);
    this.targeting.updateWreckEffects(dt);
    this.campaign?.update(dt, this.flight.pos);
    this.enemyAI.update(dt, this.flight.pos, this.flight.yaw);
    const prevShots = this.weapons.shotsCreated;
    this.weapons.update(dt, input, this.heli, this.heightAt, this.aimDir, this.aimTargetPoint);
    if (this.weapons.shotsCreated > prevShots) {
      this.audio.shot(this.weapons.currentId?.includes('missile') ? 'missile' : this.weapons.currentId?.includes('rocket') ? 'rocket' : 'gun');
    }
    this.audio.engine(this.flight.speedNorm);
  }

  updateAimReticle() {
    const reticle = $('aimReticle');
    const fireBtn = $('fireBtn');
    const isFiring = (this.weapons?.firingFlash ?? 0) > 0;
    if (fireBtn) fireBtn.classList.toggle('firing', isFiring);
    if (!reticle || this.mode !== 'PLAYING') return;
    this.aimProjected.copy(this.aimTargetPoint).project(this.camera);
    if (this.aimProjected.z <= 1) {
      const px = Math.max(12, Math.min(88, (this.aimProjected.x * 0.5 + 0.5) * 100));
      const py = Math.max(14, Math.min(86, (-this.aimProjected.y * 0.5 + 0.5) * 100));
      reticle.style.left = `${px.toFixed(2)}%`;
      reticle.style.top = `${py.toFixed(2)}%`;
    }
    reticle.classList.toggle('locked', (this.targeting?.lock ?? 0) >= 1);
    reticle.classList.toggle('firing', isFiring);
  }

  // ---------- main loop ----------
  frame(now) {
    if (!this.running) return;
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;

    if (this.mode === 'MENU' && this.hangar) {
      this.menuElapsed += dt;
      this.hangar.update(dt, this.menuElapsed);
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame((t) => this.frame(t));
      return;
    }

    if (this.mode === 'PAUSED') {
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame((t) => this.frame(t));
      return;
    }

    this.fps.push(dt);

    this.accum += dt;
    let steps = 0;
    while (this.accum >= FIXED_DT && steps < 3) {
      this.step(FIXED_DT);
      this.accum -= FIXED_DT;
      steps++;
    }
    if (steps === 3 && this.accum >= FIXED_DT) this.accum = 0; // prevent a low-end device spiral of death

    if (this.sun && this.flight) {
      const sx = Math.round(this.flight.pos.x * 0.5) * 2;
      const sy = Math.round(this.flight.pos.y * 0.5) * 2;
      const sz = Math.round(this.flight.pos.z * 0.5) * 2;
      this.sun.position.set(sx + 120, sy + 180, sz - 80);
      this.sun.target.position.set(sx, sy, sz);
    }

    this.chase.update(dt, this.flight.pos, this.flight.yaw, this.flight.speedNorm, this.heightAt, this.flight, this.aimYaw, this.aimPitch);
    if (this.worldUpdate) this.worldUpdate(now / 1000);
    this.renderer.render(this.scene, this.camera);
    this.updateAimReticle();

    if (this.bench.active) {
      this.bench.t += dt;
      if (this.bench.t > BENCH_SKIP) this.bench.frames.push(dt);
      if (this.bench.t >= BENCH_TOTAL) this.finishBenchmark();
    } else if (this.quality.dynamic(this.fps.avg, dt)) {
      this.resize();
    }

    this.statsTimer += dt;
    if (this.statsTimer > 0.25) {
      this.statsTimer = 0;
      this.updateStats();
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  updateStats() {
    if (this.diagnosticsEnabled || this.bench.active) {
      const info = this.renderer.info.render;
      const statsMain = $('statsMain');
      const statsSub = $('statsSub');
      if (statsMain) statsMain.textContent = `${this.fps.avg.toFixed(0)} FPS`;
      const bench = this.bench.active ? ` | BENCH ${Math.max(0, Math.ceil(BENCH_TOTAL - this.bench.t))}s` : '';
      if (statsSub) {
        statsSub.textContent =
          `min ${this.fps.min.toFixed(0)} | ${this.quality.name} x${this.quality.scale.toFixed(2)} | ` +
          `DRW ${info.calls} | TRI ${(info.triangles / 1000).toFixed(1)}K | AI ${this.enemyAI?.activeEnemies ?? 0}${bench}`;
      }
    }
    const f = this.flight;
    const speedKmh = Math.round(Math.abs(f.fwdSpeed) * 3.6);
    const flightInfo = $('flightInfo');
    if (flightInfo) flightInfo.textContent = `ALT ${Math.round(f.pos.y)} m · SPD ${speedKmh} km/h`;
    const terrainClearance = f.pos.y - this.heightAt(f.pos.x, f.pos.z);
    const status = $('flightStatus');
    if (status) {
      const low = terrainClearance < 18;
      const fast = speedKmh > 245;
      status.classList.toggle('warning', low || fast);
      status.classList.toggle('stable', !(low || fast));
      status.textContent = low ? 'WARNING: TERRAIN' : (fast ? 'CAUTION: HIGH SPEED' : 'FLIGHT STATUS: STABLE');
    }
  }
}
