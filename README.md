# Sky Strike (Phase 3: Helicopter Model & Animation)

Original 3D helicopter combat game. Three.js + Vite + Capacitor (Android).

## Run on PC
    npm install
    npm run dev

## Build APK via GitHub
1. Push this folder to a GitHub repo (branch main).
2. GitHub -> Actions -> "Build Android APK" runs automatically (or Run workflow).
3. Open the finished run -> Artifacts -> skystrike-debug-apk -> download, unzip, install app-debug.apk.

## Phase 1 contents
- Game loop (fixed timestep), quality presets LOW/MEDIUM/HIGH, dynamic resolution
- Loading + shader warm-up, 60 s benchmark (avg / 1% low / min FPS)
- Data schemas in src/data (heli, weapons, units, effects, missions, environments, camera)
- Placeholder helicopter orbiting a test island

## Phase 2 additions
- Arcade flight model (inertia, speed-dependent turning, bank/pitch, ground clearance, ceiling)
- High chase camera (spring-damped, speed pull-back, FOV kick, shake hook)
- Touch controls: left flight stick (up/down = speed, left/right = turn), ALT+/ALT-, FIRE (placeholder)
- Keyboard: W/S speed, A/D turn, E/Q altitude, Space fire
- Landscape + immersive fullscreen (android-patch/MainActivity.java applied in CI)
- BENCH now flies an autopilot loop so runs are comparable


## Phase 3 additions
- Replaced the primitive box helicopter with an original procedural Viper attack-helicopter model.
- Added cockpit glazing, fuselage, tail boom, tail fin, stub wings, pylons, rocket pods, missile stores, landing gear, wheels, exhausts, chin sensor and cannon.
- Added animated four-blade main rotor and tail rotor, plus subtle rotor blur.
- Kept geometry lightweight and self-contained; no external proprietary assets or large model downloads.
- Existing Phase 1/2 flight, camera, touch controls, graphics presets and benchmark remain integrated.

See `PHASE-3.md` for scope, limitations and Phase 4 handoff.

## Phase 5
See [PHASE-5.md](./PHASE-5.md) for camera modes, spring-damped follow behavior, camera reset, and responsive mobile control layout.

## Phase 7
Combat polish adds animated muzzle flash, layered blast core/shell/ring, lightweight sparks, rising rocket/missile smoke puffs, recoil state and impact camera shake. Effects and projectile counts are capped for low-memory devices. See `PHASE-7.md` for verification and limitations.


## Phase 10
See [PHASE-10.md](./PHASE-10.md) for the procedural island terrain, ocean, airbase, runway, radar landmark and environment limitations.

## Phase 19 — Final Android build
The GitHub Actions workflow runs `npm test`, builds the Vite app, creates the Capacitor Android project, and assembles a debug APK. Download `skystrike-debug-apk` from a successful Actions run. This is a debug APK; physical-device verification is still required. See [PHASE-19.md](./PHASE-19.md).
