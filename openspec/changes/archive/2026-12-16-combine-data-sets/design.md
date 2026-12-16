# Design

## Context

A data set is a directory on the server with an `about.json`. The deployer offers them and only the recipe knows what is
in them, which stays so.

## Decisions

### 1. A list in place of a name
`sandboxes.data_sets` is an array of names, empty for an empty start. The migration turns a name into a list of one. Left
out of a creation, it is empty; left out of a deployment, the sandbox keeps its own.

### 2. What a data set needs
`about.json` can have `requires`, a list of names. A data set that needs one that is not offered is left out with a
warning, like one without a valid `about.json`, as nobody could choose it. The deployer refuses a choice without
everything it needs with 400, rather than adding it, so a caller always gets what it asked for. The dashboard completes
the choice before it sends it.

### 3. One mount for each
Each chosen data set is mounted read-only at `/data-sets/<name>`, and `SANDBOX_DATA_DIR` is `/data-sets`. Without any,
there is no mount and no variable.

### 4. Contract
- `deployer.getDataSets` → `{ "data_sets": [{ "name", "title", "description", "requires" }] }`, those that need nothing
  first, then by title.
- `data_sets` replaces `data_set` in `deployer.createSandbox`, `deployer.deploySandbox`, every sandbox, and the same
  requests of the API gateway. A name may be there once, and at most 50 names.

### 5. Dashboard
Both dialogs show a checkbox for each data set with its description and what it needs. One that the sandbox to switch
started on and that was removed from the server is shown by its name, ticked, so it can be unticked. The list and the
details show the titles.

## Risks / Trade-offs

- [The deployer, gateway and dashboard disagree while they are updated] → They are updated together by one command, and
  only deploying is affected for that minute.
- [Two data sets hold parts that do not fit each other] → Whoever makes them says so with `requires`.
