# Phase 4 — Helicopter Flight Physics

## Status
Implemented on top of the Phase 3 project. Existing project structure, controls, camera, helicopter model, quality presets and benchmark remain in place.

## Flight-model improvements
- Forward acceleration and separate deceleration response.
- Limited reverse flight speed.
- Smooth yaw-rate response instead of instant heading changes.
- Hover turning with reduced authority, increasing with airspeed.
- Forward momentum with controlled lateral drift and damping during turns.
- Smooth lift/climb response and vertical settling when climb input is released.
- Ground-clearance enforcement using the world's `heightAt(x, z)` function.
- Maximum altitude and world-edge limits, with velocity stopped at boundaries.
- Smoothed, clamped banking and pitch visuals coupled to the flight inputs/speed.
- Deterministic low-cost calculations suitable for a 60 Hz fixed simulation step.

## Controls preserved
- Virtual stick up/down: forward/reverse throttle.
- Virtual stick left/right: yaw/turn.
- Altitude buttons: climb/descend.
- Keyboard testing: W/S, A/D, E/Q and arrow keys.

## Tuning
Flight parameters are stored in `src/data/heli.json`, so handling can be adjusted without rewriting the physics system. Key parameters include `accel`, `decel`, `turnRate`, `yawResponse`, `forwardResponse`, `lateralDrag`, `climbRate`, `verticalResponse`, `bankMax` and `pitchMax`.

## Scope boundary
This phase improves helicopter handling only. It does not add weapons, enemies, missile systems, combat effects, wind simulation, terrain collision meshes or obstacle avoidance. Those belong in later phases.

## Verification
- JavaScript syntax checks are required for the modified files.
- A production build should be run with `npm install` followed by `npm run build`.
- Actual flight feel, touch-control response, terrain clearance and FPS must be tested on an Android device. A desktop build alone does not certify 2GB-device performance.
