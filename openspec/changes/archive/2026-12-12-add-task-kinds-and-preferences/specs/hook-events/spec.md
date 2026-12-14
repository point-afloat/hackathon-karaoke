# Spec Delta

## MODIFIED Requirements

### Requirement: Session start and end become join and release
Every valid hook event, whatever its kind, SHALL become a `worker_join` input for the player's character, applied in the next tick; the worker id SHALL be derived from the player name only, so a player is one worker all day and the session id is never stored or sent on. `SessionEnd` SHALL be answered 202 and SHALL release nobody. The other known events SHALL be answered 202 and have no other effect for now.

#### Scenario: A session's lifetime
- **WHEN** several sessions of one player start and end during the day
- **THEN** exactly one worker exists for that player, and it is never released by a session end

#### Scenario: Repeated start
- **WHEN** `SessionStart` arrives twice, or another event follows it
- **THEN** only one worker exists, because the join for an existing id is ignored

#### Scenario: Other events
- **WHEN** a `Stop` event arrives from a player who has no character yet
- **THEN** the answer is 202 and that player's character joins
