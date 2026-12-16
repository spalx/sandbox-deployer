#!/usr/bin/env bash
# scripts/run-all.sh [prod|local]: starts every service. local uses fake email, readable on 127.0.0.1:3140.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
source scripts/inc/services.sh

MODE="${1:-prod}"
contains "$MODE" "${MODES[@]}" || fail "unknown mode ${MODE}; use one of: ${MODES[*]}"

check_env "$MODE"
copy_env
create_networks
for service in "${ALL_SERVICES[@]}"; do
  start_service "$service" "$MODE"
done
