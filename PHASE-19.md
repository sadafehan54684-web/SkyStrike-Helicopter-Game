# Phase 19 — Final Android Build & Release Pipeline

## Implemented in this phase
- Hardened the GitHub Actions Android build workflow with explicit read-only repository permissions and per-branch concurrency.
- Added the project's automated smoke-test step before the web build.
- Added Node.js 20 and Java 17 setup with dependency caching.
- Added guarded Android landscape/fullscreen configuration and a deterministic `MainActivity` destination.
- Added an APK existence check before artifact upload.
- Published the debug APK as the `skystrike-debug-apk` Actions artifact with a 14-day retention period.
- Documented the final build and device verification process.

## Build output
The workflow is configured to create:
`android/app/build/outputs/apk/debug/app-debug.apk`

The APK is an Android **debug** build, not a signed Play Store release. GitHub Actions must complete successfully before an APK artifact exists.

## Verification status
- Source smoke tests: run locally during Phase 19 packaging.
- JavaScript syntax and JSON references: covered by `npm test`.
- Android Gradle build: not run in this packaging environment; must be confirmed by the GitHub Actions run.
- Physical-device installation, touch controls, audio, thermals, and sustained FPS: require testing on Android hardware.

## Final device checklist
1. Install the Actions artifact APK on the target Android phone.
2. Confirm landscape immersive fullscreen and return-from-background behavior.
3. Test LOW, MEDIUM, and HIGH graphics for at least 10 minutes each.
4. Test flight, camera, firing, targeting, missions, damage, and restart flows.
5. Test sound toggle and volume, including rapid weapon firing.
6. Confirm HUD does not overlap at the device's actual aspect ratio and display cutout.
7. Record average FPS, 1% low, minimum FPS, memory use, and device temperature.

Do not describe the game as release-ready until the Android build and physical-device checklist pass.
