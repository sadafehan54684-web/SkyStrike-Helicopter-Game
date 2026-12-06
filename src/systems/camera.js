import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smooth = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));

// Finger-drag aiming chase camera: orbits smoothly around the helicopter without disturbing flight physics.
// Zero per-frame allocations in update().
export class ChaseCamera {
  constructor(camera, cfg) {
    this.camera = camera;
    this.cfg = cfg;
    this.yaw = 0;
    this.fov = cfg.fov;
    this.shakeAmt = 0;
    this.mode = 'CHASE';
    this.positionVelocity = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.desiredLook = new THREE.Vector3();
    this.desiredPosition = new THREE.Vector3();
    this.aimOrigin = new THREE.Vector3();
    this.aimForward = new THREE.Vector3(0, 0, 1);
    this.lastYaw = 0;
    this.turnAmount = 0;
    this.shakeOffset = new THREE.Vector3();
  }

  setMode(mode) {
    this.mode = mode === 'CLOSE' ? 'CLOSE' : 'CHASE';
  }
  toggleMode() { this.setMode(this.mode === 'CHASE' ? 'CLOSE' : 'CHASE'); return this.mode; }
  shake(amount) { this.shakeAmt = Math.max(this.shakeAmt, Math.max(0, amount)); }

  buildDesired(pos, yaw, speedN, pitch = 0, aimYaw = 0, aimPitch = 0) {
    const close = this.mode === 'CLOSE';
    const dist = (close ? 20 : 28) + speedN * (close ? 2.5 : 6.0);
    const pivotY = pos.y + (close ? 5.0 : 7.0);
    const basePitch = close ? -0.18 : -0.22;
    const totalPitch = clamp(basePitch + aimPitch, -0.78, 0.28);
    const viewYaw = yaw + aimYaw;

    const cosP = Math.cos(totalPitch);
    const sinP = Math.sin(totalPitch);
    const sinY = Math.sin(viewYaw);
    const cosY = Math.cos(viewYaw);

    const fx = sinY * cosP;
    const fy = sinP;
    const fz = cosY * cosP;

    this.desiredPosition.set(
      pos.x - fx * dist,
      pivotY - fy * dist + Math.sin(pitch) * 1.4,
      pos.z - fz * dist,
    );
    this.desiredLook.set(
      pos.x + fx * 120,
      pivotY + fy * 120,
      pos.z + fz * 120,
    );
  }

  snap(pos, yaw) {
    this.yaw = yaw;
    this.lastYaw = yaw;
    this.positionVelocity.set(0, 0, 0);
    this.buildDesired(pos, yaw, 0, 0, 0, 0);
    this.camera.position.copy(this.desiredPosition);
    this.look.copy(this.desiredLook);
    this.aimOrigin.copy(this.camera.position);
    this.aimForward.copy(this.look).sub(this.aimOrigin).normalize();
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.look);
  }

  update(dt, pos, yaw, speedN, heightAt, flight = null, aimYaw = 0, aimPitch = 0) {
    const c = this.cfg;
    const turnRate = Math.abs(angleDelta(yaw, this.lastYaw)) / Math.max(dt, 0.001);
    this.turnAmount = smooth(this.turnAmount, Math.min(1, turnRate / 1.8), 4.5, dt);
    this.lastYaw = yaw;
    this.yaw += angleDelta(yaw, this.yaw) * (1 - Math.exp(-(c.yawLerp ?? 2.4) * dt));
    this.buildDesired(pos, this.yaw, speedN, flight?.pitch ?? 0, aimYaw, aimPitch);

    const close = this.mode === 'CLOSE';
    const stiffness = close ? 14.0 : 11.0;
    const damping = 2 * Math.sqrt(stiffness) * 1.02;
    const ax = (this.desiredPosition.x - this.camera.position.x) * stiffness - this.positionVelocity.x * damping;
    const ay = (this.desiredPosition.y - this.camera.position.y) * stiffness - this.positionVelocity.y * damping;
    const az = (this.desiredPosition.z - this.camera.position.z) * stiffness - this.positionVelocity.z * damping;
    this.positionVelocity.x += ax * dt;
    this.positionVelocity.y += ay * dt;
    this.positionVelocity.z += az * dt;
    this.camera.position.x += this.positionVelocity.x * dt;
    this.camera.position.y += this.positionVelocity.y * dt;
    this.camera.position.z += this.positionVelocity.z * dt;

    const lookRate = close ? 22 : 18;
    this.look.lerp(this.desiredLook, 1 - Math.exp(-lookRate * dt));

    const floor = (Number(heightAt(this.camera.position.x, this.camera.position.z)) || 0) + 4.5;
    if (this.camera.position.y < floor) {
      this.camera.position.y = floor;
      this.positionVelocity.y = Math.max(0, this.positionVelocity.y);
    }

    // Store unshaken camera origin & forward aim ray before applying shake/roll
    this.aimOrigin.copy(this.camera.position);
    this.aimForward.copy(this.look).sub(this.aimOrigin);
    if (this.aimForward.lengthSq() > 1e-6) {
      this.aimForward.normalize();
    } else {
      this.aimForward.set(0, 0, 1);
    }

    const roll = (flight?.bank ?? 0) * (close ? 0.1 : 0.06);
    this.camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    this.camera.lookAt(this.look);

    if (this.shakeAmt > 0.001) {
      const s = this.shakeAmt;
      this.shakeOffset.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
      this.camera.position.add(this.shakeOffset);
      this.shakeAmt *= Math.exp(-7 * dt);
    }

    const targetFov = c.fov + speedN * (c.fovKick ?? 0) + this.turnAmount * 1.2;
    this.fov = smooth(this.fov, targetFov, 3.5, dt);
    if (Math.abs(this.camera.fov - this.fov) > 0.03) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
