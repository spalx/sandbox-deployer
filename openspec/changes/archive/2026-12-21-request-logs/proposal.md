## Why

The proxy logs each request as JSON, but under names of its own (`address`, `seconds`) and only to Docker's local
files, which are lost when the container is replaced. A host that keeps its logs elsewhere can't send them there, and a
log pipeline that masks client addresses by the usual field names wouldn't recognise `address`.

## What Changes

- The proxy's access log uses the common field names: `time`, `host`, `method`, `path` (no query string), `protocol`,
  `status`, `bytes`, `request_time`, `upstream_time`, `ip` and `user_agent`.
- A server can add its own untracked `env/<service>/compose.yml`, merged after the service's compose files. The example
  for the proxy sends its output through Docker's `fluentd` driver to `127.0.0.1:24224`, asynchronously.
- The proxy's test checks the log line's fields.

## Capabilities

### New Capabilities

- `request-logs`: what the proxy logs about each request, and how a server sends it on.

### Modified Capabilities

None.

## Impact

- `services/core/reverse-proxy/templates/default.conf.template`, `test.sh`, `scripts/inc/services.sh`, `.gitignore`,
  `env/reverse-proxy/compose.yml.example`, README. Without the server's own file, the proxy logs as before.
