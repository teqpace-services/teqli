#!/usr/bin/env bash
# Assemble the public site (home page + web demos) in _site/.
set -euo pipefail
cd "$(dirname "$0")/.."
scripts/build-web.sh
rm -rf _site
mkdir -p _site/demos _site/bindings/web _site/examples
cp site/index.html _site/
cp -R demos/web _site/demos/
cp bindings/web/teqli.js bindings/web/teqli.wasm _site/bindings/web/
cp examples/*.teq.json _site/examples/
