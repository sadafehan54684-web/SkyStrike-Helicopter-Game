import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Pooled combat projectile, tracer, muzzle-flash & explosion system.
// Zero per-shot material/geometry allocations for 2GB/4GB Android performance.
export class WeaponSystem {
  constructor(scene, definitions, onShake = null, targeting = null, quality = null) {
    this.scene = scene;
    this.onShake = onShake;
    this.targeting = targeting;
    this.maxProjectiles = quality?.maxProjectiles ?? 24;
    this.maxEffects = quality?.maxEffects ?? 56;
    this.maxTrailEffects = quality?.particles ?? 56;
    this.poolCapacity = Math.max(68, this.maxEffects);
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

    // Shared projectile geometries & materials (axis +Y is forward)
    this.projGeos = {
      gun_20mm: new THREE.CylinderGeometry(0.055, 0.105, 3.0, 5),
      rocket_body: new THREE.CylinderGeometry(0.11, 0.12, 1.15, 6),
      rocket_nose: new THREE.ConeGeometry(0.115, 0.34, 6),
      rocket_flame: new THREE.ConeGeometry(0.11, 0.55, 6),
      missile_body: new THREE.CylinderGeometry(0.13, 0.14, 1.45, 7),
      missile_nose: new THREE.ConeGeometry(0.135, 0.42, 7),
      missile_fin: new THREE.BoxGeometry(0.46, 0.22, 0.04),
      missile_flame: new THREE.ConeGeometry(0.13, 0.68, 6),
    };
    this.projGeos.rocket_nose.translate(0, 0.74, 0);
    this.projGeos.rocket_flame.rotateX(Math.PI);
    this.projGeos.rocket_flame.translate(0, -0.82, 0);
    this.projGeos.missile_nose.translate(0, 0.93, 0);
    this.projGeos.missile_flame.rotateX(Math.PI);
    this.projGeos.missile_flame.translate(0, -1.04, 0);

    this.projMats = {
      gun_20mm: new THREE.MeshBasicMaterial({ color: 0xffea9f }),
      ordnanceBody: new THREE.MeshStandardMaterial({ color: 0xd8dcd2, roughness: 0.45, metalness: 0.35 }),
      rocketHead: new THREE.MeshStandardMaterial({ color: 0xb85232, roughness: 0.5, metalness: 0.25 }),
      missileHead: new THREE.MeshStandardMaterial({ color: 0x3b443e, roughness: 0.45, metalness: 0.4 }),
      thruster: new THREE.MeshBasicMaterial({ color: 0xffb347 }),
    };

    // Pooled effect geometries & pre-allocated reusable effect slots
    this.effectSphereGeo = new THREE.SphereGeometry(1, 6, 5);
    this.effectRingGeo = new THREE.TorusGeometry(1, 0.09, 4, 12);
    this.effectBoxGeo = new THREE.BoxGeometry(1, 1, 1);

    this.spherePool = [];
    for (let i = 0; i < this.poolCapacity; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false });
      const mesh = new THREE.Mesh(this.effectSphereGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.spherePool.push({ mesh, mat, active: false });
    }

    this.ringPool = [];
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffc76e, transparent: true, opacity: 1, depthWrite: false });
      const mesh = new THREE.Mesh(this.effectRingGeo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.ringPool.push({ mesh, mat, active: false });
    }

    this.debrisPool = [];
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: 1, depthWrite: false });
      const mesh = new THREE.Mesh(this.effectBoxGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.debrisPool.push({ mesh, mat, active: false });
    }

    this.updateHud();
  }

  acquireSlot(pool) {
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].active) return pool[i];
    }
    return null;
  }

  buildOrdnanceMesh(type) {
    const g = new THREE.Group();
    if (type === 'rocket') {
      const body = new THREE.Mesh(this.projGeos.rocket_body, this.projMats.ordnanceBody);
      const nose = new THREE.Mesh(this.projGeos.rocket_nose, this.projMats.rocketHead);
      const flame = new THREE.Mesh(this.projGeos.rocket_flame, this.projMats.thruster);
      g.add(body, nose, flame);
    } else {
      const body = new THREE.Mesh(this.projGeos.missile_body, this.projMats.ordnanceBody);
      const nose = new THREE.Mesh(this.projGeos.missile_nose, this.projMats.missileHead);
      const finA = new THREE.Mesh(this.projGeos.missile_fin, this.projMats.missileHead);
      finA.position.y = -0.58;
      const finB = new THREE.Mesh(this.projGeos.missile_fin, this.projMats.missileHead);
      finB.position.y = -0.58;
      finB.rotation.y = Math.PI / 2;
      const flame = new THREE.Mesh(this.projGeos.missile_flame, this.projMats.thruster);
      g.add(body, nose, finA, finB, flame);
    }
    return g;
  }

  setQuality(preset) {
    if (!preset) return;
    this.maxProjectiles = preset.maxProjectiles;
    this.maxEffects = Math.min(this.poolCapacity, preset.maxEffects);
    this.maxTrailEffects = preset.particles;
    while (this.projectiles.length > this.maxProjectiles) {
      const p = this.projectiles.pop();
      this.scene.remove(p.mesh);
    }
    while (this.impacts.length > this.maxEffects) {
      const e = this.impacts.shift();
      this.releaseEffect(e);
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
    heli.aimCannon?.(aimDir);
    const isGun = def.type === 'gun';
    const isRocket = def.type === 'rocket';

    if (isGun) {
      if (heli.getMuzzleWorldPos) {
        heli.getMuzzleWorldPos(this.tmpOrigin);
      } else {
        this.tmpOrigin.set(0, -0.72, 3.45);
        heli.group.localToWorld(this.tmpOrigin);
      }
    } else if (isRocket) {
      this.podSide *= -1;
      this.tmpOrigin.set(this.podSide * 1.85, -0.96, 0.45);
      heli.group.localToWorld(this.tmpOrigin);
    } else {
      this.podSide *= -1;
      this.tmpOrigin.set(this.podSide * 2.45, -0.82, 0.85);
      heli.group.localToWorld(this.tmpOrigin);
    }
    const origin = this.tmpOrigin.clone();

    // Projectile trajectory tracks finger-drag aim target point or aim direction
    if (aimTargetPoint) {
      this.tmpDir.subVectors(aimTargetPoint, origin).normalize();
    } else if (aimDir) {
      this.tmpDir.copy(aimDir).normalize();
    } else {
      this.tmpDir.set(0, 0, 1).applyQuaternion(heli.group.quaternion).normalize();
    }
    const direction = this.tmpDir.clone();

    const mesh = isGun
      ? new THREE.Mesh(this.projGeos.gun_20mm, this.projMats.gun_20mm)
      : this.buildOrdnanceMesh(def.type);
    mesh.position.copy(origin).addScaledVector(direction, isGun ? 2.15 : 0.9);
    mesh.quaternion.setFromUnitVectors(this.tmpUp, direction);
    this.scene.add(mesh);

    // Barrel-locked / pod-locked muzzle flash on helicopter + rear smoke exhaust for ordnance
    heli.triggerFlash?.(def.type, this.podSide);

    if (!isGun) {
      this.spawnPooledSphere(
        origin.clone().addScaledVector(direction, -0.65),
        0xdbd7cb,
        0.54,
        0.44,
        'smoke',
        0.38,
      );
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
    this.recoil = Math.min(1, this.recoil + (isGun ? 0.36 : 0.5));
    if (this.onShake) this.onShake(isGun ? 0.032 : 0.08);
    this.updateHud();
    return true;
  }

  spawnPooledSphere(position, color, opacity, life, kind, baseScale) {
    if (this.impacts.length >= this.maxEffects) {
      const old = this.impacts.shift();
      this.releaseEffect(old);
    }
    const slot = this.acquireSlot(this.spherePool);
    if (!slot) return null;
    slot.active = true;
    slot.mat.color.setHex(color);
    slot.mat.opacity = opacity;
    slot.mesh.position.copy(position);
    slot.mesh.scale.setScalar(baseScale);
    slot.mesh.rotation.set(0, 0, 0);
    slot.mesh.visible = true;
    const item = { slot, life, max: life, kind, baseScale, baseOpacity: opacity };
    this.impacts.push(item);
    return item;
  }

  spawnPooledRing(position, color, opacity, life, baseScale) {
    if (this.impacts.length >= this.maxEffects) {
      const old = this.impacts.shift();
      this.releaseEffect(old);
    }
    const slot = this.acquireSlot(this.ringPool);
    if (!slot) return null;
    slot.active = true;
    slot.mat.color.setHex(color);
    slot.mat.opacity = opacity;
    slot.mesh.position.copy(position);
    slot.mesh.scale.setScalar(baseScale);
    slot.mesh.visible = true;
    const item = { slot, life, max: life, kind: 'ring', baseScale, baseOpacity: opacity };
    this.impacts.push(item);
    return item;
  }

  spawnPooledDebris(position, color, life, baseScale, speedMult = 1, gravity = 8.0) {
    if (this.impacts.length >= this.maxEffects) return null;
    const slot = this.acquireSlot(this.debrisPool);
    if (!slot) return null;
    slot.active = true;
    slot.mat.color.setHex(color);
    slot.mat.opacity = 0.95;
    slot.mesh.position.copy(position);
    slot.mesh.scale.set(baseScale, baseScale * 0.7, baseScale * 1.4);
    slot.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    slot.mesh.visible = true;
    const vx = (Math.random() - 0.5) * 9 * speedMult;
    const vy = (2.2 + Math.random() * 5.8) * speedMult;
    const vz = (Math.random() - 0.5) * 9 * speedMult;
    const item = {
      slot,
      life,
      max: life,
      kind: 'spark',
      baseScale,
      baseOpacity: 0.95,
      vx,
      vy,
      vz,
      gravity,
    };
    this.impacts.push(item);
    return item;
  }

  releaseEffect(e) {
    if (!e?.slot) return;
    e.slot.active = false;
    e.slot.mesh.visible = false;
  }

  makeBulletImpact(position, hitArmor = false) {
    const color = hitArmor ? 0xffd26a : 0xd2c5a6;
    this.spawnPooledSphere(position, color, hitArmor ? 0.85 : 0.62, 0.2, hitArmor ? 'core' : 'dust', hitArmor ? 0.28 : 0.42);
    const count = hitArmor ? 3 : 2;
    for (let k = 0; k < count; k++) {
      this.spawnPooledDebris(position, hitArmor ? 0xffc14f : 0xbaa886, 0.26 + Math.random() * 0.16, 0.08, 0.85, 7.5);
    }
  }

  makeImpact(position, scale = 1, type = 'rocket') {
    this.spawnPooledSphere(position, 0xfff5c2, 0.96, 0.22, 'core', 0.56 * scale);
    this.spawnPooledSphere(position, type === 'missile' ? 0xff5a1f : 0xff8b30, 0.88, 0.64, 'blast', 0.92 * scale);
    const plumePos = position.clone();
    plumePos.y += 0.45 * scale;
    this.spawnPooledSphere(plumePos, 0x3b3e3b, 0.54, 0.92, 'plume', 0.78 * scale);
    const ringPos = position.clone();
    ringPos.y += 0.14;
    this.spawnPooledRing(ringPos, 0xffc76e, 0.82, 0.5, 0.72 * scale);

    if (this.onShake) this.onShake(type === 'missile' ? 0.75 : 0.42);
  }

  makeSpark(position, color = 0xffb45a) {
    this.spawnPooledDebris(position, color, 0.3 + Math.random() * 0.22, 0.095, 1.0, 8.2);
  }

  update(dt, input, heli, heightAt, aimDir = null, aimTargetPoint = null) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.recoil = Math.max(0, this.recoil - dt * 5.6);
    this.firingFlash = Math.max(0, this.firingFlash - dt);
    heli.aimCannon?.(aimDir);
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

      // Rocket & missile pooled smoke trail puffs
      if (p.type !== 'gun' && this.impacts.length < Math.min(this.maxEffects, this.maxTrailEffects)) {
        p.trail -= dt;
        if (p.trail <= 0) {
          p.trail = p.type === 'missile' ? 0.045 : 0.065;
          this.spawnPooledSphere(
            p.mesh.position,
            p.type === 'missile' ? 0xe0ddd4 : 0xcbc7bc,
            0.46,
            p.type === 'missile' ? 0.58 : 0.4,
            'smoke',
            p.type === 'missile' ? 0.22 : 0.16,
          );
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
          // Non-destruction rocket/missile impact explosion (destroyed targets trigger full destruction blast in targeting.js)
          if (!destroyed) {
            const blastScale = p.type === 'missile' ? 1.85 : 1.25;
            this.makeImpact(p.mesh.position, blastScale, p.type);
            const sparkCount = p.type === 'missile' ? 6 : 4;
            for (let k = 0; k < sparkCount; k++) this.makeSpark(p.mesh.position);
          } else if (this.onShake) {
            this.onShake(0.65);
          }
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
      const m = e.slot.mesh;
      const mat = e.slot.mat;

      if (e.kind === 'muzzle') {
        m.scale.setScalar(bs * (0.5 + age * 1.9));
        mat.opacity = e.baseOpacity * t;
      } else if (e.kind === 'smoke') {
        m.scale.setScalar(bs * (0.75 + age * 2.6));
        mat.opacity = e.baseOpacity * t;
        m.position.y += dt * 0.85;
      } else if (e.kind === 'dust') {
        m.scale.setScalar(bs * (0.75 + age * 2.4));
        mat.opacity = e.baseOpacity * t;
        m.position.y += dt * 1.15;
      } else if (e.kind === 'plume') {
        m.scale.setScalar(bs * (0.9 + age * 3.0));
        mat.opacity = e.baseOpacity * t;
        m.position.y += dt * 2.1;
      } else if (e.kind === 'core') {
        m.scale.setScalar(bs * (0.4 + age * 1.8));
        mat.opacity = e.baseOpacity * t;
      } else if (e.kind === 'blast') {
        m.scale.setScalar(bs * (0.4 + age * 3.2));
        mat.opacity = e.baseOpacity * t;
      } else if (e.kind === 'ring') {
        m.scale.setScalar(bs * (0.6 + age * 3.1));
        mat.opacity = e.baseOpacity * t;
      } else if (e.kind === 'spark') {
        m.position.x += e.vx * dt;
        m.position.y += e.vy * dt;
        m.position.z += e.vz * dt;
        e.vy -= e.gravity * dt;
        m.rotation.x += dt * 7;
        m.rotation.y += dt * 5;
        mat.opacity = e.baseOpacity * t;
      }

      if (e.life <= 0) {
        this.releaseEffect(e);
        this.impacts.splice(i, 1);
      }
    }
  }

  dispose() {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    for (const e of this.impacts) this.releaseEffect(e);
    this.projectiles.length = 0;
    this.impacts.length = 0;

    for (const s of [...this.spherePool, ...this.ringPool, ...this.debrisPool]) {
      this.scene.remove(s.mesh);
      s.mat.dispose();
    }
    Object.values(this.projGeos).forEach((g) => g.dispose());
    Object.values(this.projMats).forEach((m) => m.dispose());
    this.effectSphereGeo.dispose();
    this.effectRingGeo.dispose();
    this.effectBoxGeo.dispose();
  }
}
