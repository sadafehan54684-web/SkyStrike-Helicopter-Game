import * as THREE from 'three';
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

const FIXED_DT = 1 / 60;
const BENCH_SKIP = 5;     // seconds ignored at benchmark start
const BENCH_TOTAL = 65;   // 5 s skipped + 60 s measured

const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, powerPreference: 'high-performance', alpha: false,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(Data.camera.fov, 1, 0.5, 1400);
    this.fps = new FpsMeter();
    this.quality = new QualityManager();
    this.input = null;
    this.flight = null;
    this.chase = null;
    this.heli = null;
    this.weapons = null;
    this.targeting = null;
    this.enemyAI = null;
    this.sun = null;
    this.heightAt = () => 0;
    this.mission = null;
    this.campaign = null;
    this.audio = new AudioSystem();
    this.lastProjectileCount = 0;

    this.accum = 0;
    this.last = 0;
    this.statsTimer = 0;
    this.bench = { active: false, t: 0, frames: [] };
    this.running = false;

    window.addEventListener('resize', () => this.resize());
  }

  // ---------- loading ----------
  setLoading(text, p) {
    $('loadText').textContent = text;
    $('loadFill').style.width = Math.round(p * 100) + '%';
  }
  showLoading(show) { $('loading').classList.toggle('hidden', !show); }

  async start() {
    this.showLoading(true);
    this.setLoading('Loading data...', 0.1);
    validateData();

    this.setLoading('Building world...', 0.3);
    this.mission = Object.values(Data.missions)[0];
    const env = Data.environments[this.mission.environment];
    const world = buildWorld(this.scene, env);
    this.sun = world.sun;
    this.worldUpdate = world.update;
    this.heightAt = world.heightAt;

    this.heli = createPlaceholderHeli(); // Phase 3 procedural Viper model (no external model download required).
    this.scene.add(this.heli.group);
    this.heli.group.rotation.order = 'YXZ';

    this.input = new Input();
    this.flight = new FlightModel(Object.values(Data.helis)[0]);
    this.chase = new ChaseCamera(this.camera, Data.camera);
    this.targeting = new TargetingSystem(this.scene, this.mission, Data.units);
    this.enemyAI = new EnemyAISystem(this.scene, this.targeting, () => this.audio.impact());
    this.campaign = new CampaignSystem(this.scene, this.mission, this.targeting);
    this.weapons = new WeaponSystem(this.scene, Data.weapons, (amount) => this.chase.shake(amount), this.targeting, this.quality.preset);
    this.resetFlight();

    this.bindUI();
    this.applyQuality();
    this.refreshButtons();

    await this.warmup('Compiling shaders...', 0.4);
    this.showLoading(false);

    this.running = true;
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  resetFlight() {
    this.flight.reset(this.mission.start);
    this.applyHeliTransform();
    this.chase.snap(this.flight.pos, this.flight.yaw);
  }

  // Compile shaders and render a few frames before showing the game.
  async warmup(label, from) {
    this.setLoading(label, from);
    this.renderer.compile(this.scene, this.camera);
    const n = 6;
    for (let i = 0; i < n; i++) {
      this.renderer.render(this.scene, this.camera);
      this.setLoading('Preparing graphics...', from + (0.6 * (i + 1)) / n);
      await nextFrame();
    }
  }

  // ---------- quality ----------
  applyQuality() {
    const p = this.quality.preset;
    this.camera.far = p.far;
    this.camera.updateProjectionMatrix();
    if (this.scene.fog) { this.scene.fog.near = p.far * 0.2; this.scene.fog.far = p.far * 0.85; }
    this.renderer.shadowMap.enabled = p.shadows;
    if (this.sun && this.sun.shadow) {
      const shadowSize = this.quality.name === 'HIGH' ? 1536 : (this.quality.name === 'MEDIUM' ? 768 : 512);
      this.sun.shadow.mapSize.set(shadowSize, shadowSize);
      this.sun.shadow.needsUpdate = true;
    }
    if (this.weapons) this.weapons.setQuality(p);
    if (this.sun && this.sun.castShadow !== p.shadows) {
      this.sun.castShadow = p.shadows;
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
    const safeScale = Math.max(0.35, Math.min(this.quality.scale, deviceDpr, pixelBudgetScale));
    this.renderer.setPixelRatio(safeScale);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  async changeQuality(name) {
    if (this.bench.active) return;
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
  bindUI() {
    document.querySelectorAll('#topbar button[data-q]').forEach((b) =>
      b.addEventListener('click', () => this.changeQuality(b.dataset.q)));
    $('benchBtn').addEventListener('click', () => this.startBenchmark());
    const cameraBtn = $('cameraBtn');
    if (cameraBtn) cameraBtn.addEventListener('click', () => {
      const mode = this.chase.toggleMode();
      cameraBtn.textContent = mode === 'CHASE' ? 'CAM: FAR' : 'CAM: CLOSE';
      this.chase.snap(this.flight.pos, this.flight.yaw);
    });
    const resetBtn = $('resetCamBtn');
    if (resetBtn) resetBtn.addEventListener('click', () => this.chase.snap(this.flight.pos, this.flight.yaw));
    $('benchResult').addEventListener('click', () => $('benchResult').classList.add('hidden'));
    document.querySelectorAll('[data-weapon]').forEach((b) => b.addEventListener('click', () => this.weapons.select(b.dataset.weapon)));
    const nextWeapon = $('nextWeaponBtn');
    if (nextWeapon) nextWeapon.addEventListener('click', () => this.weapons.next());
    const profileBtn = $('profileBtn');
    profileBtn?.addEventListener('click', () => this.campaign?.toggleProfile());
    const soundBtn = $('soundBtn'), soundPanel = $('soundPanel'), volume = $('soundVolume');
    soundBtn?.addEventListener('click', async () => { await this.audio.resume(); if (!this.audio.unlocked) return; if (soundPanel) soundPanel.classList.toggle('hidden'); this.audio.setEnabled(!this.audio.enabled); soundBtn.textContent = this.audio.enabled ? 'SFX ON' : 'SFX OFF'; soundBtn.classList.toggle('active', this.audio.enabled); });
    volume?.addEventListener('input', () => this.audio.setVolume(volume.value));
  }
  refreshButtons() {
    document.querySelectorAll('#topbar button[data-q]').forEach((b) =>
      b.classList.toggle('active', b.dataset.q === this.quality.name));
  }

  // ---------- benchmark (autopilot flies a fixed loop so runs are comparable) ----------
  startBenchmark() {
    if (this.bench.active) return;
    $('benchResult').classList.add('hidden');
    this.resetFlight();
    this.bench = { active: true, t: 0, frames: [] };
    this.fps.reset();
  }
  finishBenchmark() {
    const f = this.bench.frames;
    this.bench.active = false;
    if (!f.length) return;
    const sum = f.reduce((a, b) => a + b, 0);
    const sorted = [...f].sort((a, b) => a - b);
    const avg = f.length / sum;
    const low1 = 1 / sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))];
    const min = 1 / sorted[sorted.length - 1];
    const el = $('benchResult');
    el.textContent =
      `BENCHMARK (${this.quality.name}, scale ${this.quality.scale.toFixed(2)})\n` +
      `Avg FPS: ${avg.toFixed(1)}\n1% low: ${low1.toFixed(1)}\nMin FPS: ${min.toFixed(1)}\n` +
      `AI enemies: ${this.enemyAI?.getDiagnostics().activeEnemies ?? 0} | AI shots: ${this.enemyAI?.getDiagnostics().shotsFired ?? 0}\n` +
      `AI hits: ${this.enemyAI?.getDiagnostics().hits ?? 0} | Player HP: ${this.enemyAI?.getDiagnostics().playerHp ?? 100}%\n` +
      `(tap to close)`;
    el.classList.remove('hidden');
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
    this.sun.position.set(f.pos.x + 120, f.pos.y + 180, f.pos.z - 80);
    this.sun.target.position.copy(f.pos);
  }

  step(dt) {
    const input = this.bench.active ? this.autopilot() : this.input.poll();
    this.flight.update(dt, input, this.heightAt);
    const power = 0.85 + 0.25 * this.flight.speedNorm + 0.1 * Math.abs(input.climb);
    this.heli.update(dt, power);
    this.applyHeliTransform();
    this.targeting.update(dt, this.flight.pos, this.flight.yaw, this.heli);
    this.campaign?.update(dt, this.flight.pos);
    this.enemyAI.update(dt, this.flight.pos, this.flight.yaw);
    const beforeShots = this.weapons.projectiles.length;
    this.weapons.update(dt, input, this.heli, this.heightAt);
    if (this.weapons.projectiles.length > beforeShots) this.audio.shot(this.weapons.currentId?.includes('missile') ? 'missile' : this.weapons.currentId?.includes('rocket') ? 'rocket' : 'gun');
    this.audio.engine(this.flight.speedNorm);
  }

  // ---------- main loop ----------
  frame(now) {
    if (!this.running) return;
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    this.fps.push(dt);

    this.accum += dt;
    let steps = 0;
    while (this.accum >= FIXED_DT && steps < 3) { this.step(FIXED_DT); this.accum -= FIXED_DT; steps++; }
    if (steps === 3 && this.accum >= FIXED_DT) this.accum = 0; // prevent a low-end device spiral of death
    this.chase.update(dt, this.flight.pos, this.flight.yaw, this.flight.speedNorm, this.heightAt, this.flight);
    if (this.worldUpdate) this.worldUpdate(now / 1000);
    this.renderer.render(this.scene, this.camera);

    if (this.bench.active) {
      this.bench.t += dt;
      if (this.bench.t > BENCH_SKIP) this.bench.frames.push(dt);
      if (this.bench.t >= BENCH_TOTAL) this.finishBenchmark();
    } else if (this.quality.dynamic(this.fps.avg, dt)) {
      this.resize();
    }

    this.statsTimer += dt;
    if (this.statsTimer > 0.25) { this.statsTimer = 0; this.updateStats(); }
    requestAnimationFrame((t) => this.frame(t));
  }

  updateStats() {
    const info = this.renderer.info.render;
    $('statsMain').textContent = `${this.fps.avg.toFixed(0)} FPS`;
    const bench = this.bench.active ? ` | BENCH ${Math.max(0, Math.ceil(BENCH_TOTAL - this.bench.t))}s` : '';
    $('statsSub').textContent =
      `min ${this.fps.min.toFixed(0)} | ${this.quality.name} x${this.quality.scale.toFixed(2)} | ` +
      `DRW ${info.calls} | TRI ${(info.triangles / 1000).toFixed(1)}K | AI ${this.enemyAI?.activeEnemies ?? 0}${bench}`;
    const f = this.flight;
    const speedKmh = Math.round(Math.abs(f.fwdSpeed) * 3.6);
    $('flightInfo').textContent = `ALT ${Math.round(f.pos.y)} m  |  SPD ${speedKmh} km/h`;
    const terrainClearance = f.pos.y - this.heightAt(f.pos.x, f.pos.z);
    const status = $('flightStatus');
    if (status) {
      const low = terrainClearance < 18;
      const fast = speedKmh > 245;
      status.classList.toggle('warning', low || fast);
      status.classList.toggle('stable', !(low || fast));
      status.textContent = low ? 'WARNING: TERRAIN' : (fast ? 'CAUTION: HIGH SPEED' : 'FLIGHT STATUS: STABLE');
    }
    const target = this.targeting?.selected;
    const weaponCount = $('weaponCount');
    if (weaponCount) weaponCount.textContent = `PROJECTILES ${this.weapons.projectiles.length}`;
  }
}
