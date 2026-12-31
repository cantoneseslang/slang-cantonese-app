#!/bin/sh
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if grep -n "function collectReferencePitchPoints\|function drawReferencePitch" app.js; then
  echo "BLOCKED: app.js に赤い線の関数を戻すな。frozen/red-contour.js だけが正解。"
  exit 1
fi

if [ ! -f frozen/red-contour.js ] || [ ! -f frozen/red-contour.sha256 ]; then
  echo "BLOCKED: frozen seal がない"
  exit 1
fi

GOT="$(shasum -a 256 frozen/red-contour.js | awk '{print $1}')"
WANT="$(tr -d ' \n\r' < frozen/red-contour.sha256)"
if [ "$GOT" != "$WANT" ]; then
  echo "BLOCKED: frozen/red-contour.js が改ざんされた"
  echo "got  $GOT"
  echo "want $WANT"
  exit 1
fi

echo "frozen red contour OK"
sh "$ROOT/scripts/check-frozen-tone-heights.sh"
