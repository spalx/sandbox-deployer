# capacity Specification

## Purpose
The server is never given more sandboxes than it can run, and users see how many spots are left.

## Requirements

### Requirement: Number of spots
The number of spots SHALL be the configured maximum, or fewer when the server's CPU, memory or disk cannot hold that
many sandboxes of the configured size beside the platform's reserve.

#### Scenario: The server is large enough
- **WHEN** the maximum is 3 and the server could hold 5
- **THEN** there are 3 spots

#### Scenario: The server is too small
- **WHEN** the maximum is 3 and memory allows 1
- **THEN** there is 1 spot, and the dashboard says memory is what limits it

### Requirement: Used spots
Every sandbox that still exists on the server SHALL use one spot, whatever its state. The dashboard SHALL show used,
free and total spots to every user, without naming private sandboxes of others.

#### Scenario: Private sandbox of another user
- **WHEN** another user's private sandbox is running
- **THEN** it counts as used, and nothing else about it is shown

### Requirement: No free spot
The system SHALL refuse a deployment when no spot is free, also when several are asked for at the same moment.

#### Scenario: Full
- **WHEN** every spot is used
- **THEN** the deploy button is disabled, and a direct request is refused with status 409

#### Scenario: Two requests for the last spot
- **WHEN** two users deploy at the same moment with one spot free
- **THEN** exactly one sandbox is created

### Requirement: One sandbox cannot starve the rest
Each sandbox SHALL be held to the configured CPU and memory.

#### Scenario: Sandbox uses too much memory
- **WHEN** a sandbox reaches its memory limit
- **THEN** only processes inside that sandbox are stopped
