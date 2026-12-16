#!/bin/sh
# Runs from /docker-entrypoint.d/ before nginx starts, so a failure here stops the container.
set -eu

OUTPUT=/etc/nginx/security-headers.conf

fail() {
    echo "$0: $1" >&2
    exit 1
}

origin_of() {
    printf '%s' "$1" | sed -E 's|^([A-Za-z][A-Za-z0-9+.-]*://[^/?#]+).*$|\1|'
}

SOURCES=""

allow() {
    [ -n "$1" ] || fail "$2 is not set"
    http_source=$(origin_of "$1")
    # A browser drops a source whose host has other characters, and the page could then reach nothing.
    printf '%s' "$http_source" | grep -Eq '^https?://[A-Za-z0-9.-]+(:[0-9]+)?$' \
        || fail "$2 is not an http(s) URL the policy can allow: $1"
    case "$http_source" in
        https://*) ws_source="wss://${http_source#https://}" ;;
        *) ws_source="ws://${http_source#http://}" ;;
    esac
    for source in "$http_source" "$ws_source"; do
        case " $SOURCES " in
            *" $source "*) ;;
            *) SOURCES="$SOURCES $source" ;;
        esac
    done
}

# Requests go to the API base URL and live updates to the backend URL, so both are allowed.
allow "${VITE_API_BASE_URL:-}" VITE_API_BASE_URL
allow "${VITE_BACKEND_URL:-}" VITE_BACKEND_URL

# PrimeVue adds <style> elements while the page runs, so inline styles stay allowed.
POLICY="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'$SOURCES; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"

HEADER=Content-Security-Policy
# Report-only lets a rollout see what the policy would block without blocking it.
if [ "${CSP_REPORT_ONLY:-}" = "1" ]; then
    HEADER=Content-Security-Policy-Report-Only
fi

cat > "$OUTPUT" <<EOF
add_header $HEADER "$POLICY" always;
add_header X-Content-Type-Options nosniff always;
add_header Referrer-Policy same-origin always;
add_header Cross-Origin-Opener-Policy same-origin always;
EOF
echo "$0: sending $HEADER: $POLICY"
