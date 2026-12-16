#!/usr/bin/env bash
# scripts/run-service.sh <service> [prod|local]: builds and starts one service.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
source scripts/inc/services.sh

SERVICE="${1:-}"
MODE="${2:-prod}"
contains "$SERVICE" "${ALL_SERVICES[@]}" || fail "unknown service '${SERVICE}'; use one of: ${ALL_SERVICES[*]}"
contains "$MODE" "${MODES[@]}" || fail "unknown mode ${MODE}; use one of: ${MODES[*]}"

check_env "$MODE"
copy_env
create_networks
start_service "$SERVICE" "$MODE"
