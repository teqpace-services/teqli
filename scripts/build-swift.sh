#!/usr/bin/env bash
# Build the core for the Swift package: iPhone, the simulator on Apple silicon, and Macs.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=bindings/swift/TeqliCore.xcframework
HEADERS=target/swift-headers
rm -rf "$OUT" "$HEADERS" && mkdir -p "$HEADERS" target/macos
cp bindings/ffi/include/teqli.h "$HEADERS/"
printf 'module TeqliCore {\n  header "teqli.h"\n  export *\n}\n' > "$HEADERS/module.modulemap"
export IPHONEOS_DEPLOYMENT_TARGET=15.0 MACOSX_DEPLOYMENT_TARGET=13.0
for t in aarch64-apple-ios aarch64-apple-ios-sim aarch64-apple-darwin x86_64-apple-darwin; do
  cargo build -p teqli-ffi --release --target "$t"
done
lipo -create target/{aarch64,x86_64}-apple-darwin/release/libteqli.a -output target/macos/libteqli.a
xcodebuild -create-xcframework \
  -library target/aarch64-apple-ios/release/libteqli.a -headers "$HEADERS" \
  -library target/aarch64-apple-ios-sim/release/libteqli.a -headers "$HEADERS" \
  -library target/macos/libteqli.a -headers "$HEADERS" \
  -output "$OUT"
