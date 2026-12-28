# Mat Coach

A private, single-user Android app that sits alongside DDP Yoga training. DDPY plays the videos;
Mat Coach decides what to do, why, and what next. It is not affiliated with DDP Yoga and holds none of its content.

## What phase 1 does

- Workout library with search, filters, history, and quick add and edit
- A hand-entered 90-day plan, with swaps and day moves that warn before breaking a limit
- Today screen: start, done, swap, short on time, not feeling great, scorecard and streaks
- Weights log with last session's numbers filled in, a rest timer and next-step advice
- Encrypted backups, restore, and exports of everything as JSON and CSV
- Today's five as working tools: protein counter, walk timer, food diary status
- A timed day plan built around working hours: meals, pre-workout snack, training, walk and bedtime
- Sleep coach: bedtime from wake time, wind-down routine, seven-night trend
- Health Connect import of sleep, food and steps (read only)
- Live Bluetooth heart rate, recorded per session and repeated to a second device (experimental)

## How it is built

| Part | Where | Notes |
| --- | --- | --- |
| App logic and screens | `web/` | TypeScript, bundled with esbuild. No framework. |
| Database | `web/src/db.ts` | SQLite (sql.js). Held in memory and written to the phone after every change. |
| Rules | `web/src/logic/` | Swaps, hard limits, streaks and weights advice. Fixed rules, no AI. |
| Android shell | `android/` | A WebView that serves the bundle from the APK, plus a small bridge for files, the DDPY app, the clipboard and Health Connect. |

The app has no internet permission. Data lives in the app's private storage and leaves the phone only as
an encrypted backup or an export the user asks for.

## Build and test

```bash
scripts/build.sh
```

This needs Node 22, JDK 17 or later, Gradle 8.13 or later and the Android SDK (platform 36), with
`android/local.properties` pointing at the SDK. Tests alone:

```bash
cd web && npm test && node build.mjs && npm run e2e
```

`?today=2027-01-06` on the page address pins the date when running the web build in a browser.

## Signing

Android only installs an update over an existing copy when both are signed with the same key. Release builds
read the key from `MATCOACH_KEYSTORE` (a file path) and `MATCOACH_KEYSTORE_PASS`. The key is never stored here.

## Personal data

`web/src/data/` holds the owner's workout library, plan and start date. Nothing else personal is in the repository:
injuries, measurements and logs exist only on the phone.
