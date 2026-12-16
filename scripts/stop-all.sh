#!/usr/bin/env bash
# scripts/stop-all.sh [prod|local]: stops the platform and keeps its data. Sandboxes keep running.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
source scripts/inc/services.sh

MODE="${1:-prod}"
contains "$MODE" "${MODES[@]}" || fail "unknown mode ${MODE}; use one of: ${MODES[*]}"

for ((i = ${#ALL_SERVICES[@]} - 1; i >= 0; i--)); do
  compose "${ALL_SERVICES[$i]}" "$MODE" down
done
