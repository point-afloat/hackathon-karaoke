# Spec Delta

## ADDED Requirements

### Requirement: The server can host the secret briefs
When sign-in is on, the server SHALL offer `/api/brief` and `/api/riddles` and open the SQLite file named by `BRIEFS_DB`. Opening SHALL create missing directories and the table. These routes SHALL NOT change what the hook endpoint, the stream or the snapshot require or contain.

#### Scenario: Unchanged routes
- **WHEN** briefs are drawn
- **THEN** the stream and snapshot carry no brief data
