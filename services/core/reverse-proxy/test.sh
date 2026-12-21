#!/usr/bin/env bash
# Runs the proxy in front of stand-ins for the other services and checks who gets through.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

name="reverse-proxy-test-$$"
work="$(mktemp -d)"
cleanup() {
  docker rm -f "$name-proxy" "$name-upstream" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

cat >"$work/upstream.conf" <<'CONF'
server {
  listen 3005;
  location = /internal/sandbox-access/check {
    if ($http_cookie ~ "sandbox_pass=good") { return 204; }
    return 401;
  }
  location = /internal/sandbox-access/enter { return 200 "enter slug=[$http_x_sandbox_slug] ticket=[$arg_ticket]\n"; }
  location / { return 200 "api slug=[$http_x_sandbox_slug]\n"; }
}
server { listen 5174; location / { return 200 "dashboard\n"; } }
server { listen 80; location / { return 200 "sandbox cookie=[$http_cookie] upgrade=[$http_upgrade]\n"; } }
CONF
touch "$work/real-ip.conf"
chmod -R a+rX "$work"

docker network create "$name" >/dev/null
docker run -d --name "$name-upstream" --network "$name" --network-alias api-gateway --network-alias web-admin \
  --network-alias sbx-abcd1234 -v "$work/upstream.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.31.8 >/dev/null
docker run -d --name "$name-proxy" --network "$name" -p 127.0.0.1::80 -e DASHBOARD_HOST=sandboxes.example.com \
  -e API_HOST=sandboxes-api.example.com -e DASHBOARD_URL=https://sandboxes.example.com -e SANDBOX_DOMAIN=example.com \
  -e PUBLIC_SCHEME=https -v "$PWD/templates:/etc/nginx/templates:ro" \
  -v "$work/real-ip.conf:/etc/nginx/snippets/real-ip.conf:ro" nginx:1.31.8 >/dev/null
base="http://$(docker port "$name-proxy" 80)"
for _ in $(seq 1 50); do
  curl -s -o /dev/null -H 'Host: sandboxes.example.com' "$base/" && break
  sleep 0.2
done

failures=0
expect() {
  local title="$1" wanted="$2" got
  shift 2
  got="$(curl -s -m 10 -w '%{http_code} %{redirect_url}' "$@" || true)"
  if [[ "$got" == *"$wanted"* ]]; then
    echo "ok   $title"
  else
    echo "FAIL $title: wanted '$wanted', got '$got'"
    failures=$((failures + 1))
  fi
}
sandbox='Host: sbx-abcd1234.example.com'

expect "the dashboard is served" "dashboard" -H 'Host: sandboxes.example.com' "$base/"
expect "a visitor's own slug header is dropped" "slug=[]" -H 'Host: sandboxes-api.example.com' -H 'X-Sandbox-Slug: x' "$base/api/v1/me"
expect "the internal endpoints are closed on the API's address" "404" -H 'Host: sandboxes-api.example.com' "$base/internal/sandbox-access/check"
expect "no pass goes to the dashboard" "302 https://sandboxes.example.com/" -H "$sandbox" "$base/"
expect "a web socket without a pass goes to the dashboard" "302" -H "$sandbox" -H 'Upgrade: websocket' -H 'Connection: upgrade' "$base/"
expect "a web socket with a pass gets through" "upgrade=[websocket]" -H "$sandbox" -H 'Cookie: sandbox_pass=good' -H 'Upgrade: websocket' -H 'Connection: upgrade' "$base/"
expect "the pass is removed between cookies" "cookie=[a=1; b=2]" -H "$sandbox" -H 'Cookie: a=1; sandbox_pass=good; b=2' "$base/"
expect "the pass is removed first in line" "cookie=[b=2]" -H "$sandbox" -H 'Cookie: sandbox_pass=good; b=2' "$base/"
expect "the pass is removed last in line" "cookie=[a=1]" -H "$sandbox" -H 'Cookie: a=1; sandbox_pass=good' "$base/"
expect "the pass is removed when alone" "cookie=[]" -H "$sandbox" -H 'Cookie: sandbox_pass=good' "$base/"
expect "a ticket reaches the gateway with the slug" "enter slug=[abcd1234] ticket=[secret]" -H "$sandbox" "$base/__sandbox/enter?ticket=secret"
expect "the check is closed to visitors" "404" -H "$sandbox" -H 'Cookie: sandbox_pass=good' "$base/__sandbox/check"
expect "another name under the domain is unknown" "404" -H 'Host: other.example.com' "$base/"
expect "a look-alike domain is dropped" "000" -H 'Host: sbx-abcd1234.exampleXcom' "$base/"

if grep -q secret <<<"$(docker logs "$name-proxy" 2>&1)"; then
  echo "FAIL a ticket is in the log"
  failures=$((failures + 1))
else
  echo "ok   no ticket in the log"
fi
# The ticket's request, as a log pipeline reads it: one JSON object with the common access-log fields.
record="$(grep '/__sandbox/enter' <<<"$(docker logs "$name-proxy" 2>/dev/null)" | tail -1)"
if python3 -c 'import json, sys
r = json.loads(sys.argv[1])
want = {"time", "host", "method", "path", "protocol", "status", "bytes", "request_time", "upstream_time", "ip",
        "user_agent"}
assert set(r) == want, sorted(r)
assert r["host"] == "sbx-abcd1234.example.com" and r["path"] == "/__sandbox/enter" and r["status"] == "200", r' \
  "$record" 2>/dev/null; then
  echo "ok   each request is one JSON line with the common fields"
else
  echo "FAIL each request is one JSON line with the common fields: $record"
  failures=$((failures + 1))
fi
exit "$((failures > 0))"
