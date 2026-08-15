#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$ROOT/web/public"
emcc -O2 \
  -s WASM=1 \
  -s EXPORTED_FUNCTIONS='["_malloc","_free","_label_validate","_label_render","_label_font_load","_label_font_clear"]' \
  -s EXPORTED_RUNTIME_METHODS='["ccall","cwrap","UTF8ToString","stringToUTF8"]' \
  -I "$ROOT/core/include" -I "$ROOT/core/third_party" \
  "$ROOT/core/src/common.c" "$ROOT/core/src/json.c" "$ROOT/core/src/label.c" \
  "$ROOT/core/src/fonts.c" "$ROOT/core/src/barcode.c" "$ROOT/core/src/render.c" \
  "$ROOT/core/src/device.c" "$ROOT/core/src/layout.c" "$ROOT/core/src/wasm.c" \
  "$ROOT/core/third_party/qrcodegen.c" \
  -o "$ROOT/web/public/bakelabel.js"
echo "built: $ROOT/web/public/bakelabel.js (+ .wasm)"
