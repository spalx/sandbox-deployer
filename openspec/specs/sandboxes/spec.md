# sandboxes Specification

## Purpose
A sandbox is a full running copy of the configured repository on one branch, owned by the user who deployed it.

## Requirements

### Requirement: Deploy a sandbox
A signed-in user SHALL be able to deploy a sandbox with one action. The branch SHALL be the repository's default branch
unless the user picks another. The visibility SHALL be private unless the user ticks the option before deploying.

#### Scenario: Deploy with the defaults
- **WHEN** a user deploys without changing anything and a spot is free
- **THEN** a private sandbox on the default branch is created, owned by that user

#### Scenario: Deploy a chosen branch
- **WHEN** a user picks a branch from the repository's branches and deploys
- **THEN** the sandbox runs that branch

#### Scenario: Branch does not exist
- **WHEN** the requested branch is not in the repository
- **THEN** the request is refused and no spot is taken

### Requirement: Show progress
The dashboard SHALL show each sandbox's state (queued, deploying, running, failed, destroying), its branch, its commit
and its deployment log, and SHALL update without a reload. A user SHALL receive updates only for sandboxes they may see.

#### Scenario: Deployment finishes
- **WHEN** a sandbox becomes ready while its owner has the dashboard open
- **THEN** its state changes to running and the open button becomes available without a reload

#### Scenario: Deployment fails
- **WHEN** a deployment fails or exceeds its time limit
- **THEN** the state is failed, the reason and log are shown, and the owner can retry, switch branch or destroy it

#### Scenario: Secrets in the log
- **WHEN** the output of a deployment contains the value of a secret the deployer was given
- **THEN** the stored and shown log has it replaced

### Requirement: Switch the branch
The owner SHALL be able to move a running or failed sandbox to another branch, or redeploy the same branch at its latest
commit. The address SHALL stay the same. The sandbox's data SHALL start clean, because another branch's database can be
incompatible. The user SHALL be told this before confirming.

#### Scenario: Switch to another branch
- **WHEN** the owner confirms a switch
- **THEN** the sandbox is redeployed on the new branch with clean data and files at the same address

#### Scenario: Switch while deploying
- **WHEN** a switch is asked for while the sandbox is queued, deploying or destroying
- **THEN** it is refused with status 409

### Requirement: Destroy a sandbox
Only the owner SHALL be able to destroy a sandbox. Destroying SHALL remove its containers, data and network, and free its
spot.

#### Scenario: Owner destroys it
- **WHEN** the owner confirms
- **THEN** nothing of the sandbox is left on the server and one more spot is free

#### Scenario: Someone else tries
- **WHEN** another user asks to destroy or switch a visible sandbox
- **THEN** the request is refused with status 403

### Requirement: Visibility
A private sandbox SHALL be visible only to its owner. A visible sandbox SHALL be seen and opened by every signed-in
user. The owner SHALL be able to change the visibility later.

#### Scenario: Another user's private sandbox
- **WHEN** a user lists sandboxes or asks for a private sandbox they do not own
- **THEN** it is absent from the list, and asking for it answers 404

#### Scenario: Another user's visible sandbox
- **WHEN** a user lists sandboxes
- **THEN** visible sandboxes of others appear with their owner's name and an open button, without switch or destroy

### Requirement: Survive a restart
Sandboxes SHALL keep running when the deployer restarts, and SHALL come back with the platform when the server restarts.
A deployment interrupted by a restart SHALL end as failed rather than stay in progress.

#### Scenario: Deployer restarts mid-deployment
- **WHEN** the deployer stops during a deployment and starts again
- **THEN** that sandbox is failed and can be retried, and running sandboxes are unaffected

#### Scenario: Server restarts
- **WHEN** the server restarts while sandboxes are running, also after access to one was withdrawn
- **THEN** the dashboard and every running sandbox can be opened again without anyone starting them
