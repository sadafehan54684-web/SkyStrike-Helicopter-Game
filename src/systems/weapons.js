import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Phase 22: Shared-geometry projectile/effect system integrated with Gyro/Touch aiming.
export class WeaponSystem {
  constructor(scene, definitions, onShake = null, targeting = null, quality = null) {
    this.scene = scene;
    this.onShake = onShake;
    this.targeting = targeting;
    this.maxProjectiles = quality?.maxProjectiles ?? 24;
    this.maxEffects = quality?.maxEffects ?? 56;
    this.maxTrailEffects = quality?.particles ?? 56;
    this.defs = definitions;
    this.order = ['gun_20mm', 'rocket_70', 'missile_guided'];
    this.index = 0;
    this.cooldown = 0;
    this.projectiles = [];
    this.impacts = [];
    this.ammo = { gun_20mm: -1, rocket_70: 12, missile_guided: 6 };
    this.podSide = 1;
    this.tmpDir = new THREE.Vector3();
    this.tmpOrigin = new THREE.Vector3();
    this.tmpUp = new THREE.Vector3(0, 1, 0);
    this.tmpDesired = new THREE.Vector3();
    this.recoil = 0;
    this.firingFlash = 0;
    this.shotsCreated = 0;

    // Shared geometries (eliminates per-shot WebGL buffer allocation & GC churn)
    this.projGeos = {
      gun_20mm: new THREE.CylinderGeometry(0.06, 0.085, 0.8, 5),
      rocket_70: new THREE.CylinderGeometry(0.12, 0.16, 1.35, 6),
      missile_guided: new THREE.CylinderGeometry(0.14, 0.19, 1.65, 6),
    };
    this.projMats = {
      gun_20mm: new THREE.MeshBasicMaterial({ color: 0xffe49c }),
      rocket_70: new THREE.MeshBasicMaterial({ color: 0xff8a32 }),
      missile_guided: new THREE.MeshBasicMaterial({ color: 0xffbe57 }),
    };
    this.effectSphereGeo = new THREE.SphereGeometry(1, 6, 5);
    this.effectRingGeo = new THREE.TorusGeometry(1, 0.09, 4, 12);

    this.updateHud();
  }

  setQuality(preset) {
    if (!preset) return;
    this.maxProjectiles = preset.maxProjectiles;
    this.maxEffects = preset.maxEffects;
    this.maxTrailEffects = preset.particles;
    while (this.projectiles.length > this.maxProjectiles) {
      const p = this.projectiles.pop();
      this.scene.remove(p.mesh);
    }
    while (this.impacts.length > this.maxEffects) {
      const e = this.impacts.shift();
      this.removeEffectMesh(e);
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
    if (ammo) {
      const a = this.ammo[this.currentId];
      ammo.textContent = a < 0 ? '∞' : `${a}`;
      ammo.classList.toggle('empty', a === 0);
    }
    buttons.forEach((b) => b.classList.toggle('active', b.dataset.weapon === this.currentId));
  }

  fire(heli, aimDir = null, aimTargetPoint = null) {
    const def = this.current;
    if (this.cooldown > 0 || this.ammo[this.currentId] === 0 || this.projectiles.length >= this.maxProjectiles) return false;

    const lockedTarget = this.targeting?.selected;
    const isHoming = def.type === 'missile' && lockedTarget && lockedTarget.alive && (this.targeting?.lock ?? 0) >= 1;

    this.cooldown = 1 / Math.max(0.1, def.fireRate);
    if (this.ammo[this.currentId] > 0) this.ammo[this.currentId]--;

    heli.group.updateMatrixWorld(true);
    const isGun = def.type === 'gun';
    const isRocket = def.type === 'rocket';

    if (isGun) {
      this.tmpOrigin.set(0, -0.72, 3.4);
    } else if (isRocket) {
      this.podSide *= -1;
      this.tmpOrigin.set(this.podSide * 1.85, -0.96, 0.45);
    } else {
      this.podSide *= -1;
      this.tmpOrigin.set(this.podSide * 2.45, -0.82, 0.85);
    }
    const origin = heli.group.localToWorld(this.tmpOrigin.clone());

    // Actual projectile trajectory follows Gyro/Touch aim target point or aim direction
    if (aimTargetPoint) {
      this.tmpDir.subVectors(aimTargetPoint, origin).normalize();
    } else if (aimDir) {
      this.tmpDir.copy(aimDir).normalize();
    } else {
      this.tmpDir.set(0, 0, 1).applyQuaternion(heli.group.quaternion).normalize();
    }
    const direction = this.tmpDir.clone();

    const mesh = new THREE.Mesh(this.projGeos[this.currentId], this.projMats[this.currentId]);
    mesh.position.copy(origin).addScaledVector(direction, 0.85);
    mesh.quaternion.setFromUnitVectors(this.tmpUp, direction);
    this.scene.add(mesh);

    // Muzzle flash & rocket/missile launch backblast
    const flash = new THREE.Mesh(
      this.effectSphereGeo,
      new THREE.MeshBasicMaterial({ color: isGun ? 0xffe28a : 0xffaa44, transparent: true, opacity: 0.92, depthWrite: false }),
    );
    flash.position.copy(origin);
    this.addEffect(flash, isGun ? 0.065 : 0.12, 'muzzle', { baseScale: isGun ? 0.3 : 0.46 });

    if (!isGun) {
      const launchSmoke = new THREE.Mesh(
        this.effectSphereGeo,
        new THREE.MeshBasicMaterial({ color: 0xc8c4b8, transparent: true, opacity: 0.5, depthWrite: false }),
      );
      launchSmoke.position.copy(origin).addScaledVector(direction, -0.65);
      this.addEffect(launchSmoke, 0.4, 'smoke', { baseScale: 0.34 });
    }

    this.projectiles.push({
      mesh,
      dir: direction,
      speed: def.speed,
      life: def.range / def.speed,
      maxLife: def.range / def.speed,
      damage: def.damage,
      type: def.type,
      trail: 0,
      target: isHoming ? lockedTarget : null,
      turnRate: def.turnRate || 0,
    });

    this.shotsCreated += 1;
    this.firingFlash = 0.09;
    this.recoil = Math.min(1, this.recoil + (isGun ? 0.24 : 0.45));
    if (this.onShake) this.onShake(isGun ? 0.032 : 0.08);
    this.updateHud();
    return true;
  }

  addEffect(mesh, life, kind, extra = {}) {
    if (this.impacts.length >= this.maxEffects) {
      const old = this.impacts.shift();
      this.removeEffectMesh(old);
    }
    if (extra.baseScale) mesh.scale.setScalar(extra.baseScale);
    this.scene.add(mesh);
    this.impacts.push({ mesh, life, max: life, kind, baseScale: extra.baseScale || 1, ...extra });
  }

  removeEffectMesh(effect) {
    this.scene.remove(effect.mesh);
    effect.mesh.material.dispose();
  }

  makeBulletImpact(position, hitArmor = false) {
    const sparkColor = hitArmor ? 0xffd26a : 0xc5b89a;
    const puff = new THREE.Mesh(
      this.effectSphereGeo,
      new THREE.MeshBasicMaterial({ color: sparkColor, transparent: true, opacity: 0.72, depthWrite: false }),
    );
    puff.position.copy(position);
    this.addEffect(puff, 0.2, hitArmor ? 'core' : 'dust', { baseScale: hitArmor ? 0.24 : 0.34 });
    for (let k = 0; k < (hitArmor ? 2 : 1); k++) this.makeSpark(position, sparkColor);
  }

  makeImpact(position, scale = 1, type = 'rocket') {
    const core = new THREE.Mesh(
      this.effectSphereGeo,
      new THREE.MeshBasicMaterial({ color: 0xfff3ba, transparent: true, opacity: 0.96, depthWrite: false }),
    );
    core.position.copy(position);
    this.addEffect(core, 0.22, 'core', { baseScale: 0.52 * scale });

    const shell = new THREE.Mesh(
      this.effectSphereGeo,
      new THREE.MeshBasicMaterial({ color: type === 'missile' ? 0xff551c : 0xff8a30, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    shell.position.copy(position);
    this.addEffect(shell, 0.68, 'blast', { baseScale: 0.88 * scale });

    const plume = new THREE.Mesh(
      this.effectSphereGeo,
      new THREE.MeshBasicMaterial({ color: 0x3b3d3a, transparent: true, opacity: 0.5, depthWrite: false }),
    );
    plume.position.copy(position).y += 0.4 * scale;
    this.addEffect(plume, 0.9, 'plume', { baseScale: 0.72 * scale });

    const ring = new THREE.Mesh(
      this.effectRingGeo,
      new THREE.MeshBasicMaterial({ color: 0xffc76e, transparent: true, opacity: 0.82, depthWrite: false }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.copy(position);
    ring.position.y += 0.14;
    this.addEffect(ring, 0.52, 'ring', { baseScale: 0.68 * scale });

    if (this.onShake) this.onShake(type === 'missile' ? 0.75 : 0.42);
  }

  makeSpark(position, color = 0xffb45a) {
    if (this.impacts.length >= this.maxEffects) return;
    const mesh = new THREE.Mesh(
      this.effectSphereGeo,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthWrite: false }),
    );
    mesh.position.copy(position);
    const velocity = new THREE.Vector3((Math.random() - 0.5) * 6, 1.5 + Math.random() * 4.5, (Math.random() - 0.5) * 6);
    this.addEffect(mesh, 0.28 + Math.random() * 0.2, 'spark', { velocity, baseScale: 0.065 });
  }

  update(dt, input, heli, heightAt, aimDir = null, aimTargetPoint = null) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.recoil = Math.max(0, this.recoil - dt * 4.2);
    this.firingFlash = Math.max(0, this.firingFlash - dt);
    heli.setRecoil?.(this.recoil);

    if (input.fire) this.fire(heli, aimDir, aimTargetPoint);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.type === 'missile' && p.target?.alive) {
        this.tmpDesired.copy(p.target.group.position).sub(p.mesh.position).normalize();
        const blend = 1 - Math.exp(-Math.max(0.1, p.turnRate) * dt);
        p.dir.lerp(this.tmpDesired, blend).normalize();
        p.mesh.quaternion.setFromUnitVectors(this.tmpUp, p.dir);
      }
      const travel = p.speed * dt;
      p.mesh.position.addScaledVector(p.dir, travel);

      let hitTarget = null;
      if (this.targeting) {
        for (const target of this.targeting.targets) {
          if (!target.alive) continue;
          const hitRadius =
            target.category === 'ship'
              ? 13
              : target.category === 'vehicle'
                ? 4.8
                : target.category === 'structure'
                  ? 5.5
                  : target.category === 'air'
                    ? 4.5
                    : 4.0;
          if (p.mesh.position.distanceTo(target.group.position) < hitRadius) {
            hitTarget = target;
            break;
          }
        }
      }

      p.life -= dt;

      // Rocket & missile smoke trail puffs
      if (p.type !== 'gun' && this.impacts.length < Math.min(this.maxEffects, this.maxTrailEffects)) {
        p.trail -= dt;
        if (p.trail <= 0) {
          p.trail = p.type === 'missile' ? 0.06 : 0.085;
          const puff = new THREE.Mesh(
            this.effectSphereGeo,
            new THREE.MeshBasicMaterial({ color: 0xc6c3b8, transparent: true, opacity: 0.42, depthWrite: false }),
          );
          puff.position.copy(p.mesh.position);
          this.addEffect(puff, p.type === 'missile' ? 0.55 : 0.38, 'smoke', { baseScale: p.type === 'missile' ? 0.16 : 0.12 });
        }
      }

      const y = p.mesh.position.y;
      const groundY = heightAt(p.mesh.position.x, p.mesh.position.z);
      if (hitTarget || y <= groundY + 0.5 || p.life <= 0) {
        let destroyed = false;
        if (hitTarget && this.targeting) {
          destroyed = this.targeting.damage(hitTarget, p.damage);
        }
        if (p.type !== 'gun' || destroyed) {
          const blastScale = destroyed ? 2.0 : p.type === 'missile' ? 1.8 : 1.2;
          this.makeImpact(p.mesh.position, blastScale, p.type);
          const sparkCount = p.type === 'missile' || destroyed ? 6 : 4;
          for (let k = 0; k < sparkCount; k++) this.makeSpark(p.mesh.position);
        } else if (p.life > 0) {
          this.makeBulletImpact(p.mesh.position, !!hitTarget);
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const e = this.impacts[i];
      e.life -= dt;
      const t = clamp(e.life / e.max, 0, 1);
      const age = 1 - t;
      const bs = e.baseScale;
      if (e.kind === 'muzzle') { e.mesh.scale.setScalar(bs * (0.5 + age * 1.9)); e.mesh.material.opacity = 0.88 * t; }
      else if (e.kind === 'smoke') { e.mesh.scale.setScalar(bs * (0.7 + age * 2.5)); e.mesh.material.opacity = 0.4 * t; e.mesh.position.y += dt * 0.7; }
      else if (e.kind === 'dust') { e.mesh.scale.setScalar(bs * (0.75 + age * 2.4)); e.mesh.material.opacity = 0.48 * t; e.mesh.position.y += dt * 1.1; }
      else if (e.kind === 'plume') { e.mesh.scale.setScalar(bs * (0.9 + age * 3.0)); e.mesh.material.opacity = 0.52 * t; e.mesh.position.y += dt * 2.1; }
      else if (e.kind === 'core') { e.mesh.scale.setScalar(bs * (0.38 + age * 1.8)); e.mesh.material.opacity = 0.96 * t; }
      else if (e.kind === 'blast') { e.mesh.scale.setScalar(bs * (0.38 + age * 3.3)); e.mesh.material.opacity = 0.84 * t; }
      else if (e.kind === 'ring') { e.mesh.scale.setScalar(bs * (0.6 + age * 3.0)); e.mesh.material.opacity = 0.82 * t; }
      else if (e.kind === 'spark') {
        e.mesh.position.addScaledVector(e.velocity, dt);
        e.velocity.y -= 7.5 * dt;
        e.mesh.material.opacity = 0.92 * t;
        e.mesh.scale.setScalar(bs * (0.45 + t * 0.55));
      }
      if (e.life <= 0) {
        this.removeEffectMesh(e);
        this.impacts.splice(i, 1);
      }
    }
  }

  dispose() {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    for (const e of this.impacts) this.removeEffectMesh(e);
    this.projectiles.length = 0;
    this.impacts.length = 0;
    Object.values(this.projGeos).forEach((g) => g.dispose());
    Object.values(this.projMats).forEach((m) => m.dispose());
    this.effectSphereGeo.dispose();
    this.effectRingGeo.dispose();
  }
}
