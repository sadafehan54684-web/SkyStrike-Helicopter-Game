# Phase 13 — HUD/UI + Sound System

## Implemented
- Repositioned mission, target, health, radar, stats and top controls to reduce overlap on landscape screens.
- Responsive compact HUD rules for narrow screens and short landscape displays.
- Fixed the initial helicopter integrity display: the health HUD now receives its first 100% update when created.
- Added lightweight procedural Web Audio effects for engine hum, gunfire, rockets, missiles and incoming damage/impact.
- Added SFX on/off and volume slider controls. Audio starts/resumes after a user gesture, as required by mobile browsers.
- No external audio files or extra runtime dependencies added.

## Validation
- JavaScript syntax and JSON parsing checks passed.
- ZIP integrity check passed.
- A Vite production build and physical Android device test were not performed in this environment. Verify the generated APK on-device, especially touch layout and audio behavior.

## Notes
- The 100% integrity initialization fixes the visible 0% startup display. It does not add a new repair or game-over mechanic.
- Sound is synthesized procedurally and is intentionally lightweight; it is not a set of recorded helicopter sound assets.
