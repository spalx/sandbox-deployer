#!/usr/bin/env bash
# The example recipe, after printing the repository key and ending early on the branches made for that.
set -euo pipefail

cat "$SANDBOX_GIT_KEY_FILE"
echo "standard error before the end" >&2

if [ -f recipe-fails ]; then
  exit 3
fi
if [ -f recipe-hangs ]; then
  echo "hanging"
  sleep 600
fi

# A file git does not track, which the compose file mounts.
cp site/index.html settings.html

exec /recipe/example.sh
