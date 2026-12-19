#!/usr/bin/env bash
# Build the PNG, JPG and PDF exporter to WebAssembly for the editor and the command-line tool.
set -euo pipefail
cd "$(dirname "$0")/.."
cargo build -p teqli-render --target wasm32-unknown-unknown --release
cp target/wasm32-unknown-unknown/release/teqli_render.wasm bindings/render/render.wasm
ls -lh bindings/render/render.wasm
