## Context

See proposal.md for the motivation. Constraints that shape the approach:

- A multi-service repository usually fixes its Compose project names, network names and host ports. Two copies on one
  Docker engine would replace each other.
- The deployer, the dashboard and the sandboxes share one server.
- Sandboxes run unreviewed branches and are reachable from the internet.
- The architecture is the one of the projects this will deploy: a gateway, an admin web app, signed HTTP calls and Kafka
  broadcasts between services, service discovery, one database per service.

## Goals / Non-Goals

**Goals:**

- Run any branch unchanged, with nothing added to it.
- One sandbox cannot affect another, the platform or the host.

**Non-Goals:**

- Several servers, or several repositories in one installation.
- Pausing a sandbox, scheduled clean-up, or deploying on every push.
- Copying real data into a sandbox.

## Decisions

### 1. Each sandbox is one container with its own Docker engine
The repository's own scripts run inside it, against its own engine, so fixed names and ports cannot collide, and one
CPU and memory limit on the outer container holds for everything in it. Destroying is removing one container, one
volume and one network.

- *Rewriting project, network and port names per copy* was rejected: it needs changes in every branch, and breaks with
  each new fixed name.
- *A virtual machine per sandbox* isolates better, but most cloud servers offer no nested virtualization.

The container runtime is a setting. `sysbox-runc` runs the nested engine without privileges and is the one for servers.
The default Docker runtime needs `--privileged`, which gives code in a sandbox a way to the host, so the deployer
refuses it unless `SANDBOX_ALLOW_PRIVILEGED=1` is set, which is meant for a developer's machine.

### 2. The deployer is written in TypeScript
Its work is calling git and Docker and waiting. The transport, service-discovery and call-signing packages exist only
for Node. Rust, Go or Python would mean writing and maintaining those again, for no gain in speed.

### 3. The recipe lives beside the settings, not in the repository
It is mounted read-only from `env/deployer/recipe`. A recipe inside the repository would exist only on branches created
after it, so an older release could not be deployed.

### 4. Services
- `api-gateway`: the only public backend. Sessions through `iam`, codes through `email-delivery`, permission checks,
  sockets, and the pass check for the reverse proxy.
- `web-admin`: the dashboard.
- `deployer`: owns sandboxes, capacity and deployments, with its own database and job queue. It is the only service
  with the host's Docker socket. It accepts signed calls from `api-gateway` only.
- `reverse-proxy`: public entry for the dashboard, the API and every sandbox.

The gateway asks the deployer over signed HTTP. The deployer announces each state change and log part over Kafka, and
the gateway passes it to the sockets of users who may see that sandbox.

### 5. Spots
`spots = min(maximum, CPU, memory, disk)`, where each resource gives `floor((server - reserve) / per sandbox)`. CPU is
multiplied by an overcommit factor, because sandboxes are idle most of the time. Memory is never overcommitted. Creating
a sandbox takes a PostgreSQL advisory lock, counts the rows and inserts in one transaction, so two requests cannot take
the same spot. A row exists until the sandbox is fully removed, so a half-removed sandbox still counts.

### 6. One address per sandbox, checked by the proxy
The address is `sbx-<id>.<domain>`, one level below the domain, since common wildcard certificates cover only one level.
The recipe serves its site and its API on that one address, so the browser sends the pass with every request.

Opening a sandbox asks the gateway for a ticket that is valid once, for 30 seconds. The sandbox's address exchanges it
at a reserved path, answered by the gateway, for an HTTP-only cookie limited to that host. nginx `auth_request` checks
the cookie for every request. The gateway keeps each answer for at most 30 seconds, which bounds how long a pass
outlives a change of visibility. The dashboard's own token is sent in a header from the dashboard's address only, so it
never reaches a sandbox.

*Publishing a port per sandbox* was rejected: Docker's published ports bypass the host firewall, and nothing would check
who connects.

### 7. Networks
Each sandbox has its own bridge network, joined only by the reverse proxy. The deployer connects the proxy when it
creates the network and again whenever it finds the proxy recreated. Firewall rules installed with the platform stop
sandbox networks from reaching the host and the cloud's metadata address.

### 8. Deployment steps
One queue job per deployment, one at a time by default, since builds use the most CPU:
create the container → wait for its engine → copy the key in → fetch the branch → remove the previous containers and
volumes, keeping images and build cache → run the recipe → remove the key → wait for the web port → running. The key is
removed in a `finally`. Output is stored in parts, with the values of known secrets replaced.

A switch is the same job on the existing sandbox. Branch names come from `git ls-remote` and are passed as arguments,
never through a shell.

## Risks / Trade-offs

- [The deployer holds the Docker socket, which equals root on the host] → It has no public route, accepts only calls
  signed by the gateway, validates every field, and runs on a server used for nothing else.
- [During a deployment, code on the branch can read the repository key] → The key must be read-only and belong to a
  machine account. It is removed when the deployment ends.
- [A sandbox is hacked through the branch it runs] → Nobody without a pass reaches it, the sandbox has only example
  settings, and it cannot reach its neighbours.
- [First deployment is slow, as every image is built] → Images and build cache stay in the sandbox for later switches.
- [Disk fills with images] → Disk is part of the spot count, and destroying removes the sandbox's volume.
- [A switch deletes the sandbox's data] → The dashboard says so before the user confirms.

## Migration Plan

New installation. On a clean server: install Docker and Sysbox, clone this repository, fill in the settings and the
recipe, point the wildcard record at the server, and start with `scripts/run-all.sh prod`. To roll back, start the
previous version; sandboxes keep running meanwhile.

## Open Questions

- The memory and CPU to give one sandbox. They are settings, to be measured with the first real recipe on the server.
