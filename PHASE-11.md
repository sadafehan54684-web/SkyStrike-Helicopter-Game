# Phase 11 — Military Units & Destruction

Built on the Phase 10 project. Existing flight, camera, input, weapons, targeting, enemy AI, environment and quality systems are retained.

## Added
- Procedural low-poly military transport truck target (hull, cab, bumper and wheels).
- Procedural patrol warship target placed offshore (hull, deck, bridge and mast).
- Expanded target roster with two trucks and one offshore patrol ship in the first mission.
- Existing tank target has more complete hull, tracks, wheels, turret and barrel geometry.
- Damage visual stages darken targets as health decreases.
- Destroyed units remain in the scene as darkened wrecks instead of disappearing.
- Persistent lightweight fire and rising smoke on destroyed targets.
- Expanded weapon hit radius for ships and trucks.
- Wreck visuals are attached to target groups and use a small fixed number of meshes.

## Important limitations
- Models are original procedural Three.js geometry, not detailed external GLB assets.
- The warship is a stationary offshore target, not a fully navigable ship simulation.
- Destruction is visual damage + wreck/fire/smoke; there is no physical rigid-body debris simulation.
- Buildings and the island terrain are not yet destructible.
- Actual device FPS, memory use and Android APK build still require testing.

## Validation
- JavaScript syntax checks passed with `node --check`.
- `units.json` and `missions.json` parsed successfully.
- `npm install` timed out in this environment, so Vite production build was not verified.
