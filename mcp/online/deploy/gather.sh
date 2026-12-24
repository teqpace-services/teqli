#!/usr/bin/env bash
# Puts the files the online connector needs, and no others, in a folder: gather.sh FOLDER. Build them first.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"; OUT="$1"
cd "$ROOT"
for f in mcp/kit.js mcp/editor.html bindings/web/teqli.wasm bindings/render/render.wasm; do [[ -s $f ]] || { echo "$f is missing: scripts/build-web.sh, scripts/build-render.sh, then pnpm build:agent and build:chat in editor/" >&2; exit 1; }; done
mkdir -p "$OUT"/{mcp/online,bindings/web,bindings/render,cli,brand}
cp mcp/{tools,panel,kit}.js mcp/editor.html mcp/package.json "$OUT/mcp/"
cp mcp/online/*.js "$OUT/mcp/online/"
cp bindings/web/*.js bindings/web/teqli.wasm bindings/web/package.json "$OUT/bindings/web/"
cp bindings/render/*.js bindings/render/render.wasm "$OUT/bindings/render/"; cp -R bindings/render/fonts bindings/render/icc "$OUT/bindings/render/"
cp cli/teqli.js cli/package.json "$OUT/cli/"; if [[ -f cli/vcs.js ]]; then cp cli/vcs.js "$OUT/cli/"; fi
cp brand/teqli-mark-small.svg "$OUT/brand/"
chmod -R a+rX "$OUT"
