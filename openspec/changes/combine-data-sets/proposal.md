# Combine data sets

## Why

A sandbox starts on one data set or on none. Someone who needs a large part of the data, yet not all of it, has to wait
for everything to load and gives up the disk and memory it takes, unless the server holds one data set for every
combination.

## What Changes

- A sandbox starts on any number of data sets, which are ticked in the deploy and switch dialogs. None is an empty start.
- A data set can name others it needs. Ticking it ticks those too, and unticking one of those unticks it.
- **BREAKING** `data_set`, a name or null, becomes `data_sets`, a list of names, in the API and in every sandbox.
- **BREAKING** A recipe finds one directory for each chosen data set in `SANDBOX_DATA_DIR`, not the files of one.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `data-sets`: several can be chosen together, and one can need others.
- `deployment-recipe`: the recipe is handed all the chosen ones.

## Impact

- Deployer: the `sandboxes` table, its actions and the mounts of a sandbox's container.
- API gateway and dashboard: the requests, the dialogs, the list and the details.
- Every private recipe that reads `SANDBOX_DATA_DIR` has to be changed together with the update.
