# authentication Specification

## Purpose
Only people an administrator added can reach the dashboard, and each action is tied to the person who took it.

## Requirements

### Requirement: Sign in by emailed code
The system SHALL sign a user in with their email address and a one-time code sent to it. Every page except the
sign-in page SHALL require a signed-in user.

#### Scenario: Correct code
- **WHEN** a user enters their email address and then the code sent to it
- **THEN** they are signed in and see the dashboard

#### Scenario: Wrong code
- **WHEN** a user enters a wrong or expired code
- **THEN** they stay on the sign-in page and are told the code is wrong or expired

#### Scenario: Unknown address
- **WHEN** someone asks for a code for an address that has no user
- **THEN** the answer is the same as for a known address, and no email is sent

#### Scenario: Not signed in
- **WHEN** a request without a valid session reaches any endpoint other than sign-in
- **THEN** it is refused with status 401

### Requirement: Attempts are limited
The system SHALL limit sign-in attempts per network address and per account.

#### Scenario: Too many attempts
- **WHEN** one address exceeds the limit
- **THEN** further attempts are refused with status 429 until the window passes

### Requirement: Administrators manage users
Only administrators SHALL add or remove users. There SHALL be no public sign-up. The first administrator SHALL come
from the environment settings.

#### Scenario: Add a user
- **WHEN** an administrator adds a user with an email address
- **THEN** that person can sign in

#### Scenario: Member tries to add a user
- **WHEN** a user who is not an administrator tries to add or remove a user
- **THEN** the request is refused with status 403

#### Scenario: Remove a user who owns sandboxes
- **WHEN** an administrator removes a user
- **THEN** that user can no longer sign in, and their sandboxes are destroyed so their spots are freed
