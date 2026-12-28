#!/bin/sh
# Compile the Blood core to docs/angiogen.wasm.
# Needs Blood 0.0.25, Clang and wasm-ld on PATH (or BLOOD_CC and BLOOD_WASM_LD).
set -eu
cd "$(dirname "$0")/../core"
blood build angio.version -o ../docs/angiogen.wasm --emit cdylib --target wasm32-unknown-unknown --release
chmod 644 ../docs/angiogen.wasm
