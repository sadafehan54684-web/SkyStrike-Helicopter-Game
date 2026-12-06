import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Lightweight pooled-style projectile/effect manager. No external assets required.
export class WeaponSystem {
  constructor(scene, definitions, onShake = null, targeting = null, quality = null) {
    this.scene = scene;
    this.onShake = onShake;
    this.targeting = targeting;
    this.maxProjectiles = quality?.maxProjectiles ?? 36;
    this.maxEffects = quality?.maxEffects ?? 90;
    this.maxTrailEffects = quality?.particles ?? 130;
    this.defs = definitions;
    this.order = ['gun_20mm', 'rocket_70', 'missile_guided'];
    this.index = 0;
    this.cooldown = 0;
    this.projectiles = [];
    this.impacts = [];
    this.ammo = { gun_20mm: -1, rocket_70: 12, missile_guided: 6 };
    this.tmpDir = new THREE.Vector3();
    this.tmpPos = new THREE.Vector3();
    this.tmpQuat = new THREE.Quaternion();
    this.colors = { gun_20mm: 0xffd58a, rocket_70: 0xff8a32, missile_guided: 0xffb04a };
    this.recoil = 0;
    this.updateHud();
  }
  setQuality(preset) {
    if (!preset) return;
    this.maxProjectiles = preset.maxProjectiles;
    this.maxEffects = preset.maxEffects;
    this.maxTrailEffects = preset.particles;
    while (this.projectiles.length > this.maxProjectiles) {
      const p = this.projectiles.pop(); this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose();
    }
    while (this.impacts.length > this.maxEffects) {
      const e = this.impacts.shift(); this.scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose();
    }
  }
  get currentId() { return this.order[this.index]; }
  get current() { return this.defs[this.currentId]; }
  select(id) { const i = this.order.indexOf(id); if (i >= 0) { this.index = i; this.updateHud(); } }
  next() { this.index = (this.index + 1) % this.order.length; this.updateHud(); }
  updateHud() {
    const name = document.getElementById('weaponName');
    const ammo = document.getElementById('weaponAmmo');
    const buttons = document.querySelectorAll('[data-weapon]');
    if (name) name.textContent = this.current.name.toUpperCase();
    if (ammo) ammo.textContent = this.ammo[this.currentId] < 0 ? 'AMMO: ∞' : `AMMO: ${this.ammo[this.currentId]}`;
    buttons.forEach(b => b.classList.toggle('active', b.dataset.weapon === this.currentId));
  }
  fire(heli) {
    const def = this.current;
    const lockedTarget = this.targeting?.selected;
    if (def.type === 'missile' && (!lockedTarget || !lockedTarget.alive || this.targeting.lock < 1)) return;
    if (this.cooldown > 0 || (this.ammo[this.currentId] === 0) || this.projectiles.length >= this.maxProjectiles) return;
    this.cooldown = 1 / Math.max(0.1, def.fireRate);
    if (this.ammo[this.currentId] > 0) this.ammo[this.currentId]--;
    heli.group.updateMatrixWorld(true);
    const origin = heli.group.localToWorld(new THREE.Vector3(0, -0.12, -3.2));
    const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(heli.group.quaternion).normalize();
    const isGun = def.type === 'gun';
    const radius = isGun ? 0.075 : (def.type === 'rocket' ? 0.16 : 0.19);
    const length = isGun ? 0.5 : (def.type === 'rocket' ? 1.25 : 1.55);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.72, radius, length, 6),
      new THREE.MeshBasicMaterial({ color: this.colors[this.currentId] })
    );
    mesh.position.copy(origin).addScaledVector(direction, 1.0);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    this.scene.add(mesh);
    const flash = new THREE.Mesh(new THREE.SphereGeometry(isGun ? 0.24 : 0.32, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.8 }));
    flash.position.copy(origin);
    this.addEffect(flash, 0.075, 'muzzle');
    this.projectiles.push({ mesh, dir: direction, speed: def.speed, life: def.range / def.speed, maxLife: def.range / def.speed, damage: def.damage, type: def.type, trail: 0, target: def.type === 'missile' ? lockedTarget : null, turnRate: def.turnRate || 0 });
    this.recoil = Math.min(1, this.recoil + (isGun ? 0.12 : 0.28));
    if (isGun && this.onShake) this.onShake(0.035);
    this.updateHud();
  }
  addEffect(mesh, life, kind, extra = {}) {
    if (this.impacts.length >= this.maxEffects) {
      const old = this.impacts.shift();
      this.scene.remove(old.mesh); old.mesh.geometry.dispose(); old.mesh.material.dispose();
    }
    this.scene.add(mesh);
    this.impacts.push({ mesh, life, max: life, kind, ...extra });
  }
  makeImpact(position, scale = 1, type = 'rocket') {
    // Layered, low-poly blast: hot core, expanding orange shell and ground shock ring.
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.48 * scale, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.95, depthWrite: false }));
    core.position.copy(position);
    this.addEffect(core, 0.22, 'core');
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.8 * scale, 9, 7), new THREE.MeshBasicMaterial({ color: type === 'missile' ? 0xff5a20 : 0xff8a30, transparent: true, opacity: 0.82, depthWrite: false }));
    shell.position.copy(position);
    this.addEffect(shell, 0.72, 'blast');
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.65 * scale, 0.055 * scale, 4, 12), new THREE.MeshBasicMaterial({ color: 0xffc36a, transparent: true, opacity: 0.8, depthWrite: false }));
    ring.rotation.x = Math.PI / 2; ring.position.copy(position); ring.position.y += 0.12;
    this.addEffect(ring, 0.58, 'ring');
    if (this.onShake) this.onShake(type === 'missile' ? 0.75 : 0.42);
  }
  makeSpark(position, color = 0xffb45a) {
    if (this.impacts.length >= this.maxEffects) return;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.055, 5, 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    mesh.position.copy(position);
    const velocity = new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 4, (Math.random() - 0.5) * 5);
    this.addEffect(mesh, 0.32 + Math.random() * 0.24, 'spark', { velocity });
  }
  update(dt, input, heli, heightAt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.recoil = Math.max(0, this.recoil - dt * 3.5);
    if (input.fire) this.fire(heli);
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.type === 'missile' && p.target?.alive) {
        const desired = p.target.group.position.clone().sub(p.mesh.position).normalize();
        const blend = 1 - Math.exp(-Math.max(0.1, p.turnRate) * dt);
        p.dir.lerp(desired, blend).normalize();
        p.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.dir);
      }
      const travel = p.speed * dt;
      p.mesh.position.addScaledVector(p.dir, travel);
      let hitTarget = null;
      if (this.targeting) {
        for (const target of this.targeting.targets) {
          if (!target.alive) continue;
          const hitRadius = target.category === 'ship' ? 13 : (target.category === 'vehicle' ? 4.8 : (target.category === 'structure' ? 5.5 : (target.category === 'air' ? 4.5 : 4.0))); 
          if (p.mesh.position.distanceTo(target.group.position) < hitRadius) { hitTarget = target; break; }
        }
      }
      p.life -= dt;
      // Small, inexpensive warm trail puffs for rockets and missiles.
      if (p.type !== 'gun' && this.impacts.length < Math.min(this.maxEffects, this.maxTrailEffects)) {
        p.trail -= dt;
        if (p.trail <= 0) {
          p.trail = 0.075;
          const puff = new THREE.Mesh(new THREE.SphereGeometry(0.12, 5, 4), new THREE.MeshBasicMaterial({ color: 0xb9b7ad, transparent: true, opacity: 0.38, depthWrite: false }));
          puff.position.copy(p.mesh.position);
          this.addEffect(puff, 0.42, 'smoke');
        }
      }
      const y = p.mesh.position.y;
      if (hitTarget || y <= heightAt(p.mesh.position.x, p.mesh.position.z) + 0.5 || p.life <= 0) {
        if (hitTarget && this.targeting) {
          const destroyed = this.targeting.damage(hitTarget, p.damage);
          // Destroyed units remain as darkened wrecks with persistent fire/smoke.
        }
        if (p.type !== 'gun' || hitTarget) {
          const blastScale = p.type === 'missile' ? 1.8 : 1.25;
          this.makeImpact(p.mesh.position, blastScale, p.type);
          for (let k = 0; k < (p.type === 'missile' ? 9 : 5); k++) this.makeSpark(p.mesh.position);
        }
        this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const e = this.impacts[i]; e.life -= dt;
      const t = clamp(e.life / e.max, 0, 1);
      const age = 1 - t;
      if (e.kind === 'muzzle') { e.mesh.scale.setScalar(0.45 + age * 1.9); e.mesh.material.opacity = 0.8 * t; }
      else if (e.kind === 'smoke') { e.mesh.scale.setScalar(0.65 + age * 2.4); e.mesh.material.opacity = 0.34 * t; e.mesh.position.y += dt * 0.65; }
      else if (e.kind === 'core') { e.mesh.scale.setScalar(0.35 + age * 1.7); e.mesh.material.opacity = 0.95 * t; }
      else if (e.kind === 'blast') { e.mesh.scale.setScalar(0.35 + age * 3.2); e.mesh.material.opacity = 0.82 * t; }
      else if (e.kind === 'ring') { e.mesh.scale.setScalar(0.6 + age * 2.8); e.mesh.material.opacity = 0.8 * t; }
      else if (e.kind === 'spark') { e.mesh.position.addScaledVector(e.velocity, dt); e.velocity.y -= 7 * dt; e.mesh.material.opacity = 0.9 * t; e.mesh.scale.setScalar(0.5 + t * 0.5); }
      if (e.life <= 0) {
        this.scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); this.impacts.splice(i, 1);
      }
    }
  }
  dispose() {
    for (const p of this.projectiles) { this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); }
    for (const e of this.impacts) { this.scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); }
    this.projectiles.length = 0; this.impacts.length = 0;
  }
}
