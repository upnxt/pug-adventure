#!/bin/bash
# Builds the game for the phone apps, with readable error reports in Sentry: the build's source
# maps go up to the ollies-adventure project and are then deleted, so they never ship in an app.
# Needs the Sentry CLI, signed in (sentry auth status). The website keeps using `npm run build`.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"
version=$(node -p "require('./package.json').version")
npx vite build --sourcemap hidden
node scripts/pack-models.mjs
if command -v sentry >/dev/null && sentry auth status >/dev/null 2>&1; then
  sentry sourcemap inject dist
  sentry sourcemap upload upnxt/ollies-adventure dist --release "ollies-adventure@${version}"
else
  echo "Sentry CLI not signed in: building without readable error reports" >&2
fi
find dist -name '*.map' -delete
npx cap sync
