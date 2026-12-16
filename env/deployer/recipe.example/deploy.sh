#!/usr/bin/env bash
# Starts a repository whose compose file publishes its site on the port in SANDBOX_HTTP_PORT.
set -euo pipefail

cd "$SANDBOX_DIR"

docker compose up --detach --build --wait

printf 'Branch %s at commit %s\n' "$SANDBOX_BRANCH" "$SANDBOX_COMMIT" > "$SANDBOX_NOTES_FILE"
