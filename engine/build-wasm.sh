#!/usr/bin/env bash
# Builds the engine to WebAssembly: web/public/engine/engine.js + engine.wasm.
# Needs the Emscripten SDK on PATH (source emsdk_env.sh first).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/web/public/engine"
command -v em++ >/dev/null || { echo "em++ not found: install emsdk and source emsdk_env.sh" >&2; exit 1; }
mkdir -p "$out"
# -sDYNAMIC_EXECUTION=0: no eval/new Function, so the strict CSP in vercel.json can stay.
# -fexceptions: a bad nodeCount throws std::invalid_argument, which JS can catch instead of aborting.
em++ -std=c++17 -O2 -fexceptions -I "$root/engine/src" \
  "$root/engine/src/simulator.cpp" "$root/engine/wasm/bindings.cpp" \
  -lembind -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createEngine \
  -sALLOW_MEMORY_GROWTH=1 -sDYNAMIC_EXECUTION=0 -sENVIRONMENT=web,worker,node \
  -o "$out/engine.js"
echo "built $out/engine.js and $out/engine.wasm"
