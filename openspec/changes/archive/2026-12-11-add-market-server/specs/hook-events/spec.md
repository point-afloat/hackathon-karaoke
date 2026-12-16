# Spec Delta

## Purpose
Lets Claude Code sessions on teammates' machines reach the running market with small, authenticated events, and turns them into the inputs the sim understands.

## ADDED Requirements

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
`SessionStart` SHALL become a `worker_join` input and `SessionEnd` a `worker_release` input, applied in the next tick. The worker id SHALL be derived from `player` and a hash of `session`, so the same session always maps to the same worker and the session id itself is never stored or sent on. The other known events SHALL be answered 202 and ignored.

#### Scenario: A session's lifetime
- **WHEN** `SessionStart` and later `SessionEnd` arrive for the same player and session
- **THEN** one worker joins in the next tick, and that same worker is released in the tick after the end event arrives

#### Scenario: Repeated start
- **WHEN** `SessionStart` arrives twice for one session
- **THEN** only one worker exists, because the join for an existing id is ignored

#### Scenario: Other events
- **WHEN** a `Stop` event arrives
- **THEN** the answer is 202 and the sim receives no input
