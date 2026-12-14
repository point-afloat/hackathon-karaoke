# Spec Delta

## ADDED Requirements

### Requirement: Signed-in players set their preferences
`POST /api/preferences` SHALL accept a JSON body with `order` and `refused` lists of task kinds from a signed-in player and SHALL queue a `worker_join` and a `set_preferences` input for that player's own character only, answering 202; an unknown kind, a repeat or a kind that is both ordered and refused SHALL be answered with 400, and a request without a session with 401. `GET /api/preferences` SHALL answer a signed-in player with the current preferences, coins and stamina of their character. The per-player rate limit SHALL apply.

#### Scenario: Own preferences only
- **WHEN** player "ada" posts preferences
- **THEN** inputs for the character of "ada" are queued, whatever name the body carries

#### Scenario: Not signed in
- **WHEN** a request has no session
- **THEN** the answer is 401 and nothing is queued

#### Scenario: Bad kind
- **WHEN** the body names a kind that does not exist
- **THEN** the answer is 400 and nothing is queued
