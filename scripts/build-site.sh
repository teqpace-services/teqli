#!/usr/bin/env bash
# Assemble the public site (home page, guide, examples, editor, web demos) in _site/.
set -euo pipefail
cd "$(dirname "$0")/.."
scripts/build-web.sh
scripts/build-render.sh
rm -rf _site
(cd editor && pnpm install --frozen-lockfile && pnpm build)
mkdir -p _site/demos _site/bindings/web _site/examples
cp site/site.css site/site.js _site/
cp brand/teqli-mark-small.svg _site/favicon.svg
cp brand/favicon.png brand/apple-touch-icon.png _site/
cp -R site/media site/play site/live _site/
mkdir -p _site/fonts && cp editor/src/fonts/* _site/fonts/
cp -R editor/dist _site/editor
cp -R demos/web _site/demos/
cp bindings/web/*.js bindings/web/teqli.wasm _site/bindings/web/
mkdir -p _site/bindings/render && cp -R bindings/render/fonts _site/bindings/render/
cp examples/*.teq.json _site/examples/
node site/build.mjs
