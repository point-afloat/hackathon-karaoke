# hook-events Specification

## Purpose
Lets Claude Code sessions on teammates' machines reach the running market with small, authenticated events, and turns them into the inputs the sim understands.

## Requirements

### Requirement: Events are accepted only with the token
`POST /api/event` SHALL require the header `Authorization: Bearer <token>` matching the server's token and SHALL answer 401 without applying anything otherwise. If no token is configured the server SHALL generate a random one at start and print it. The token SHALL be compared in constant time.

#### Scenario: Wrong token
- **WHEN** an event is posted with a wrong or missing token
- **THEN** the answer is 401 and no input reaches the sim

### Requirement: Events are validated
The body SHALL be JSON of at most 8 KB with the fields `event` (one of the known hook event names), `player` (a short string) and `session` (a string). Anything else SHALL be answered with 400 and SHALL have no effect. No other field SHALL be read or stored.

#### Scenario: Bad body
- **WHEN** the body is not JSON, is too large, lacks `player`, or names an unknown event
- **THEN** the answer is 400 and no input reaches the sim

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

### Requirement: The hook endpoint is rate limited
`POST /api/event` SHALL limit calls with a global token bucket and a per-player token bucket (the lowercased `player`), after the token check. A call that finds a bucket empty SHALL be answered `429` with a `Retry-After` header in whole seconds (at least 1), and SHALL have no effect: nothing reaches the sim. The global bucket SHALL be taken before the body is read; the per-player bucket after the body is validated. Calls with a wrong token SHALL be answered 401 without using any bucket. The per-player buckets SHALL be held in a bounded map; when it is full, a call for a new player SHALL be answered 429.

#### Scenario: A burst from one player
- **WHEN** one player sends more calls than the per-player burst within a moment
- **THEN** the extra calls are answered 429 with `Retry-After`, no input reaches the sim for them, and other players' calls are still accepted

#### Scenario: Allowance comes back
- **WHEN** a player has been limited and the time passes
- **THEN** their next call is accepted

#### Scenario: A flood across the endpoint
- **WHEN** the calls of all players together exceed the global burst
- **THEN** the extra calls are answered 429 without their bodies being read

#### Scenario: Wrong token
- **WHEN** a call has a wrong token while buckets are empty
- **THEN** the answer is 401 and no bucket is used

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
