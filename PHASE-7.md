# Phase 7 — Combat Effects & Weapon Polish

Built on the Phase 6 project without replacing its architecture.

## Implemented
- Short-lived muzzle flash with animated scale and opacity.
- Layered projectile impact: bright core, expanding orange blast shell and expanding shock ring.
- Lightweight spark particles with simple ballistic motion.
- Rocket/missile smoke puffs that rise and fade.
- Weapon recoil intensity state and subtle camera shake on cannon fire.
- Stronger camera shake on rocket and missile impacts.
- Effect and projectile caps to prevent unbounded scene growth on low-memory devices.
- Existing weapon selection, ammo, flight, camera and controls preserved.

## Limitations / not yet implemented
- No real target damage/destruction yet; that belongs to target/combat integration phases.
- No persistent fire or volumetric smoke simulation.
- No 3D audio implementation yet.
- Visuals use lightweight procedural Three.js geometry, not photorealistic external VFX assets.

## Verification
- `node --check src/systems/weapons.js` — passed.
- `node --check src/core/game.js` — passed.
- `python -m json.tool src/data/effects.json` — passed.
- `npm run build` — not verified: Vite is not installed in this environment (`sh: vite: not found`).
- Android device performance — not tested.
