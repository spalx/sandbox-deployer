#!/usr/bin/env bash
# The example recipe, after printing the repository key, loading the data sets, and ending early on the branches made for
# that.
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
if [ -n "${SANDBOX_DATA_DIR+set}" ]; then
  for data_set in "$SANDBOX_DATA_DIR"/*/; do
    if touch "${data_set}page.html" || touch "${data_set}new"; then
      echo "the data set can be changed"
      exit 4
    fi
  done
  cat "$SANDBOX_DATA_DIR"/*/page.html >settings.html
fi

exec /recipe/example.sh
