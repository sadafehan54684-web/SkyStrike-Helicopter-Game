# Phase 20 — Graphics Upgrade

## Implemented
- Added a deterministic 128x128 procedural terrain albedo texture, repeated across the island and multiplied with existing terrain vertex colors.
- Added 260 low-poly ground shrubs in a single InstancedMesh draw call, preserving the clear airbase/runway corridor.
- Added subtle animated ocean surface displacement through a lightweight vertex shader uniform; no external textures or assets required.
- Tuned ACES exposure from 0.9 to 1.0 for a slightly clearer image while retaining the warm dusk palette.
- Added quality-tier shadow-map sizing (HIGH 1536, MEDIUM 768, LOW 512); shadows remain disabled for LOW and MEDIUM as configured.
- Kept procedural assets and all graphics changes local to the game; no network asset downloads.

## Validation
- `node --check` passed for changed JavaScript files.
- `npm test` passed all project smoke tests.
- `npm install` timed out in this environment, so Vite production build, shader compilation in a browser/WebGL context, Android APK build, and physical-device FPS/thermal testing remain unverified.

## Notes
- The ocean shader is deliberately limited to subtle vertex displacement. It is not a full reflection, foam, or physically simulated wave system.
- Terrain detail is procedural and lightweight, not photorealistic scanned terrain.
