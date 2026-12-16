#!/usr/bin/env bash
# Creates every missing settings file from its example, with a fresh secret in place of each example one. Never changes
# a file that exists.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
source scripts/inc/services.sh
umask 077

new_secret() { openssl rand -hex "${1:-32}"; }
new_signing_key() { openssl genpkey -algorithm ed25519 -outform DER | base64 | tr -d '\n'; }

fill_secrets() {
  local file="$1" key
  while IFS= read -r key; do
    case "$key" in
      TRANSPORT_PRIVATE_KEY) set_env_value "$file" "$key" "$(new_signing_key)" ;;
      DB_PASSWORD | DB_METRICS_PASSWORD | KAFKA_PASSWORD | KAFKA_EXPORTER_PASSWORD) set_env_value "$file" "$key" "$(new_secret 24)" ;;
      ENCRYPTION_SECRET | COLUMN_ENCRYPTION_KEY | COLUMN_LOOKUP_KEY | SANDBOX_PASS_SECRET) set_env_value "$file" "$key" "$(new_secret)" ;;
    esac
  done < <(env_keys "$file")
}

for service in "${ALL_SERVICES[@]}"; do
  example="$(example_of "$service")"
  file="env/${service}/.env"
  [[ -f "$example" && ! -f "$file" ]] || continue
  mkdir -p "env/${service}"
  cp "$example" "$file"
  fill_secrets "$file"
  echo "Created ${file}"
done

if [[ ! -f "${IAM_KEYS}/jwt.pem" ]]; then
  mkdir -p "$IAM_KEYS"
  openssl ecparam -name prime256v1 -genkey -noout -out "${IAM_KEYS}/jwt.pem"
  openssl ec -in "${IAM_KEYS}/jwt.pem" -pubout -out "${IAM_KEYS}/jwt_pub.pem" 2>/dev/null
  echo "Created ${IAM_KEYS}/jwt.pem"
fi

if [[ ! -f "$KAFKA_CLIENTS" ]]; then
  events="deployer.didChangeSandbox,deployer.didRemoveSandbox,deployer.didChangeCapacity,deployer.didAppendLog"
  {
    echo "# name, password, writes, reads, describes"
    echo "deployer $(env_value env/deployer/.env KAFKA_PASSWORD) ${events} -"
    echo "email-delivery $(env_value env/email-delivery/.env KAFKA_PASSWORD) emaildelivery.didSendEmail -"
    echo "api-gateway $(env_value env/api-gateway/.env KAFKA_PASSWORD) api-gateway.dead-letter ${events}"
    echo "kafka-exporter $(env_value env/kafka/.env KAFKA_EXPORTER_PASSWORD) - - all"
  } >"$KAFKA_CLIENTS"
  echo "Created ${KAFKA_CLIENTS}"
fi
