#!/bin/bash
# Rebuild public/models from the .sculta and .bd sources.
# sculta (GPL) and BoneDry (MIT) only run here; neither ships with the game.
set -euo pipefail
cd "$(dirname "$0")/.."
BONEDRY_COMMIT=be28c17cebe86d4c6d7d508c2ac3c9a39c2efabc # v0.2.0

if [ ! -d tools/bonedry ]; then
  git clone -q --depth 1 --branch v0.2.0 https://github.com/wrong-nebula/bonedry.git tools/bonedry
fi
if [ "$(git -C tools/bonedry rev-parse HEAD)" != "$BONEDRY_COMMIT" ]; then
  echo "tools/bonedry is not at the expected commit; delete it and run this again" >&2
  exit 1
fi

mkdir -p out public/models
npx sculta eval --strict --out out/body.glb models/body.sculta
node tools/bonedry/npm/bin/bonedry.mjs eval --strict --out public/models/body.glb models/rig.bd
npx sculta eval --strict --scene --out public/models/head.glb models/head.sculta
npx sculta eval --strict --scene --out public/models/extras.glb models/extras.sculta
npx sculta eval --strict --scene --out public/models/yard.glb models/yard.sculta
npx sculta eval --strict --scene --out public/models/street.glb models/street.sculta
npx sculta eval --strict --scene --out public/models/park.glb models/park.sculta
npx sculta eval --strict --scene --out public/models/shops.glb models/shops.sculta
npx sculta eval --strict --scene --out public/models/farm.glb models/farm.sculta
npx sculta eval --strict --scene --out public/models/ocean.glb models/ocean.sculta
npx sculta eval --strict --scene --out public/models/forest.glb models/forest.sculta
npx sculta eval --strict --scene --out public/models/home.glb models/home.sculta
