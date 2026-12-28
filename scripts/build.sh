#!/usr/bin/env bash
# Tests the web app, builds it, and packs it into an APK.
# For an APK that can update an installed copy, set MATCOACH_KEYSTORE and MATCOACH_KEYSTORE_PASS first.
set -euo pipefail
cd "$(dirname "$0")/.."
(cd web && npm ci --no-audit --no-fund && npm run typecheck && npm test && node build.mjs --minify && npm run e2e)
(cd android && gradle --no-daemon -q assembleRelease "$@")
echo "APK: android/app/build/outputs/apk/release/app-release.apk"
