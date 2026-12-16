#!/bin/sh
# The exporter takes its password only as a flag, so the flag goes into a file it reads through @file and never shows
# in the process list.
set -eu

umask 077
printf -- '--sasl.password=%s\n' "$KAFKA_EXPORTER_PASSWORD" >/tmp/args
unset KAFKA_EXPORTER_PASSWORD

# Kafka's internal topics hold no consumer's data, and with the broker down their many partitions are looked up one by
# one, long enough for every scrape to time out and hide that the broker is gone.
exec /bin/kafka_exporter \
  --kafka.server=kafka:9092 \
  --topic.exclude='^__' \
  --kafka.version=3.9.0 \
  --sasl.enabled \
  --sasl.mechanism=scram-sha512 \
  --sasl.username=kafka-exporter \
  @/tmp/args
