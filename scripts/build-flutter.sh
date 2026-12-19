#!/usr/bin/env bash
# Build the core for the Flutter package: Android .so files (arm64, armv7, x86_64)
# and a host library for `flutter test`. Copies the example .teq files in.
set -euo pipefail
cd "$(dirname "$0")/.."
SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
NDK="${ANDROID_NDK_HOME:-$(ls -d "$SDK"/ndk/* | sort -V | tail -1)}"
BIN="$(echo "$NDK"/toolchains/llvm/prebuilt/*/bin)"
API=24
APP=demos/flutter
PKG=bindings/flutter

build() { # rust-target clang-prefix android-abi
  local upper; upper=$(echo "$1" | tr 'a-z-' 'A-Z_')
  env "CARGO_TARGET_${upper}_LINKER=$BIN/$2$API-clang" \
      "CC_$1=$BIN/$2$API-clang" "AR_$1=$BIN/llvm-ar" \
      cargo build -p teqli-ffi --release --target "$1"
  mkdir -p "$PKG/android/src/main/jniLibs/$3"
  cp "target/$1/release/libteqli.so" "$PKG/android/src/main/jniLibs/$3/"
}
build aarch64-linux-android aarch64-linux-android arm64-v8a
build armv7-linux-androideabi armv7a-linux-androideabi armeabi-v7a
build x86_64-linux-android x86_64-linux-android x86_64

cargo build -p teqli-ffi --release   # host library, used by flutter test
mkdir -p "$APP/assets"
cp examples/*.teq.json "$APP/assets/"
ls -lh "$PKG"/android/src/main/jniLibs/*/libteqli.so
