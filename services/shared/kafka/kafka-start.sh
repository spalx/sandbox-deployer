#!/bin/bash

# A file that cannot be applied leaves the broker running but unhealthy, so its data is never at risk.

set -uo pipefail

CLIENTS_FILE=/etc/kafka/clients.conf
APPLIED_FILE=/tmp/clients-applied
BOOTSTRAP=localhost:9093
BIN=/opt/kafka/bin

NAME_PATTERN='^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$'
PASSWORD_PATTERN='^[A-Za-z0-9._-]{8,}$'
TOPIC_PATTERN='^[A-Za-z0-9._-]{1,249}$'

# A restarted container keeps its filesystem, so an old marker must not pass the first healthcheck.
rm -f "$APPLIED_FILE"

log() {
  echo "[kafka-start] $*"
}

# Never prints a password: every message names a line, a client or a topic.
fail() {
  log "clients.conf was not applied, Kafka stays unhealthy: $*"
  exit 1
}

admin() {
  local tool="$1"
  shift
  "$BIN/$tool.sh" --bootstrap-server "$BOOTSTRAP" "$@"
}

declare -A PASSWORDS WRITES READS DESCRIBES
CLIENTS=()

check_topics() {
  local line_no="$1" list="$2" topic
  [[ "$list" == "-" ]] && return 0
  IFS=',' read -r -a topics <<<"$list"
  for topic in "${topics[@]}"; do
    if [[ ! "$topic" =~ $TOPIC_PATTERN || "$topic" == "." || "$topic" == ".." ]]; then
      fail "line ${line_no}: '${topic}' is not a valid topic name"
    fi
  done
}

read_clients() {
  [[ -f "$CLIENTS_FILE" ]] || fail "${CLIENTS_FILE} is missing"

  local line_no=0 line name password writes reads describes extra
  while IFS= read -r line || [[ -n "$line" ]]; do
    line_no=$((line_no + 1))
    [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue

    read -r name password writes reads describes extra <<<"$line"
    [[ -n "$reads" && -z "$extra" ]] \
      || fail "line ${line_no}: expected 4 or 5 columns: name password writes reads [describes]"
    describes="${describes:--}"
    [[ "$describes" == "all" || "$describes" == "-" ]] \
      || fail "line ${line_no}: the describes column of '${name}' must be all or -"
    [[ "$name" =~ $NAME_PATTERN ]] || fail "line ${line_no}: '${name}' is not a valid client name"
    [[ -z "${PASSWORDS[$name]+set}" ]] || fail "line ${line_no}: client '${name}' is listed twice"
    [[ "$password" =~ $PASSWORD_PATTERN ]] \
      || fail "line ${line_no}: the password of '${name}' must be at least 8 letters, digits, '.', '_' or '-'"
    check_topics "$line_no" "$writes"
    check_topics "$line_no" "$reads"

    CLIENTS+=("$name")
    PASSWORDS[$name]="$password"
    WRITES[$name]="$writes"
    READS[$name]="$reads"
    DESCRIBES[$name]="$describes"
  done <"$CLIENTS_FILE"

  ((${#CLIENTS[@]} > 0)) || fail "${CLIENTS_FILE} lists no client"
}

topic_args() {
  local list="$1" topic
  [[ "$list" == "-" ]] && return 0
  IFS=',' read -r -a topics <<<"$list"
  for topic in "${topics[@]}"; do
    printf -- '--topic\n%s\n' "$topic"
  done
}

wait_for_broker() {
  until admin kafka-broker-api-versions >/dev/null 2>&1; do
    sleep 2
  done
}

apply_users() {
  local name existing
  existing=$(admin kafka-configs --describe --entity-type users) || fail "could not list users"

  # --add-config-file rejects the SCRAM-SHA-512 key, so the password is an argument: visible only to processes in
  # this container, never logged.
  for name in "${CLIENTS[@]}"; do
    admin kafka-configs --alter --entity-type users --entity-name "$name" \
      --add-config "SCRAM-SHA-512=[password=${PASSWORDS[$name]}]" >/dev/null 2>&1 \
      || fail "could not set the password of '${name}'"
  done

  while IFS= read -r name; do
    [[ -z "$name" || -n "${PASSWORDS[$name]+set}" ]] && continue
    admin kafka-configs --alter --entity-type users --entity-name "$name" --delete-config SCRAM-SHA-512 >/dev/null \
      || fail "could not remove user '${name}'"
    log "removed user '${name}', which clients.conf no longer lists"
  done < <(sed -n "s/^SCRAM credential configs for user-principal '\(.*\)' are .*/\1/p" <<<"$existing")
}

apply_topics() {
  local existing topic name created=0
  existing=$(admin kafka-topics --list) || fail "could not list topics"

  declare -A wanted=()
  for name in "${CLIENTS[@]}"; do
    for topic in ${WRITES[$name]//,/ } ${READS[$name]//,/ }; do
      [[ "$topic" == "-" ]] || wanted[$topic]=1
    done
  done

  for topic in "${!wanted[@]}"; do
    grep -Fxq -- "$topic" <<<"$existing" && continue
    admin kafka-topics --create --if-not-exists --topic "$topic" --replication-factor 1 >/dev/null 2>&1 \
      || fail "could not create topic '${topic}'"
    created=$((created + 1))
  done
  log "created ${created} missing topic(s)"
}

# One "principal|resource type|resource name|operation" line per permission clients.conf gives.
wanted_bindings() {
  local name topic
  for name in "${CLIENTS[@]}"; do
    if [[ "${DESCRIBES[$name]}" == "all" ]]; then
      echo "User:${name}|TOPIC|*|DESCRIBE"
      echo "User:${name}|GROUP|*|DESCRIBE"
    fi
    for topic in ${WRITES[$name]//,/ }; do
      [[ "$topic" == "-" ]] && continue
      echo "User:${name}|TOPIC|${topic}|WRITE"
      echo "User:${name}|TOPIC|${topic}|DESCRIBE"
    done
    [[ "${READS[$name]}" == "-" ]] && continue
    for topic in ${READS[$name]//,/ }; do
      echo "User:${name}|TOPIC|${topic}|READ"
      echo "User:${name}|TOPIC|${topic}|DESCRIBE"
    done
    echo "User:${name}|GROUP|${name}-group|READ"
    echo "User:${name}|GROUP|${name}-group|DESCRIBE"
  done
}

add_acls() {
  local name args
  for name in "${CLIENTS[@]}"; do
    # Describing every topic and group is what measuring consumer lag needs; it reads no message.
    if [[ "${DESCRIBES[$name]}" == "all" ]]; then
      admin kafka-acls --add --allow-principal "User:${name}" --operation Describe --topic '*' --group '*' >/dev/null \
        || fail "could not let '${name}' describe every topic and group"
    fi
    if [[ "${WRITES[$name]}" != "-" ]]; then
      mapfile -t args < <(topic_args "${WRITES[$name]}")
      admin kafka-acls --add --allow-principal "User:${name}" --operation Write --operation Describe "${args[@]}" >/dev/null \
        || fail "could not give '${name}' its writes"
    fi
    if [[ "${READS[$name]}" != "-" ]]; then
      mapfile -t args < <(topic_args "${READS[$name]}")
      admin kafka-acls --add --allow-principal "User:${name}" --operation Read --operation Describe "${args[@]}" \
        --group "${name}-group" >/dev/null \
        || fail "could not give '${name}' its reads"
    fi
  done
}

# The CLI removes only by resource and operation, so every existing binding is parsed out of the full
# listing; a listing that does not parse stops here.
remove_other_acls() {
  local listing parsed listed wanted removed=0
  local principal type name pattern operation permission host
  local -a resource_flag principal_flag
  listing=$(admin kafka-acls --list) || fail "could not list permissions"
  parsed=$(awk '
    /^Current ACLs for resource `ResourcePattern\(/ {
      if (match($0, /resourceType=[A-Z_]+, name=.*, patternType=[A-Z]+\)/) == 0) { print "UNPARSED"; next }
      spec = substr($0, RSTART, RLENGTH - 1)
      type = spec; sub(/^resourceType=/, "", type); sub(/, name=.*/, "", type)
      pattern = spec; sub(/.*, patternType=/, "", pattern)
      name = spec; sub(/^resourceType=[A-Z_]+, name=/, "", name); sub(/, patternType=[A-Z]+$/, "", name)
      next
    }
    /^[[:space:]]*\(principal=/ {
      if (type == "" || match($0, /principal=[^,]*, host=[^,]*, operation=[A-Z_]+, permissionType=[A-Z]+\)/) == 0) {
        print "UNPARSED"; next
      }
      entry = substr($0, RSTART, RLENGTH - 1)
      n = split(entry, parts, ", ")
      for (i = 1; i <= n; i++) { sub(/^[a-zA-Z]+=/, "", parts[i]) }
      print parts[1] "|" type "|" name "|" pattern "|" parts[3] "|" parts[4] "|" parts[2]
    }
  ' <<<"$listing")

  listed=$(grep -c '(principal=' <<<"$listing" || true)
  if grep -q '^UNPARSED$' <<<"$parsed" || [[ "$listed" -ne "$(grep -c . <<<"$parsed" || true)" ]]; then
    fail "could not read the current permissions, none were removed"
  fi

  wanted=$(wanted_bindings)
  while IFS='|' read -r principal type name pattern operation permission host; do
    [[ -z "$principal" ]] && continue
    if [[ "$pattern" == "LITERAL" && "$permission" == "ALLOW" && "$host" == "*" ]] \
      && grep -Fxq -- "${principal}|${type}|${name}|${operation}" <<<"$wanted"; then
      continue
    fi

    case "$type" in
      TOPIC) resource_flag=(--topic "$name") ;;
      GROUP) resource_flag=(--group "$name") ;;
      CLUSTER) resource_flag=(--cluster) ;;
      TRANSACTIONAL_ID) resource_flag=(--transactional-id "$name") ;;
      DELEGATION_TOKEN) resource_flag=(--delegation-token "$name") ;;
      USER) resource_flag=(--user-principal "$name") ;;
      *) fail "cannot remove a permission on a resource of type ${type}" ;;
    esac
    if [[ "$permission" == "ALLOW" ]]; then
      principal_flag=(--allow-principal "$principal" --allow-host "$host")
    else
      principal_flag=(--deny-principal "$principal" --deny-host "$host")
    fi

    admin kafka-acls --remove --force "${principal_flag[@]}" --operation "$operation" \
      "${resource_flag[@]}" --resource-pattern-type "$pattern" >/dev/null \
      || fail "could not remove ${operation} on ${type} '${name}' from ${principal}"
    log "removed ${operation} on ${type} '${name}' from ${principal}, which clients.conf does not give"
    removed=$((removed + 1))
  done <<<"$parsed"
  log "removed ${removed} permission(s) that clients.conf does not give"
}

provision() {
  read_clients
  wait_for_broker
  apply_users
  apply_topics
  add_acls
  remove_other_acls
  touch "$APPLIED_FILE"
  log "applied clients.conf: ${#CLIENTS[@]} client(s)"
}

provision &

# The stock start command, as PID 1, so the broker receives the container's stop signal.
exec /etc/kafka/docker/run
