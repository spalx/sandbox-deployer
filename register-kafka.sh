#!/bin/sh

# Never exits: every service that resolves Kafka at startup fails until this registration exists.

RETRY_INTERVAL=2
HEARTBEAT_INTERVAL=10

# The container's healthcheck reads this file. It exists only while the latest registration or heartbeat succeeded,
# and a restarted container keeps its filesystem, so it is removed before the first attempt.
REGISTERED_FILE=/tmp/registered
rm -f "$REGISTERED_FILE"

SERVICE_NAME="kafka"
HOST="kafka"
PORT=9092

# Service discovery accepts only calls signed by a service whose public key it trusts: this one signs as kafka with
# TRANSPORT_PRIVATE_KEY, base64 of an Ed25519 private key (PKCS#8 DER), kept in a file only this process can read.
WORK_DIR=$(mktemp -d)
KEY_FILE="$WORK_DIR/key.der"
umask 077
if ! printf '%s' "$TRANSPORT_PRIVATE_KEY" | base64 -d >"$KEY_FILE" 2>/dev/null \
  || ! openssl pkey -inform DER -in "$KEY_FILE" -noout 2>/dev/null; then
  echo "TRANSPORT_PRIVATE_KEY is not set to a base64 Ed25519 private key; nothing can be registered" >&2
  exit 1
fi

send_request() {
  local action=$1
  local payload=$(cat <<EOF
{
  "id": "$(uuidgen)",
  "correlation_id": "$(uuidgen)",
  "action": "$action",
  "data": {
    "service_name": "$SERVICE_NAME",
    "host": "$HOST",
    "port": $PORT
  },
  "transport": "HTTP"
}
EOF
)

  # The signature covers "<caller>\n<time in ms>\n<body>". BusyBox date has no %N, and seconds are close enough.
  local timestamp="$(date +%s)000"
  printf '%s' "$payload" >"$WORK_DIR/body"
  printf '%s\n%s\n' "$SERVICE_NAME" "$timestamp" | cat - "$WORK_DIR/body" >"$WORK_DIR/signed"
  local signature
  signature=$(openssl pkeyutl -sign -rawin -keyform DER -inkey "$KEY_FILE" -in "$WORK_DIR/signed" | base64 | tr -d '\n')

  rm -f "$WORK_DIR/reply"
  response=$(curl -s -o "$WORK_DIR/reply" -w "%{http_code}" -X POST "http://service-discovery:3099/http-transport" \
    -H "Content-Type: application/json" \
    -H "X-Transport-Caller: $SERVICE_NAME" \
    -H "X-Transport-Timestamp: $timestamp" \
    -H "X-Transport-Signature: $signature" \
    --data-binary "@$WORK_DIR/body" \
    --max-time 5)

  if [ "$response" != "200" ] && [ "$response" != "201" ]; then
    rm -f "$REGISTERED_FILE"
    echo "$action failed with HTTP $response"
    return 1
  fi

  # A refused action still answers 200: the reply then carries the error's code and message.
  if grep -q '"code": *[0-9]' "$WORK_DIR/reply" 2>/dev/null; then
    local code message
    code=$(sed -n 's/.*"code": *\([0-9]*\).*/\1/p' "$WORK_DIR/reply")
    message=$(sed -n 's/.*"message": *"\([^"]*\)".*/\1/p' "$WORK_DIR/reply")
    rm -f "$REGISTERED_FILE"
    echo "$action failed with $code: $message"
    return 1
  fi

  touch "$REGISTERED_FILE"
  return 0
}

# Wait a few seconds for Kafka to start
sleep 5

until send_request "servicediscovery.registerService"; do
  sleep "$RETRY_INTERVAL"
done

# A heartbeat rewrites the whole entry, so it also restores an expired registration.
while true; do
  sleep "$HEARTBEAT_INTERVAL"
  send_request "servicediscovery.serviceHeartbeat"
done
