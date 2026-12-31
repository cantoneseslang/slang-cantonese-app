#!/bin/sh
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if grep -n "function frozenCantoneseConfirmMapY\|function frozenCantoneseToneHeightRange" app.js; then
  echo "BLOCKED: app.js に声調の高さ関数を戻すな。frozen/tone-heights.js だけが正解。"
  exit 1
fi

if [ ! -f frozen/tone-heights.js ] || [ ! -f frozen/tone-heights.sha256 ]; then
  echo "BLOCKED: tone-heights seal がない"
  exit 1
fi

GOT="$(shasum -a 256 frozen/tone-heights.js | awk '{print $1}')"
WANT="$(tr -d ' \n\r' < frozen/tone-heights.sha256)"
if [ "$GOT" != "$WANT" ]; then
  echo "BLOCKED: frozen/tone-heights.js が改ざんされた"
  echo "got  $GOT"
  echo "want $WANT"
  exit 1
fi

GUARD_HASH="$(grep -o '"[0-9a-f]\{64\}"' frozen/tone-heights-guard.js | tr -d '"' | head -n 1)"
if [ "$GUARD_HASH" != "$WANT" ]; then
  echo "BLOCKED: frozen/tone-heights-guard.js の EXPECTED が seal と違う"
  echo "guard $GUARD_HASH"
  echo "want  $WANT"
  exit 1
fi

echo "frozen tone heights OK"
