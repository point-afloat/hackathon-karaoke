# Spec Delta

## ADDED Requirements

### Requirement: The market needs a session when sign-in is on
When sign-in is configured, `GET /api/state`, `GET /api/stream` and `GET /api/players` SHALL answer 401 with `no-store` and say nothing of the market to a request without a valid session. The page, its assets, the sign-in routes, `GET /health` and the hook endpoint SHALL stay as they are. When sign-in is not configured these routes SHALL stay open.

#### Scenario: No session
- **WHEN** sign-in is configured and `GET /api/state` has no valid session
- **THEN** the answer is 401 and carries no market data

#### Scenario: With a session
- **WHEN** the same request carries a valid session
- **THEN** the answer is 200 with the snapshot

#### Scenario: Sign-in off
- **WHEN** sign-in is not configured
- **THEN** the routes answer as before without a session

#### Scenario: The page loads
- **WHEN** a request without a session asks for the page or an asset
- **THEN** it is served
