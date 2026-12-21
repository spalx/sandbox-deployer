#!/usr/bin/env bash

# In start order.
SHARED_SERVICES=(service-discovery kafka audit-log email-delivery iam)
CORE_SERVICES=(deployer api-gateway web-admin reverse-proxy)
ALL_SERVICES=("${SHARED_SERVICES[@]}" "${CORE_SERVICES[@]}")

MODES=(prod local)

KAFKA_CLIENTS="env/kafka/clients.conf"
IAM_KEYS="env/iam/keys"
KAFKA_UID=1000

fail() {
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

contains() {
  local wanted="$1" item
  shift
  for item in "$@"; do
    [[ "$item" == "$wanted" ]] && return 0
  done
  return 1
}

service_path() {
  if contains "$1" "${CORE_SERVICES[@]}"; then echo "services/core/$1"; else echo "services/shared/$1"; fi
}

example_of() {
  if [[ -f "env/$1/.env.example" ]]; then echo "env/$1/.env.example"; else echo "$(service_path "$1")/.env.example"; fi
}

env_value() {
  { grep -E "^$2=" "$1" 2>/dev/null || true; } | tail -n1 | cut -d= -f2-
}

env_keys() {
  grep -E '^[A-Za-z_][A-Za-z0-9_]*=' "$1" | sed -E 's/=.*//' | LC_ALL=C sort -u
}

set_env_value() {
  local file="$1" key="$2" value="$3" tmp
  tmp="$(mktemp)"
  KEY="$key" VALUE="$value" awk '
    index($0, ENVIRON["KEY"] "=") == 1 { print ENVIRON["KEY"] "=" ENVIRON["VALUE"]; next } { print }' "$file" >"$tmp"
  cat "$tmp" >"$file"
  rm -f "$tmp"
}

# The base64 raw public key of a base64 PKCS#8 DER Ed25519 private key.
public_key_of() {
  local der
  der="$(mktemp)"
  printf '%s' "$1" | base64 -d >"$der"
  openssl pkey -inform DER -in "$der" -pubout -outform DER | tail -c 32 | base64
  rm -f "$der"
}

# Every signing service's public key, as TRANSPORT_TRUSTED_KEYS holds them.
trusted_keys() {
  local service private list=""
  for service in "${ALL_SERVICES[@]}"; do
    private="$(env_value "env/${service}/.env" TRANSPORT_PRIVATE_KEY)"
    [[ -n "$private" ]] && list="${list:+${list},}${service}:$(public_key_of "$private")"
  done
  echo "$list"
}

compose_args() {
  local service="$1" mode="$2" path
  path="$(service_path "$service")"
  printf -- '-p\nsandbox-deployer-%s\n-f\n%s/compose.yml\n' "$service" "$path"
  [[ -f "infra/docker/${service}/compose.yml" ]] && printf -- '-f\ninfra/docker/%s/compose.yml\n' "$service"
  [[ "$mode" == "local" && -f "infra/local/${service}/compose.yml" ]] \
    && printf -- '-f\ninfra/local/%s/compose.yml\n' "$service"
  # This server's own additions, never tracked, such as where the reverse proxy sends its logs.
  [[ -f "env/${service}/compose.yml" ]] && printf -- '-f\nenv/%s/compose.yml\n' "$service"
  return 0
}

compose() {
  local service="$1" mode="$2" args=() arg
  shift 2
  while IFS= read -r arg; do args+=("$arg"); done < <(compose_args "$service" "$mode")
  docker compose "${args[@]}" "$@"
}

# Prints every problem before anything starts, naming settings and never printing a value.
check_env() {
  local mode="$1" service file example key problems=()
  for service in "${ALL_SERVICES[@]}"; do
    file="env/${service}/.env"
    example="$(example_of "$service")"
    [[ -f "$example" ]] || continue
    if [[ ! -f "$file" ]]; then
      problems+=("${file} is missing: run scripts/setup.sh")
      continue
    fi
    while IFS= read -r key; do
      [[ -n "$key" ]] && problems+=("${file} lacks ${key}")
    done < <(LC_ALL=C comm -23 <(env_keys "$example") <(env_keys "$file"))
    if [[ "$mode" == "prod" ]] && grep -qE '=.*example\.(com|org|net)' "$file"; then
      while IFS= read -r key; do problems+=("${file}: ${key} still has an example address"); done \
        < <(grep -E '=.*example\.(com|org|net)' "$file" | grep -v '^#' | cut -d= -f1)
    fi
  done
  [[ -f "$KAFKA_CLIENTS" ]] || problems+=("${KAFKA_CLIENTS} is missing: run scripts/setup.sh")
  [[ -f "${IAM_KEYS}/jwt.pem" ]] || problems+=("${IAM_KEYS}/jwt.pem is missing: run scripts/setup.sh")
  if [[ "$mode" == "prod" && "$(env_value env/email-delivery/.env PROVIDERS)" == "fake" ]]; then
    problems+=("env/email-delivery/.env: PROVIDERS is fake, so nobody would receive a sign-in code")
  fi
  if ((${#problems[@]})); then
    printf 'Not starting anything:\n' >&2
    printf '  - %s\n' "${problems[@]}" >&2
    return 1
  fi
}

# Gives each service its settings, and every receiver the keys it trusts.
copy_env() {
  local service path keys
  keys="$(trusted_keys)"
  for service in "${ALL_SERVICES[@]}"; do
    path="$(service_path "$service")"
    [[ -f "env/${service}/.env" ]] || continue
    (umask 077 && cp "env/${service}/.env" "${path}/.env")
    grep -q '^TRANSPORT_TRUSTED_KEYS=' "${path}/.env" && set_env_value "${path}/.env" TRANSPORT_TRUSTED_KEYS "$keys"
  done
  (umask 077 && cp "$KAFKA_CLIENTS" services/shared/kafka/clients.conf)
  # Kafka's container reads it as this user.
  [[ "$(id -u)" == 0 ]] && chown "${KAFKA_UID}:${KAFKA_UID}" services/shared/kafka/clients.conf
  if [[ -f env/reverse-proxy/real-ip.conf ]]; then
    cp env/reverse-proxy/real-ip.conf services/core/reverse-proxy/real-ip.conf
  else
    cp env/reverse-proxy/real-ip.conf.example services/core/reverse-proxy/real-ip.conf
  fi
  mkdir -p services/shared/iam/app/keys
  cp "${IAM_KEYS}/jwt.pem" "${IAM_KEYS}/jwt_pub.pem" services/shared/iam/app/keys/
}

create_networks() {
  local network
  for network in shared-internal-network edge-network; do
    docker network inspect "sandbox-deployer-${network}" >/dev/null 2>&1 \
      || docker network create "sandbox-deployer-${network}" >/dev/null
  done
}

start_service() {
  local service="$1" mode="$2"
  echo "Starting ${service}"
  compose "$service" "$mode" build --quiet
  if ! compose "$service" "$mode" up -d --wait --wait-timeout "${HEALTH_WAIT_TIMEOUT:-300}"; then
    compose "$service" "$mode" ps --all >&2
    fail "${service} did not become healthy; nothing after it was started"
  fi
}
