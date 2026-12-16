# sandbox-access Specification

## Purpose
Each sandbox has its own address that opens only for the users allowed to see it.

## Requirements

### Requirement: Open a sandbox
A user who may see a running sandbox SHALL be able to open it at its own address from the dashboard, with no second
sign-in to the deployer.

#### Scenario: Owner opens it
- **WHEN** the owner presses open
- **THEN** the sandbox opens in a new tab

### Requirement: Every request is checked
The system SHALL refuse every request to a sandbox's address, web sockets included, that does not carry a valid pass for
that sandbox. Nothing of the sandbox SHALL be reachable on the server in any other way.

#### Scenario: Link shared with someone who is not signed in
- **WHEN** someone opens a sandbox's address without a pass
- **THEN** they are sent to the dashboard, and the sandbox receives nothing

#### Scenario: Pass of another sandbox
- **WHEN** a request carries a pass issued for a different sandbox
- **THEN** it is refused

#### Scenario: Made private again
- **WHEN** the owner makes a visible sandbox private
- **THEN** other users' passes stop working within one minute

### Requirement: The dashboard session stays out of sandboxes
A sandbox SHALL never receive anything that signs its visitor in to the dashboard, since it runs unreviewed code.

#### Scenario: Sandbox inspects the request
- **WHEN** a user opens a sandbox
- **THEN** the request it receives holds no dashboard token

### Requirement: Sandboxes are isolated
A sandbox SHALL NOT reach another sandbox, the platform's services, or the host's Docker engine.

#### Scenario: Connect to a neighbour
- **WHEN** code in one sandbox connects to another sandbox or to a platform service
- **THEN** the connection fails
