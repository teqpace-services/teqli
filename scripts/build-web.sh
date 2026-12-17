#!/usr/bin/env bash
# Build the core to WebAssembly and put it next to the web demos.
set -euo pipefail
cd "$(dirname "$0")/.."
cargo build -p teqli-ffi --target wasm32-unknown-unknown --release
cp target/wasm32-unknown-unknown/release/teqli.wasm bindings/web/teqli.wasm
ls -lh bindings/web/teqli.wasm
echo "Serve the repo root (e.g. python3 -m http.server 8787) and open http://localhost:8787/demos/web/"
