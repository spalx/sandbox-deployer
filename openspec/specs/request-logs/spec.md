# request-logs Specification

## Purpose
What the proxy logs about each request, without query strings and under the common field names, and how a server
sends those logs to a collector of its own.

## Requirements

### Requirement: Each request is one JSON line with the common fields
The proxy SHALL log one JSON object per request with the fields `time`, `host`, `method`, `path`, `protocol`,
`status`, `bytes`, `request_time`, `upstream_time`, `ip` and `user_agent`, and nothing else. `path` SHALL NOT carry
the query string.

#### Scenario: A ticket's request
- **WHEN** someone opens `/__sandbox/enter?ticket=secret` on a sandbox's address
- **THEN** the proxy logs one JSON line with that host, `path` `/__sandbox/enter` and `status` `"200"`, and the ticket
  appears nowhere in the log

### Requirement: A server can send the proxy's logs elsewhere
A server SHALL be able to add an untracked `env/<service>/compose.yml`, merged after the service's own compose files.
With `env/reverse-proxy/compose.yml` copied from its example, the proxy SHALL log through Docker's `fluentd` driver to
`127.0.0.1:24224`, asynchronously, labelled `logs.access-log=true`, and a stopped collector SHALL NOT block it. Without
that file, the proxy SHALL log to Docker's local files as before.

#### Scenario: A server with a log collector
- **WHEN** `env/reverse-proxy/compose.yml` is copied from its example and the proxy is started
- **THEN** its container logs with the `fluentd` driver to `127.0.0.1:24224`

#### Scenario: A server without one
- **WHEN** no such file exists
- **THEN** the proxy logs with the `json-file` driver, at most three files of 50 MB
