## 1. Request logs

- [x] 1.1 Test first: `test.sh` checks the ticket request's log line has exactly the common fields. Verify it fails on
  the old format
  Done 2026-12-21: failed on the old format (`seconds`, `address`, `status` as a number), passes on the new one
- [x] 1.2 The template's `log_format requests` with the common fields. Verify `test.sh` passes in full
  Done 2026-12-21: 16 of 16
- [x] 1.3 `compose_args` adds `env/<service>/compose.yml` when present; `.gitignore` ignores it;
  `env/reverse-proxy/compose.yml.example`; README step. Verify with `docker compose config` with and without the file
  Done 2026-12-21: with it, `fluentd` to `127.0.0.1:24224` and no `json-file` options left; without it, as before
