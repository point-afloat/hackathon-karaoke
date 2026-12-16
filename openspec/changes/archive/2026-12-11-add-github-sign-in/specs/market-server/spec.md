# Spec Delta

## ADDED Requirements

### Requirement: The server can host sign-in
The server SHALL offer the routes `/auth/login`, `/auth/callback`, `/auth/logout` and `/api/me` when sign-in is configured, and SHALL answer them with 404 otherwise. Sign-in SHALL NOT change what the hook endpoint, the stream, the snapshot or the test mode require.

#### Scenario: Other routes unchanged
- **WHEN** sign-in is configured
- **THEN** the hook endpoint still needs only its bearer token and the stream is still open
