# Phase 15 — Optimization & Performance

## Implemented
- Added per-quality framebuffer pixel budgets and a device-DPR cap (maximum DPR 2).
- Reduced LOW/MEDIUM render scale, far distance, projectile/effect caps and shadow workload for low-memory Android devices.
- Shadows are now enabled only by the selected HIGH preset; renderer shadow map is disabled for LOW/MEDIUM.
- Added capped fixed-timestep catch-up (maximum three simulation steps per rendered frame) and accumulator reset when a device falls too far behind, preventing a spiral-of-death slowdown.
- Dynamic resolution now reacts to sustained low/high FPS instead of oscillating every short sample.
- Weapon projectile, impact and trail-effect limits now follow the active quality preset and shrink safely when quality is lowered.

## Validation
- JavaScript syntax and JSON/ZIP integrity checks are run during packaging.
- No production build or physical Android performance test is claimed unless separately completed.

## Notes
- FPS and memory use depend on the actual Android device, browser/WebView, thermal state and mission load. The pixel budgets are safeguards, not a guarantee of a specific FPS or RAM usage.
