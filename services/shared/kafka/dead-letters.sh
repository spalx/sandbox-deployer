#!/bin/bash

# Lists a dead-letter topic's events, or publishes one back to the topic it failed on. Runs inside the Kafka
# container, on its local admin listener:
#   dead-letters.sh list <dead-letter-topic>
#   dead-letters.sh replay <dead-letter-topic> <offset>

set -euo pipefail

BOOTSTRAP="${DEAD_LETTERS_BOOTSTRAP:-localhost:9093}"
BIN=/opt/kafka/bin
TAB=$'\t'

usage() {
  echo "Usage: dead-letters.sh list <dead-letter-topic>" >&2
  echo "       dead-letters.sh replay <dead-letter-topic> <offset>" >&2
  exit 2
}

# One line per event: "Offset:<n>", its headers joined by "|", its key and its value, separated by tabs. A value is
# JSON, which never holds a raw tab.
read_events() {
  local topic="$1" offset="${2:-}"
  local args=(--bootstrap-server "$BOOTSTRAP" --topic "$topic" --timeout-ms 10000
    --formatter-property print.offset=true --formatter-property print.headers=true
    --formatter-property print.key=true --formatter-property 'headers.separator=|')
  if [[ -n "$offset" ]]; then
    args+=(--partition 0 --offset "$offset" --max-messages 1)
  else
    args+=(--from-beginning)
  fi
  "$BIN/kafka-console-consumer.sh" "${args[@]}" 2>/dev/null || true
}

# A header's value: the text after the first ":" of its "name:value" entry.
header() {
  local headers="$1" name="$2" entry
  IFS='|' read -r -a entries <<<"$headers"
  for entry in "${entries[@]}"; do
    if [[ "${entry%%:*}" == "$name" ]]; then
      echo "${entry#*:}"
      return
    fi
  done
}

list() {
  local topic="$1" offset headers key value
  printf 'offset\ttopic\terror\tfailed at\tbytes\n'
  while IFS="$TAB" read -r offset headers key value; do
    [[ "$offset" == Offset:* ]] || continue
    printf '%s\t%s\t%s\t%s\t%s\n' "${offset#Offset:}" "$(header "$headers" dead-letter-topic)" \
      "$(header "$headers" dead-letter-error-type)" "$(header "$headers" dead-letter-failed-at)" \
      "$(printf '%s' "$value" | wc -c | tr -d ' ')"
  done < <(read_events "$topic")
}

replay() {
  local topic="$1" wanted="$2" line offset headers key value original
  [[ "$wanted" =~ ^[0-9]+$ ]] || usage

  line=$(read_events "$topic" "$wanted" | head -1)
  IFS="$TAB" read -r offset headers key value <<<"$line"
  if [[ "$offset" != "Offset:${wanted}" ]]; then
    echo "No event at offset ${wanted} of ${topic}." >&2
    exit 1
  fi

  original=$(header "$headers" dead-letter-topic)
  if [[ -z "$original" ]]; then
    echo "The event at offset ${wanted} names no original topic." >&2
    exit 1
  fi

  # The console consumer prints a missing key as "null".
  if [[ "$key" == "null" ]]; then
    printf '%s\n' "$value" | "$BIN/kafka-console-producer.sh" --bootstrap-server "$BOOTSTRAP" --topic "$original" >/dev/null
  else
    printf '%s\t%s\n' "$key" "$value" | "$BIN/kafka-console-producer.sh" --bootstrap-server "$BOOTSTRAP" \
      --topic "$original" --reader-property parse.key=true --reader-property "key.separator=${TAB}" >/dev/null
  fi
  echo "Published offset ${wanted} of ${topic} to ${original}. Every consumer group reading ${original} receives it."
}

case "${1:-}" in
  list)
    [[ $# -eq 2 ]] || usage
    list "$2"
    ;;
  replay)
    [[ $# -eq 3 ]] || usage
    replay "$2" "$3"
    ;;
  *)
    usage
    ;;
esac
