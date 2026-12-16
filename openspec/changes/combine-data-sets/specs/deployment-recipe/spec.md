## MODIFIED Requirements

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
