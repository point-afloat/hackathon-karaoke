# Spec Delta

## ADDED Requirements

### Requirement: The test mode can trigger cozy events
With test mode on, `POST /api/debug` SHALL also accept `boost_stall` (a stall id), `weather` and `treat_worker` (a worker id), queue the matching input and answer 202. A missing or malformed id SHALL be answered with 400.

#### Scenario: Weather on demand
- **WHEN** `{"action":"weather"}` is posted in test mode
- **THEN** the answer is 202 and the next tick has a `weather` event
