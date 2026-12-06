# Phase 8 — Targeting & Radar System

Built on the supplied Phase 7 project. Existing flight, camera, weapons, effects, quality presets and Capacitor configuration are retained.

## Implemented
- Tactical 2D radar with player heading, range rings and hostile blips.
- Mission units are instantiated as lightweight original Three.js target silhouettes (tank, radar installation and hostile helicopter).
- Automatic nearest-target acquisition when a hostile is within the forward aiming cone and lock range.
- NEXT TARGET control to cycle living hostile targets.
- Lock progress indicator, target name, distance and target health bar.
- Guided missiles require a completed lock and steer toward the selected living target.
- Gun, rocket and missile projectiles can damage targets on proximity impact; targets are removed from play at zero HP.
- Target destruction is reflected on radar and target panel.
- Lightweight procedural geometry; no proprietary GUNSHIP BATTLE assets used.

## Controls
- Use NEXT TARGET to select another hostile.
- Keep the helicopter facing a target until lock reaches 100% / LOCKED.
- Select MISSILE and press/hold FIRE to launch a guided missile.
- GUN and ROCKET can be fired without a lock.

## Limitations
- Enemy units are targetable static silhouettes; enemy movement, firing and tactical AI belong to later phases.
- Radar is a 2D tactical display, not a full sensor simulation.
- Lock uses a forward cone and distance test; terrain/line-of-sight occlusion is not yet modeled.
- Projectile hit detection uses lightweight proximity radii, not detailed collision meshes.
- No Android device performance test has been performed.

## Verification
- JavaScript syntax checks: passed.
- JSON validation: passed.
- Production build and real-device testing must still be run in the user's build environment.
