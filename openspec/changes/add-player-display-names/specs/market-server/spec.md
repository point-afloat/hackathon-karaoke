# Spec Delta

## MODIFIED Requirements

### Requirement: The server lists the players
`GET /api/players` SHALL answer with the known players: for each worker id the name (the GitHub login when sign-in is on), the display name when the player's sign-in gave one, and the player's `elf` (see below). It SHALL NOT carry GitHub picture addresses. The names SHALL come from the sign-in and, with sign-in off, from hook events and preference requests, kept in memory only, never from the recording, and SHALL contain nothing secret. A hook event SHALL NOT set or change a display name, and with sign-in on SHALL NOT set a name either. The answer SHALL be `no-store`.

#### Scenario: A player sends an event
- **WHEN** a hook event arrives for player "Annika"
- **THEN** `GET /api/players` lists the worker id of Annika with the name "Annika"

#### Scenario: A display name
- **WHEN** a player whose GitHub name is "Annika Weber" and login "annikaw" has signed in
- **THEN** the list has the name "annikaw" and the display name "Annika Weber" for that worker id

#### Scenario: A changed GitHub name
- **WHEN** the same player signs in again after changing their GitHub name
- **THEN** the list carries the new display name

#### Scenario: An event cannot rename
- **WHEN** a hook event for a signed-in player carries another spelling or a display name
- **THEN** the list is unchanged
