import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Enemy AI combat system: turret/rotor tracking, barrel-aligned muzzle flashes, directional tracers, and strict death cutoff.
export class EnemyAISystem {
  constructor(scene, targeting, onPlayerDamage) {
    this.scene = scene;
    this.targeting = targeting;
    this.onPlayerDamage = onPlayerDamage;
    this.shots = [];
    this.maxShots = 12;
    this.clock = 0;
    this.playerPos = new THREE.Vector3();
    this.tmp = new THREE.Vector3();
    this.tmpUp = new THREE.Vector3(0, 1, 0);
    this.tmpStart = new THREE.Vector3();
    this.tmpAim = new THREE.Vector3();

    // Shared directional enemy tracer & rocket geometries/materials
    this.tracerGeo = new THREE.CylinderGeometry(0.085, 0.16, 2.8, 5);
    this.rocketGeo = new THREE.CylinderGeometry(0.14, 0.2, 1.9, 6);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xff5a36 });
    this.rocketMat = new THREE.MeshBasicMaterial({ color: 0xffa43b });

    // Pooled enemy muzzle flash slots (zero per-shot allocations)
    this.flashGeo = new THREE.SphereGeometry(0.55, 6, 5);
    this.flashPool = [];
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffcf6b,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.flashGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.flashPool.push({ mesh, mat, active: false, life: 0, max: 0.09, baseScale: 1 });
    }

    this.playerHp = 100;
    this.maxPlayerHp = 100;
    this.damageCooldown = 0;
    this.alertTimer = 0;
    this.destroyed = false;
    this.shotsFired = 0;
    this.hits = 0;
    this.activeEnemies = 0;
    this.lastThreat = 'NONE';
    this.aiStates = new Map();
    for (const t of targeting.targets) {
      this.aiStates.set(t, {
        fire: 1.2 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
        origin: t.group.position.clone(),
      });
    }
    this.createHud();
    this.updateHud();
  }

  createHud() {
    const el = document.createElement('div');
    el.id = 'playerHealthPanel';
    el.innerHTML =
      '<div><span>HULL</span><b id="playerHpText">100%</b></div><div class="playerHpTrack"><i id="playerHpFill"></i></div>';
    document.body.appendChild(el);
    this.hpText = document.getElementById('playerHpText');
    this.hpFill = document.getElementById('playerHpFill');
    this.alert = null;
  }

  spawnMuzzleFlash(pos, scale = 1) {
    for (let i = 0; i < this.flashPool.length; i++) {
      const f = this.flashPool[i];
      if (!f.active) {
        f.active = true;
        f.life = 0.085;
        f.max = 0.085;
        f.baseScale = scale;
        f.mat.opacity = 0.95;
        f.mesh.position.copy(pos);
        f.mesh.scale.setScalar(scale);
        f.mesh.visible = true;
        return;
      }
    }
  }

  update(dt, playerPos) {
    this.clock += dt;
    this.damageCooldown = Math.max(0, this.damageCooldown - dt);
    this.alertTimer = Math.max(0, this.alertTimer - dt);
    if (this.alertTimer === 0) this.alert?.classList.remove('hit');
    this.playerPos.copy(playerPos);
    this.activeEnemies = 0;
    this.lastThreat = 'NONE';

    for (const t of this.targeting.targets) {
      if (!t.alive || t.destroyed) continue;
      this.activeEnemies++;
      const s = this.aiStates.get(t);
      if (!s) continue;
      s.fire -= dt;
      const dist = t.group.position.distanceTo(playerPos);
      if (dist < 520 && this.lastThreat !== 'AIR CONTACT') {
        this.lastThreat = t.category === 'air' ? 'AIR CONTACT' : 'GROUND CONTACT';
      }

      if (t.category === 'ground' || t.category === 'vehicle' || t.category === 'ship') {
        const turret = t.turret || t.group.getObjectByName('turret');
        if (turret) {
          const dx = playerPos.x - t.group.position.x;
          const dz = playerPos.z - t.group.position.z;
          turret.rotation.y = Math.atan2(dx, dz) - t.group.rotation.y;
        }
      } else if (t.category === 'air') {
        // Hostile gunship strafing orbit with live main & tail rotor spin
        s.phase += dt * 0.24;
        t.group.position.x = s.origin.x + Math.sin(s.phase) * 24;
        t.group.position.z = s.origin.z + Math.cos(s.phase) * 18;
        t.group.position.y = 24 + Math.sin(s.phase * 1.7) * 4;
        t.group.rotation.y = Math.atan2(playerPos.x - t.group.position.x, playerPos.z - t.group.position.z);
        if (t.mainRotor) t.mainRotor.rotation.y += dt * 26;
        if (t.tailRotor) t.tailRotor.rotation.z += dt * 40;
      }

      const range = t.category === 'air' ? 520 : t.category === 'ship' ? 460 : 360;
      if (dist < range && s.fire <= 0 && this.shots.length < this.maxShots && t.category !== 'structure') {
        s.fire = t.category === 'air' ? 2.3 : t.category === 'ship' ? 2.8 : 3.1;
        this.spawnShot(t, playerPos);
      }
    }

    // Update enemy muzzle flashes
    for (let i = 0; i < this.flashPool.length; i++) {
      const f = this.flashPool[i];
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        f.mesh.visible = false;
      } else {
        const k = clamp(f.life / f.max, 0, 1);
        f.mesh.scale.setScalar(f.baseScale * (0.65 + (1 - k) * 0.9));
        f.mat.opacity = 0.95 * k;
      }
    }

    // Update active incoming enemy projectiles
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const p = this.shots[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.dir, p.speed * dt);
      if (p.mesh.position.distanceTo(playerPos) < 4 && this.damageCooldown <= 0 && this.playerHp > 0) {
        const previousHp = this.playerHp;
        this.playerHp = Math.max(0, this.playerHp - p.damage);
        this.damageCooldown = 0.32;
        this.updateHud();
        this.hits++;
        this.onPlayerDamage?.(previousHp - this.playerHp);
        this.alertTimer = 0.18;
        if (this.playerHp <= 0) this.destroyed = true;
        this.removeShot(i);
        continue;
      }
      if (p.life <= 0 || p.mesh.position.y < 0) this.removeShot(i);
    }
  }

  spawnShot(enemy, playerPos) {
    if (!enemy.alive || enemy.destroyed) return;
    enemy.group.updateMatrixWorld(true);
    if (enemy.muzzleAnchor) {
      enemy.muzzleAnchor.getWorldPosition(this.tmpStart);
    } else {
      this.tmpStart.copy(enemy.group.position);
      this.tmpStart.y += enemy.category === 'air' ? 0.5 : 2.4;
    }

    this.tmpAim.copy(playerPos);
    this.tmpAim.y += 1;
    const dist = this.tmpStart.distanceTo(this.tmpAim);
    const dir = this.tmpAim.sub(this.tmpStart).normalize().clone();

    // Brief muzzle flash at actual barrel/turret tip
    this.spawnMuzzleFlash(this.tmpStart, enemy.category === 'ground' || enemy.category === 'ship' ? 1.35 : 0.95);

    const isAir = enemy.category === 'air';
    const mesh = new THREE.Mesh(isAir ? this.rocketGeo : this.tracerGeo, isAir ? this.rocketMat : this.tracerMat);
    mesh.position.copy(this.tmpStart).addScaledVector(dir, 1.3);
    mesh.quaternion.setFromUnitVectors(this.tmpUp, dir);
    this.scene.add(mesh);

    this.shots.push({
      mesh,
      dir,
      speed: isAir ? 105 : 86,
      life: Math.min(7, dist / 82 + 1),
      damage: isAir ? 5 : 4,
    });
    this.shotsFired++;
  }

  getDiagnostics() {
    return {
      activeEnemies: this.activeEnemies,
      activeShots: this.shots.length,
      shotsFired: this.shotsFired,
      hits: this.hits,
      playerHp: this.playerHp,
      threat: this.lastThreat,
      destroyed: this.destroyed,
    };
  }

  removeShot(i) {
    const p = this.shots[i];
    this.scene.remove(p.mesh);
    this.shots.splice(i, 1);
  }

  updateHud() {
    if (this.hpText) this.hpText.textContent = `${Math.ceil(this.playerHp)}%`;
    if (this.hpFill) this.hpFill.style.width = `${this.playerHp}%`;
  }

  dispose() {
    for (const p of this.shots) this.scene.remove(p.mesh);
    this.shots.length = 0;
    for (const f of this.flashPool) {
      this.scene.remove(f.mesh);
      f.mat.dispose();
    }
    this.flashPool.length = 0;
    this.tracerGeo.dispose();
    this.rocketGeo.dispose();
    this.tracerMat.dispose();
    this.rocketMat.dispose();
    this.flashGeo.dispose();
    document.getElementById('playerHealthPanel')?.remove();
  }
}
