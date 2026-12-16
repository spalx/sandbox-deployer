# Proposal

## Why

A sandbox always starts empty. Some problems, such as a slow query or a slow migration, show only on a large database,
and filling one by hand for every sandbox is not practical.

## What Changes

- The server can hold data sets: directories whose content a recipe knows how to load, such as ready database volumes.
- The deploy and switch dialogs offer "Empty" and each data set, when there is at least one.
- The recipe receives the chosen one as a read-only directory and loads it.

## Capabilities

### New Capabilities

- `data-sets`: offering data sets and starting a sandbox on one.

### Modified Capabilities

- `deployment-recipe`: the recipe receives the chosen data set.

## Impact

- Deployer: one setting, one action, one column. Gateway: one route, one field. Dashboard: one choice in two dialogs.
- Without the setting nothing changes.
