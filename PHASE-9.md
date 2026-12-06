# Phase 9 — Enemy AI & Military Units

Built on the Phase 8 project. Existing flight, camera, weapons, effects and targeting systems are retained.

## Implemented
- Added an enemy helicopter unit to the first mission.
- Ground units rotate their turret toward the player.
- Enemy helicopter follows a lightweight strafing patrol around its spawn point and faces the player.
- Ground and air enemies fire hostile projectiles when the player is within their engagement range.
- Hostile projectiles can damage the player's helicopter.
- Added a player integrity HUD with hit feedback.
- Hostile projectile count is capped at 12 and uses shared geometry/material to limit allocations.

## Limitations
- Enemy AI is a first-pass lightweight behavior system, not advanced tactical AI.
- Enemy shots are simple projectile spheres; there are no detailed enemy muzzle flashes, ballistic simulation, evasive maneuvers, squad tactics or terrain-aware navigation yet.
- Player integrity currently reaches zero visually; mission failure/restart flow is a later mission-system task.
- Actual Android performance and gameplay still require device testing.
