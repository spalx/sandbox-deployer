# deployment-recipe Specification

## ADDED Requirements

### Requirement: Hand over the chosen data set
The recipe SHALL find the chosen data set in a read-only directory named by `SANDBOX_DATA_DIR`. Without one, the variable
SHALL not be set.

#### Scenario: With a data set
- **WHEN** a sandbox is deployed with a data set
- **THEN** the recipe can read its files and cannot change them

#### Scenario: Empty start
- **WHEN** a sandbox is deployed empty
- **THEN** the recipe runs as before, without the variable
