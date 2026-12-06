# Phase 14 — Progression & Game Systems

## Implemented
- Persistent pilot profile using the existing campaign localStorage record; existing XP, completed mission IDs and best-time data are preserved.
- Seven XP-based pilot ranks: Cadet, Pilot, Flight Officer, Captain, Major, Colonel and Ace Commander.
- Pilot profile overlay opened from the PILOT button, with XP-to-next-rank progress.
- Persistent sortie count, destroyed-target count and accumulated flight time.
- Medal awards: First Clear, Combat Wings, Swift Wing and Veteran. Awards are one-time profile achievements.
- Mission completion report now includes XP reward, total XP, rank and newly earned medals.
- Profile counters refresh periodically and save locally; no server, account or network dependency.
- Lightweight DOM/CSS implementation; no new package dependencies or 3D assets.

## Validation
- JavaScript syntax checks passed.
- Mission and unit JSON parse checks passed.
- ZIP integrity check passed.
- Production Vite build and physical Android testing were not completed in this environment.

## Scope notes
- The current data contains one playable mission, so this phase does not invent or unlock additional missions.
- Rank progression is based on XP; no weapons or aircraft are locked behind ranks because the current project does not yet define alternate loadouts/aircraft.
- Progress is stored on the device in browser localStorage and may not transfer between devices or browser data resets.
