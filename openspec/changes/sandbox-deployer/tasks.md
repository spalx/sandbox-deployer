## 1. Repository

- [ ] 1.1 Add the folder layout, run scripts, env examples and CI, and verify `scripts/run-all.sh` refuses to start with a missing setting and names it
- [ ] 1.2 Vendor `service-discovery`, `kafka`, `iam`, `email-delivery` and `audit-log` as subtrees, and verify each becomes healthy with the example settings
- [ ] 1.3 Add a CI check that fails on a product or company name, and verify it fails on a planted one

## 2. Deployer: data and capacity

- [ ] 2.1 Add the service skeleton with health, signed transport and discovery, and verify it registers and refuses an unsigned call
- [ ] 2.2 Add the sandbox and deployment entities with their migration, and verify it applies to an empty database
- [ ] 2.3 Calculate spots from the settings and the server, and verify unit tests cover each limiting resource and the maximum
- [ ] 2.4 Create a sandbox under the lock, and verify an integration test with two simultaneous requests for one spot creates one

## 3. Deployer: running sandboxes

- [ ] 3.1 List branches and resolve a commit with git, and verify tests cover an unknown branch and a name with shell characters
- [ ] 3.2 Build the sandbox image and create, limit and remove a sandbox's container, volume and network, and verify nothing is left after a removal
- [ ] 3.3 Run the recipe with the key present only during it, and verify the key is gone after success, failure and timeout
- [ ] 3.4 Store masked logs and notes, and verify a secret printed by a recipe is stored replaced
- [ ] 3.5 Add switch and destroy with their state rules, and verify each refused transition by test
- [ ] 3.6 Recover after a restart, and verify an interrupted deployment is failed and the proxy is reconnected
- [ ] 3.7 Announce state changes and log parts over Kafka, and verify a subscriber receives them in order

## 4. API gateway

- [ ] 4.1 Add sign-in by emailed code, refresh, sign-out and rate limits, and verify known and unknown addresses get the same answer
- [ ] 4.2 Seed the roles and first administrator and add user management, and verify a member is refused
- [ ] 4.3 Add the sandbox, branch and capacity endpoints, and verify tests for owner, other user, private and visible
- [ ] 4.4 Add tickets, passes and the proxy's check, and verify a used ticket, a foreign pass and a withdrawn visibility are refused
- [ ] 4.5 Send updates to the sockets of users who may see the sandbox, and verify another user gets nothing of a private one

## 5. Dashboard

- [x] 5.1 Add sign-in and the signed-in layout, and verify the sign-in workflow in Cypress
- [x] 5.2 Add the spots summary and sandbox list with live updates, and verify full, empty, loading and error states
- [x] 5.3 Add the deploy dialog with branch and visibility, and verify the button is disabled when no spot is free
- [x] 5.4 Add open, switch, visibility, log, notes and destroy, and verify others' sandboxes offer only open
- [x] 5.5 Add user management for administrators, and verify members do not see it

## 6. Reverse proxy

- [x] 6.1 Route the dashboard, the API and the sandbox addresses with the pass check, and verify web sockets work and a request without a pass never reaches a sandbox

## 7. Whole system

- [ ] 7.1 Run the stack locally with a small demo repository and walk through deploy, open, switch, share and destroy in a browser
- [ ] 7.2 On the server, verify a sandbox cannot reach a neighbour, the platform, the host or the metadata address
- [ ] 7.3 On the server, deploy the real repository with its recipe, measure its CPU, memory and disk, and set the limits from it
