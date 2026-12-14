# Spec Delta

## ADDED Requirements

### Requirement: Only signed-in players get an elf
When sign-in is configured, a valid hook event SHALL queue a `worker_join` only for a player whose GitHub login the server has seen with a valid session since it started. The event SHALL still be accepted with 202, and SHALL add the player to no list. Seeing a valid session for a login for the first time SHALL queue its `worker_join`. When sign-in is not configured every valid hook event SHALL join its player as before.

#### Scenario: Not signed in
- **WHEN** a hook event arrives for a player who has not signed in
- **THEN** the answer is 202 and no worker joins

#### Scenario: Signing in brings the elf
- **WHEN** that player signs in
- **THEN** their worker joins in the next tick

#### Scenario: Later events keep the elf
- **WHEN** the signed-in player sends more hook events
- **THEN** there is still one worker for them

#### Scenario: Sign-in off
- **WHEN** sign-in is not configured and a hook event arrives
- **THEN** the player joins as before
