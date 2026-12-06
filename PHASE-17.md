# Phase 17 — Advanced Enemy AI & Benchmark

## Implemented
- Enemy AI now exposes live diagnostics for active enemies, active hostile projectiles, total shots fired, hits received, player integrity, and latest threat category.
- Ground and air hostile behaviors remain bounded by the existing projectile cap and reuse shared projectile geometry/material.
- Existing air patrol/orbit and ground turret tracking continue to run in the fixed-step simulation.
- The 60-second autopilot benchmark now reports AI enemy count, shots fired, hits received, and player integrity alongside average FPS, 1% low, minimum FPS, draw calls, and triangles.
- Live performance HUD includes active AI count.

## Validation
- JavaScript syntax checks and ZIP integrity should be run before release.
- Benchmark values are runtime/device-dependent; no Android performance result is claimed until tested on-device.
