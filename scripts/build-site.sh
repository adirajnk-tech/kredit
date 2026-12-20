#!/usr/bin/env bash
# Builds the public site: the landing page at / and the web app at /app/.
# Usage: scripts/build-site.sh [base-path]   (default /kredit, the GitHub Pages project path)
set -euo pipefail
BASE="${1:-/kredit}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/site"

rm -rf "$OUT" "$ROOT/apps/mobile/dist"
(cd "$ROOT/apps/mobile" && CI=1 EXPO_BASE_URL="$BASE/app" npx expo export --platform web)

mkdir -p "$OUT"
cp -R "$ROOT/apps/landing/." "$OUT/"
# "Support KREDIT" UPI QR from the DONATION_UPI_ID repository variable (optional).
node "$ROOT/scripts/donation-qr.mjs" "$OUT/assets"
cp -R "$ROOT/apps/mobile/dist" "$OUT/app"
# GitHub Pages serves 404.html for unknown paths, so deep links into the app still open it.
cp "$OUT/app/index.html" "$OUT/404.html"
# Folders starting with "_" (Expo's _expo) must not be hidden by Jekyll.
touch "$OUT/.nojekyll"
echo "Site built in $OUT"
