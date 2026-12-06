import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const expStep = (current, target, sharpness, dt) => current + (target - current) * (1 - Math.exp(-sharpness * dt));
const WORLD_LIMIT = 1800;

// Phase 4: lightweight arcade-simulation flight model.
// Coordinates: helicopter nose points +Z at yaw 0. Input values are -1..1.
// This is intentionally deterministic and inexpensive for low-memory Android devices.
export class FlightModel {
  constructor(cfg) {
    this.cfg = cfg;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.yaw = 0;
    this.yawRate = 0;
    this.bank = 0;
    this.pitch = 0;
    this.fwdSpeed = 0;
    this.verticalCommand = 0;
    this.groundContact = false;
  }

  reset(s) {
    this.pos.set(s.x, s.y, s.z);
    this.yaw = s.yaw || 0;
    this.vel.set(0, 0, 0);
    this.vy = 0;
    this.yawRate = 0;
    this.bank = 0;
    this.pitch = 0;
    this.fwdSpeed = 0;
    this.verticalCommand = 0;
    this.groundContact = false;
  }

  get speedNorm() {
    return clamp(Math.hypot(this.vel.x, this.vel.z) / this.cfg.maxSpeed, 0, 1);
  }

  update(dt, input, heightAt) {
    const c = this.cfg;
    // Guard against a long suspended browser frame; the caller normally supplies fixed 1/60 steps.
    dt = clamp(dt, 0, 1 / 20);
    const throttle = clamp(Number(input.throttle) || 0, -1, 1);
    const turn = clamp(Number(input.turn) || 0, -1, 1);
    const climb = clamp(Number(input.climb) || 0, -1, 1);

    // 1) Throttle, smooth forward/reverse acceleration, and responsive directional braking.
    const maxForward = c.maxSpeed;
    const maxReverse = c.maxSpeed * (c.reverseRatio ?? 0.45);
    const targetSpeed = throttle >= 0 ? throttle * maxForward : throttle * maxReverse;
    const isBraking = (targetSpeed < 0 && this.fwdSpeed > 0.5) || (targetSpeed > 0 && this.fwdSpeed < -0.5);
    let rate;
    if (isBraking) {
      rate = c.brakeDecel ?? 34;
    } else if (targetSpeed > this.fwdSpeed && targetSpeed > 0) {
      rate = c.accel ?? 22;
    } else if (targetSpeed < this.fwdSpeed && targetSpeed < 0) {
      rate = c.reverseAccel ?? 19;
    } else {
      rate = c.decel ?? 14;
    }
    this.fwdSpeed += clamp(targetSpeed - this.fwdSpeed, -rate * dt, rate * dt);

    // 2) Heading response: turn authority increases with airspeed, while hover-turn remains possible.
    const speedN = clamp(Math.abs(this.fwdSpeed) / maxForward, 0, 1);
    const turnAuthority = (c.hoverTurnAuthority ?? 0.42) + (1 - (c.hoverTurnAuthority ?? 0.42)) * speedN;
    const targetYawRate = -turn * c.turnRate * turnAuthority;
    this.yawRate = expStep(this.yawRate, targetYawRate, c.yawResponse ?? 4.5, dt);
    this.yaw += this.yawRate * dt;

    // 3) Convert forward speed to world velocity. Retain a little sideways inertia in turns,
    // then damp it gradually to avoid an uncontrollable arcade-style slide.
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw), rightZ = -Math.sin(this.yaw);
    const desiredX = fx * this.fwdSpeed;
    const desiredZ = fz * this.fwdSpeed;
    const forwardResponse = c.forwardResponse ?? 5.0;
    this.vel.x = expStep(this.vel.x, desiredX, forwardResponse, dt);
    this.vel.z = expStep(this.vel.z, desiredZ, forwardResponse, dt);
    const lateral = this.vel.x * rightX + this.vel.z * rightZ;
    const lateralDamp = Math.exp(-(c.lateralDrag ?? 1.65) * dt);
    this.vel.x -= rightX * lateral * (1 - lateralDamp);
    this.vel.z -= rightZ * lateral * (1 - lateralDamp);

    // 4) Vertical lift control with smooth spool response and gentle automatic settling.
    this.verticalCommand = expStep(this.verticalCommand, climb, c.liftResponse ?? 3.2, dt);
    const targetVy = this.verticalCommand * c.climbRate;
    this.vy = expStep(this.vy, targetVy, c.verticalResponse ?? 2.8, dt);
    if (Math.abs(climb) < 0.02) this.vy *= Math.exp(-(c.hoverDamping ?? 0.35) * dt);

    // 5) Position integration.
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vy * dt;

    // 6) Flight envelope and terrain clearance.
    const oldX = this.pos.x, oldZ = this.pos.z;
    this.pos.x = clamp(this.pos.x, -WORLD_LIMIT, WORLD_LIMIT);
    this.pos.z = clamp(this.pos.z, -WORLD_LIMIT, WORLD_LIMIT);
    if (this.pos.x !== oldX) this.vel.x = 0;
    if (this.pos.z !== oldZ) this.vel.z = 0;

    const terrainY = Number(heightAt(this.pos.x, this.pos.z)) || 0;
    const minY = terrainY + c.minClearance;
    this.groundContact = this.pos.y <= minY;
    if (this.groundContact) {
      this.pos.y = minY;
      if (this.vy < 0) this.vy = 0;
    }
    if (this.pos.y > c.maxAlt) {
      this.pos.y = c.maxAlt;
      if (this.vy > 0) this.vy = 0;
    }

    // 7) Visual attitude: bank follows turn input and pitch tilts naturally with throttle + airspeed.
    // Banking is clamped and smoothed to avoid abrupt model rotation on touch controls.
    const bankTarget = clamp(-turn * turnAuthority * c.bankMax, -c.bankMax, c.bankMax);
    const pitchBlend = clamp(throttle * 0.65 + (this.fwdSpeed / maxForward) * 0.45, -1, 1);
    const pitchTarget = clamp(pitchBlend * c.pitchMax, -c.pitchMax, c.pitchMax);
    this.bank = expStep(this.bank, bankTarget, c.bankResponse ?? 4.2, dt);
    this.pitch = expStep(this.pitch, pitchTarget, c.pitchResponse ?? 5.2, dt);
  }
}
