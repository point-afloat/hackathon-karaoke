# Spec Delta

## MODIFIED Requirements

### Requirement: Session start and end become join and release
Every valid hook event, whatever its kind, SHALL become a `worker_join` input (with sign-in on only for a signed-in player, see "Only signed-in players get an elf") for the player's character, applied in the next tick; the worker id SHALL be derived from the player name only, so a player is one worker all day and the session id is never stored or sent on. `SessionEnd` SHALL be answered 202 and SHALL release nobody. The known events are `SessionStart`, `UserPromptSubmit`, `PostToolUse`, `Notification`, `Stop`, `StopFailure`, `SubagentStart`, `SubagentStop`, `SessionEnd` and `Commit`; `Commit`, `Stop` and `SubagentStop` SHALL also change the tree (see "Commits and finished agents decorate the tree"), and the others SHALL be answered 202 and have no other effect for now.

#### Scenario: A session's lifetime
- **WHEN** several sessions of one player start and end during the day
- **THEN** exactly one worker exists for that player, and it is never released by a session end

#### Scenario: Repeated start
- **WHEN** `SessionStart` arrives twice, or another event follows it
- **THEN** only one worker exists, because the join for an existing id is ignored

#### Scenario: Other events
- **WHEN** a `PostToolUse` event arrives from a player who has no character yet
- **THEN** the answer is 202 and that player's character joins, and nothing else changes

## ADDED Requirements

### Requirement: Commits and finished agents decorate the tree
A valid `Commit` event SHALL queue a `commit` input with the player's worker id and the bin of the server's own current time (5-minute parts of the market's day in the configured time zone, never taken from the request), and a valid `Stop` or `SubagentStop` event SHALL queue a `hang_ornament` input naming the player's worker id, each after the `worker_join` of the same call. With sign-in on this SHALL happen only for a player who has signed in; otherwise the event is still answered 202 and changes nothing. The calls pass the same token check, validation and rate limits as every event, and no other field of the body is read.

#### Scenario: A commit
- **WHEN** a signed-in player's `Commit` event is accepted
- **THEN** the sim receives a `commit` input with that player's worker id and the bin of the server's time, and the player's count for that bin is one higher in the next tick

#### Scenario: A finished agent
- **WHEN** a signed-in player's `Stop` or `SubagentStop` event is accepted
- **THEN** the sim receives a `hang_ornament` input with that player's worker id

#### Scenario: Not signed in
- **WHEN** sign-in is on and `Commit` arrives for a player who has not signed in
- **THEN** the answer is 202 and no input reaches the sim

#### Scenario: Rate limited
- **WHEN** a player's calls exceed their allowance
- **THEN** the extra calls are answered 429 and add no light or ornament
