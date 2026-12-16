# deployment-recipe Specification

## Purpose
The deployer knows nothing about the repository it runs. A recipe, kept with the deployment's settings, says how to
start it.

## Requirements

### Requirement: Configured repository
The repository SHALL come from an environment setting. The deployer SHALL contain no name, path or port of any
particular repository.

#### Scenario: Another repository
- **WHEN** the repository setting and the recipe are replaced and the deployer restarts
- **THEN** new sandboxes run the other repository, with no code change

#### Scenario: Setting is missing
- **WHEN** the repository setting or the recipe is missing
- **THEN** the deployer refuses to start and says which one

### Requirement: Recipe contract
The recipe SHALL be a directory with an executable `deploy.sh`. It SHALL run inside the sandbox, in a checkout of the
chosen branch, with its own Docker engine, and SHALL be given the sandbox's id, address, branch and checkout path. The
deployment SHALL succeed when the recipe exits with 0 and the sandbox then answers on its web port.

#### Scenario: Recipe succeeds
- **WHEN** the recipe exits with 0 and the web port answers
- **THEN** the sandbox is running

#### Scenario: Recipe exits with an error
- **WHEN** the recipe exits with another status
- **THEN** the deployment is failed, with the recipe's output in the log

### Requirement: Notes for the user
A recipe SHALL be able to leave a short text for the people who may open the sandbox, such as the account to sign in
with. The dashboard SHALL show it as plain text.

#### Scenario: Recipe leaves notes
- **WHEN** a recipe writes its notes file
- **THEN** users who may see the sandbox can read it on the dashboard

### Requirement: Short-lived repository key
The key that reads the repository SHALL be in the sandbox only while a deployment runs.

#### Scenario: After deployment
- **WHEN** a deployment ends, whether it succeeded or failed
- **THEN** the key is no longer in the sandbox

### Requirement: Hand over the chosen data set
The recipe SHALL find each chosen data set in a read-only directory of its name, in the directory `SANDBOX_DATA_DIR`
names. Without any, the variable SHALL not be set.

#### Scenario: With a data set
- **WHEN** a sandbox is deployed with a data set
- **THEN** the recipe can read its files and cannot change them

#### Scenario: With two data sets
- **WHEN** a sandbox is deployed with two of three data sets
- **THEN** the recipe can read the files of those two, and does not see the third

#### Scenario: Empty start
- **WHEN** a sandbox is deployed empty
- **THEN** the recipe runs without the variable
