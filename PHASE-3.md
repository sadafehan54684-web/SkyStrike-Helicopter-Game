# Phase 3 — Helicopter 3D Model & Animation

## Status
Implemented as an original, procedural Three.js attack-helicopter model. The project still uses no third-party/proprietary GUNSHIP BATTLE assets.

## Included
- Replaced the crude box placeholder with a detailed original helicopter silhouette built from lightweight Three.js geometry.
- Armoured fuselage, tapered nose, cockpit glazing and window frames.
- Tail boom, vertical fin and horizontal stabilizer.
- Stub wings, weapon pylons, rocket pod and missile-like stores.
- Landing gear, wheels, exhausts, chin sensor turret and forward cannon.
- Four-blade main rotor and four-blade tail rotor with animated rotation.
- Subtle rotor blur disc and small navigation details.
- Shared primitive geometries/materials where practical; no texture downloads or external GLB dependency.
- Existing flight physics, chase camera, controls, benchmark and quality settings are preserved.

## Performance intent
The model is procedural and uses a modest number of low-segment meshes. This avoids loading large model/texture files in this phase. It is a stronger prototype model, not a photorealistic commercial helicopter asset. Later asset work can replace it with an original optimized GLB while retaining the same flight/controller interface.

## Verification
Run `npm install` then `npm run build`. Also test the scene on a real 2GB Android device in LOW and MEDIUM quality. Desktop build success does not prove mobile FPS or memory performance.

## Next phase
Phase 4 should focus on flight-model quality: throttle response, acceleration/deceleration, momentum, yaw/roll coupling, pitch, altitude control, wind/drag limits, ground/obstacle clearance, and stable camera interaction. Do not add weapons or enemy AI in Phase 4.
