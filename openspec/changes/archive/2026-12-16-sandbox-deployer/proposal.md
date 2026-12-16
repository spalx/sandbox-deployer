## Why

Trying a branch of a multi-service repository needs a whole running copy of it. Today that means one
hand-kept copy on a shared server, which only one branch can use at a time. Teams need to start their own
copy from a page, pick its branch, and throw it away when done.

## What Changes

- A dashboard, behind a sign-in page, that shows how many sandboxes can still be deployed and how many are used.
- One button deploys a sandbox: a full running copy of one repository, on its default branch or another one.
- The creator can move a running sandbox to another branch, and destroy it.
- Each sandbox has its own address, opened with a button.
- A sandbox is private to its creator unless they tick "visible to other users" before deploying it.
- The repository, the address pattern and the limits are environment settings. How the repository is started is a
  recipe kept beside the settings, so any branch can be deployed, including ones older than this project.

## Capabilities

### New Capabilities

- `authentication`: signing in by emailed code, and who may add users.
- `sandboxes`: creating, listing, switching and destroying sandboxes, and who may do each.
- `capacity`: how many sandboxes may exist at once, and how the free count is worked out.
- `sandbox-access`: opening a sandbox at its own address, and keeping everyone else out.
- `deployment-recipe`: the contract between the deployer and the repository it runs.

### Modified Capabilities

None.

## Impact

- New repository with its own services: `api-gateway`, `web-admin`, `deployer` and `reverse-proxy`, plus the shared
  `service-discovery`, `kafka`, `iam`, `email-delivery` and `audit-log`, vendored as subtrees.
- The deployer controls the host's Docker engine, so the host must be dedicated to this project.
- Needs a wildcard DNS record for the sandboxes' addresses, and a read-only key for the repository.
