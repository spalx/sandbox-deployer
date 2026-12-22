# sandbox-deployer

A dashboard that deploys running copies of one repository, on your own server. Each copy is a sandbox with its own
address. A user signs in with an emailed code, picks a branch, deploys, and can later switch the branch or destroy the
sandbox. A sandbox is private to its owner unless they make it visible to the other users.

Every sandbox is one container with a Docker engine of its own, run by [Sysbox](https://github.com/nestybox/sysbox)
without privileges on the server. It has no published port: visitors reach it only through the reverse proxy, after the
dashboard has let them in.

## Installing

You need an Ubuntu server, a domain with a wildcard DNS record pointing to it, a proxy in front that ends TLS, such as
Cloudflare, and a Mailgun account for the sign-in codes.

1. **Server:** clone the repository to `/opt/sandbox-deployer` and run `sudo scripts/server/prepare.sh`. It installs
   Docker, Sysbox and a firewall that keeps sandboxes away from the server.
2. **Settings:** run `scripts/setup.sh`. It creates `env/<service>/.env` from the examples, with fresh secrets. Then set:
   - `env/deployer/.env`: the repository, its read-only key or token, the recipe, the domain and the limits of a sandbox;
   - `env/api-gateway/.env`, `env/web-admin/.env` and `env/reverse-proxy/.env`: the addresses, the first administrator
     and the sender of the emails;
   - `env/email-delivery/.env`: `PROVIDERS=real` and the Mailgun values.
3. **Visitors' addresses:** if a proxy is in front, copy `env/reverse-proxy/real-ip.conf.example` to `real-ip.conf` and
   list that proxy's addresses.
4. **Request logs (optional):** the proxy logs one JSON line per request, without query strings. To send them to a log
   collector, copy `env/reverse-proxy/compose.yml.example` to `compose.yml` beside it: it logs through Docker's
   `fluentd` driver to `127.0.0.1:24224`, asynchronously, so a stopped collector never blocks the proxy.
5. **Start:** run `scripts/run-all.sh prod`. It names any setting that is missing before it starts anything.
6. **Check:** run `scripts/server/check-isolation.sh`.

`scripts/run-all.sh local` starts the same services with fake email. The codes are at
`http://127.0.0.1:3140/_test/outbox`.

## The recipe

`deploy.sh` in the recipe directory starts the repository inside a sandbox and serves it on the port in
`SANDBOX_HTTP_PORT`. `env/deployer/recipe.example` runs a repository's compose file. Keep your own in
`env/deployer/recipe`, which git ignores. It can read:

| Variable | Holds |
|---|---|
| `SANDBOX_DIR` | The checked-out repository |
| `SANDBOX_BRANCH`, `SANDBOX_COMMIT` | What is being deployed |
| `SANDBOX_URL`, `SANDBOX_HOST` | The sandbox's address |
| `SANDBOX_HTTP_PORT` | The port to serve on |
| `SANDBOX_DATA_DIR` | Holds a read-only directory for each chosen data set, by its name. Not set when the sandbox starts empty |
| `SANDBOX_NOTES_FILE` | A file whose text the dashboard shows, such as how to sign in |
| `SANDBOX_GIT_KEY_FILE` or `SANDBOX_GIT_TOKEN_FILE` | The repository's credential, there only while the recipe runs |

## Data sets

A sandbox starts empty unless the server has data sets to choose from, such as a large database to test a slow query on.
Set `SANDBOX_DATA_DIR` in `env/deployer/.env` to a directory on the server that holds one directory for each data set:

```
/srv/data-sets/
└── large-shop/        up to 50 lowercase letters, digits and hyphens
    ├── about.json     {"title": "Large shop", "description": "A year of orders"}
    └── ...            whatever your recipe loads, such as a dump or a ready database volume
```

The dashboard then offers each one as a checkbox, and a sandbox can start on several. When one makes no sense without
another, name the other in its `about.json`: `"requires": ["large-shop"]`. It can then only be chosen together with that one.

A data set added later appears without a restart. One without a valid `about.json`, or that requires one that is not
there, is left out with a warning in the deployer's log. The recipe copies or restores what it needs from
`SANDBOX_DATA_DIR/<name>` into the sandbox, so each deployment starts on the same data again.

- **Size:** the data a recipe loads counts towards the sandbox's `SANDBOX_DISK_GB`, so leave room for it.
- **Personal data:** mask real personal data before you put it there. Everyone who can deploy can read it.
