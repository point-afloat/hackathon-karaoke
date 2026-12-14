# Spec Delta

## ADDED Requirements

### Requirement: Inputs can trigger cozy events
`SimInput` SHALL also have `boost_stall` (a stall id), `weather` and `treat_worker` (a worker id). Each SHALL become the matching event, in input order after the producers' events, with its details (reason, factor, kind, delta, duration) drawn from the tick's rng within the ranges of the random events.

#### Scenario: Trigger a boost
- **WHEN** a tick gets `boost_stall` for an existing stall
- **THEN** its events contain a `stall_boost` for that stall and the stall has a modifier in the next state
