# data-sets Specification

## Purpose
A data set is a prepared copy of the services' databases on the server. A sandbox can start on
several of them instead of starting empty.

## Requirements

### Requirement: Offer data sets
The dashboard SHALL offer every data set on the server as a checkbox with its title, its description and the data sets
it needs. Without any, the choice SHALL not be shown.

#### Scenario: Two data sets
- **WHEN** the server has two data sets and a user opens the deploy dialog
- **THEN** both are shown, neither is ticked, and the dialog says that the sandbox starts empty

#### Scenario: None
- **WHEN** the server has no data set
- **THEN** the dialogs do not mention data sets

#### Scenario: A broken one
- **WHEN** a directory has no valid description of itself, or needs a data set that is not offered
- **THEN** it is not offered, the others are, and a warning is logged

### Requirement: Start on a data set
A sandbox SHALL be deployed with all the chosen data sets, keep them when it is switched or redeployed, and change them
when the owner chooses others or none. An unknown data set SHALL be refused with status 400.

#### Scenario: Deploy with one
- **WHEN** a user deploys a sandbox with a data set
- **THEN** the sandbox shows its title, and its recipe ran with it

#### Scenario: Deploy with two
- **WHEN** a user deploys a sandbox with two data sets
- **THEN** the sandbox shows both titles, and its recipe ran with both

#### Scenario: Switch the branch only
- **WHEN** the owner switches the branch and leaves the data as it is
- **THEN** the sandbox starts on the same data sets again, without the changes made to them

#### Scenario: A removed data set
- **WHEN** one of a sandbox's data sets is no longer on the server and the owner redeploys without changing the choice
- **THEN** the request is refused with status 400 and the sandbox keeps running

#### Scenario: Untick a removed data set
- **WHEN** one of a sandbox's data sets is no longer on the server and the owner opens the switch dialog
- **THEN** it is shown by its name as removed, and the sandbox can be deployed once it is unticked

#### Scenario: The last data set is removed
- **WHEN** a sandbox's data set was the only one and is no longer on the server
- **THEN** the switch dialog still lets the owner choose an empty start

### Requirement: Choose what a data set needs
A data set SHALL only be deployed together with the data sets it needs.

#### Scenario: Tick one that needs another
- **WHEN** a user ticks a data set that needs another
- **THEN** the other is ticked too

#### Scenario: Untick one that another needs
- **WHEN** a user unticks a data set that a ticked one needs
- **THEN** that one is unticked too

#### Scenario: An incomplete request
- **WHEN** a request names a data set without one it needs
- **THEN** it is refused with status 400, which names both
