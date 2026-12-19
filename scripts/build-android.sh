#!/usr/bin/env bash
# Build the core for the Compose library (bindings/android): one library for each kind of phone.
set -euo pipefail
cd "$(dirname "$0")/.."
SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
NDK="${ANDROID_NDK_HOME:-$(ls -d "$SDK"/ndk/* | sort -V | tail -1)}"
BIN="$(echo "$NDK"/toolchains/llvm/prebuilt/*/bin)"
API=24
OUT=bindings/android/src/main/jniLibs

build() { # rust-target clang-prefix android-abi
  local upper cc="$BIN/$2$API-clang"; upper=$(echo "$1" | tr 'a-z-' 'A-Z_')
  env "CARGO_TARGET_${upper}_LINKER=$cc" "CC_$1=$cc" "AR_$1=$BIN/llvm-ar" cargo build -p teqli-ffi --release --target "$1"
  mkdir -p "$OUT/$3"
  "$cc" -shared -Os -fPIC -fvisibility=hidden -Wall -Werror -Wl,--gc-sections,--exclude-libs,ALL,-z,max-page-size=16384 -s \
    -Ibindings/ffi/include bindings/android/src/main/c/jni.c "target/$1/release/libteqli.a" -o "$OUT/$3/libteqli_android.so"
}
build aarch64-linux-android aarch64-linux-android arm64-v8a
build armv7-linux-androideabi armv7a-linux-androideabi armeabi-v7a
build x86_64-linux-android x86_64-linux-android x86_64
ls -lh "$OUT"/*/*.so
