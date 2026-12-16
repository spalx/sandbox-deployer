# data-sets Specification

## Purpose
A data set is a prepared copy of the services' databases on the server. A sandbox can start on one instead of starting
empty.

## Requirements

### Requirement: Offer data sets
The dashboard SHALL offer every data set on the server by its title and description, next to an empty start. Without any,
the choice SHALL not be shown.

#### Scenario: Two data sets
- **WHEN** the server has two data sets and a user opens the deploy dialog
- **THEN** "Empty" is chosen and both can be chosen instead

#### Scenario: None
- **WHEN** the server has no data set
- **THEN** the dialogs look as before

#### Scenario: A broken one
- **WHEN** a directory has no valid description of itself
- **THEN** it is not offered, the others are, and a warning is logged

### Requirement: Start on a data set
A sandbox SHALL be deployed with the chosen data set, keep it when it is switched or redeployed, and change it when the
owner chooses another one or an empty start. An unknown data set SHALL be refused with status 400.

#### Scenario: Deploy with one
- **WHEN** a user deploys a sandbox with a data set
- **THEN** the sandbox shows its title, and its recipe ran with it

#### Scenario: Switch the branch only
- **WHEN** the owner switches the branch and leaves the data as it is
- **THEN** the sandbox starts on the same data set again, without the changes made to it

#### Scenario: A removed data set
- **WHEN** a sandbox's data set is no longer on the server and the owner redeploys without choosing another
- **THEN** the request is refused with status 400 and the sandbox keeps running

#### Scenario: The last data set is removed
- **WHEN** a sandbox's data set was the only one and is no longer on the server
- **THEN** the switch dialog still lets the owner choose an empty start
