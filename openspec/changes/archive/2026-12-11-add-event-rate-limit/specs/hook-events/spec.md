# Spec Delta

## ADDED Requirements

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
