# Spec Delta

## ADDED Requirements

### Requirement: The server can host the tombola
When sign-in is on, the server SHALL offer `/api/tombola`, `/api/tombola/public` and `/api/tombola/draw` and open the SQLite file named by `TOMBOLA_DB` (default `out/tombola.db`). The organizers are named by `ORGANIZER_GITHUB_USERS`; without any, nobody can draw and the start message says so. These routes SHALL NOT change what the hook endpoint, the stream or the snapshot require or contain.

#### Scenario: No organizer
- **WHEN** `ORGANIZER_GITHUB_USERS` is empty
- **THEN** every draw answers 403 and the start message names the setting
