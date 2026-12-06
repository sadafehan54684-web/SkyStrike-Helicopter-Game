import * as THREE from 'three';

const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smooth = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));

// Phase 22: Spring-damped chase camera synchronized with Gyroscope/Touch aiming.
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
    this.targetPosition = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.desiredLook = new THREE.Vector3();
    this.desiredPosition = new THREE.Vector3();
    this.offset = new THREE.Vector3();
    this.forward = new THREE.Vector3();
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
    const c = this.cfg;
    const close = this.mode === 'CLOSE';
    const back = (close ? c.closeBack ?? 15 : c.back) + speedN * (close ? 2 : c.speedPull);
    const height = (close ? c.closeHeight ?? 22 : c.height) + speedN * (close ? 1 : 2.5);
    const lookAhead = (close ? c.closeLookAhead ?? 10 : c.lookAhead) + speedN * 5;

    const viewYaw = yaw + aimYaw * 0.88;
    const sx = Math.sin(viewYaw), cz = Math.cos(viewYaw);
    const aimLift = Math.sin(aimPitch);

    this.desiredPosition.set(
      pos.x - sx * back,
      pos.y + height + Math.sin(pitch) * 2 - aimLift * (close ? 4.2 : 6.0),
      pos.z - cz * back,
    );
    this.desiredLook.set(
      pos.x + sx * lookAhead,
      pos.y - (close ? 1.5 : 3.5) + aimLift * lookAhead * 1.25,
      pos.z + cz * lookAhead,
    );
  }

  snap(pos, yaw) {
    this.yaw = yaw;
    this.lastYaw = yaw;
    this.positionVelocity.set(0, 0, 0);
    this.buildDesired(pos, yaw, 0, 0, 0, 0);
    this.camera.position.copy(this.desiredPosition);
    this.look.copy(this.desiredLook);
    this.camera.lookAt(this.look);
  }

  update(dt, pos, yaw, speedN, heightAt, flight = null, aimYaw = 0, aimPitch = 0) {
    const c = this.cfg;
    const turnRate = Math.abs(angleDelta(yaw, this.lastYaw)) / Math.max(dt, 0.001);
    this.turnAmount = smooth(this.turnAmount, Math.min(1, turnRate / 1.8), 4.5, dt);
    this.lastYaw = yaw;
    this.yaw += angleDelta(yaw, this.yaw) * (1 - Math.exp(-(c.yawLerp ?? 2.4) * dt));
    this.buildDesired(pos, this.yaw, speedN, flight?.pitch ?? 0, aimYaw, aimPitch);

    // Damped spring gives the camera weight without fighting gyro aiming input.
    const stiffness = this.mode === 'CLOSE' ? 8.2 : 6.0;
    const damping = 2 * Math.sqrt(stiffness) * 1.04;
    const ax = (this.desiredPosition.x - this.camera.position.x) * stiffness - this.positionVelocity.x * damping;
    const ay = (this.desiredPosition.y - this.camera.position.y) * stiffness - this.positionVelocity.y * damping;
    const az = (this.desiredPosition.z - this.camera.position.z) * stiffness - this.positionVelocity.z * damping;
    this.positionVelocity.x += ax * dt;
    this.positionVelocity.y += ay * dt;
    this.positionVelocity.z += az * dt;
    this.camera.position.x += this.positionVelocity.x * dt;
    this.camera.position.y += this.positionVelocity.y * dt;
    this.camera.position.z += this.positionVelocity.z * dt;

    const lookRate = this.mode === 'CLOSE' ? 11 : 8.5;
    this.look.lerp(this.desiredLook, 1 - Math.exp(-lookRate * dt));

    // Keep camera above terrain/water and smoothly recover if it gets too low.
    const floor = (Number(heightAt(this.camera.position.x, this.camera.position.z)) || 0) + 5;
    if (this.camera.position.y < floor) {
      this.camera.position.y = floor;
      this.positionVelocity.y = Math.max(0, this.positionVelocity.y);
    }

    // Small horizon response to hard turns; camera itself remains readable and stable.
    const roll = (flight?.bank ?? 0) * (this.mode === 'CLOSE' ? 0.12 : 0.07);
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
