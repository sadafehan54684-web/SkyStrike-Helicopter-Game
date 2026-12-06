# Phase 6 — Weapons System

Continues the Phase 5 project without replacing its existing flight, camera, world, quality or Android setup.

## Implemented
- Data-driven weapon selection using the existing `src/data/weapons.json` definitions.
- 20mm machine gun, unguided rocket and guided-missile weapon slots.
- Hold-to-fire using the existing FIRE touch button and Space key.
- Fire-rate cooldown and finite rocket/missile ammunition; machine-gun ammunition is unlimited.
- Compact HUD showing selected weapon, ammunition and active projectile count.
- Weapon selection buttons and NEXT WEAPON control.
- Lightweight projectile meshes, short muzzle flash, rocket/missile smoke puffs and impact flash effects.
- Projectile range/lifetime and terrain collision using the existing world height query.
- Effect/projectile cleanup to avoid unbounded object accumulation.

## Important scope limits
- Guided missile is currently a forward-launched projectile; target lock-on, homing guidance and enemy damage are not implemented yet. Those require the targeting/enemy phases.
- Terrain impact is implemented, but damage to units/vehicles is not yet connected because the project does not yet have a combat target/damage system.
- Effects are procedural placeholders, not final high-detail production VFX or audio.

## Controls
- Hold FIRE to shoot the selected weapon.
- Tap GUN / ROCKET / MISSILE to select a weapon.
- Tap NEXT WEAPON to cycle weapon slots.
- Keyboard: Space fires; weapon selection remains available through the HUD.

## Verification
- Source syntax and JSON parsing should be checked with `npm run build` after dependencies are installed.
- Real Android touch, performance and gameplay testing remain required.
