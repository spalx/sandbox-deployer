# Design

## Context

The deployer knows nothing about the repository it runs; the recipe does. Data follows the same line: the deployer
offers directories and hands one over, and only the recipe knows what is in it.

## Decisions

### 1. A directory of directories
`SANDBOX_DATA_DIR` is an absolute path on the server. Each directory in it that has an `about.json` with a `title` and a
`description` is a data set, named by its directory (`[a-z0-9-]`, at most 50 characters). The list is read on each
request, so adding one needs no restart. A directory without a valid `about.json` is left out with a warning, as
another one may be fine. An empty setting means there are none. `compose.yml` mounts the directory read-only into the
deployer at `/data-sets`, so it can list it.

### 2. Only the chosen one is mounted
A sandbox with a data set gets its directory read-only at `/data-set`, and the recipe finds that path in
`SANDBOX_DATA_DIR`. Without one, there is no mount and no variable. The mount belongs to the container, which each
deployment makes anew.

### 3. Part of the sandbox
The name is kept in `sandboxes.data_set`, null for an empty start. A switch keeps it unless another one, or null, is
given. A name that is not offered is refused with 400. When the data set of a sandbox was removed from the server, a
redeployment that does not name another fails with 400 too.

### 4. Contract
- Deployer action `deployer.getDataSets` → `{ "data_sets": [{ "name", "title", "description" }] }`, sorted by title.
- `deployer.createSandbox` and `deployer.deploySandbox` take an optional `data_set`: a name, or null. Left out, it is
  null on creation and unchanged on a deployment.
- Every sandbox in an answer or an event has `data_set`: a name or null.
- `GET /api/v1/data-sets` for every signed-in user answers the same object. `POST /api/v1/sandboxes` and
  `POST /api/v1/sandboxes/:id/deployments` pass `data_set` on.

### 5. Dashboard
Both dialogs show a "Starting data" choice only when there are data sets, or when the sandbox to switch has one, so it
can go back to an empty start after its data set was removed: "Empty" and each title, with its description
below the chosen one. The deploy dialog starts at "Empty", the switch dialog at the sandbox's own. The list and the
details show the title of a sandbox's data set. If the list of data sets cannot be loaded, deploying empty still works.

## Risks / Trade-offs

- [A data set fills the sandbox's disk] → Its size counts towards `SANDBOX_DISK_GB`, which the README says.
- [A data set holds personal data] → The README says to mask it first.
