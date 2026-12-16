# Spec Delta

## ADDED Requirements

### Requirement: The server lists the players
`GET /api/players` SHALL answer with the known players: for each worker id the name and an avatar address (`https://github.com/<name>.png`) when the name is a valid GitHub login. The names SHALL come from hook events and preference requests, kept in memory only, never from the recording, and SHALL contain nothing secret. The answer SHALL be `no-store`.

#### Scenario: A player sends an event
- **WHEN** a hook event arrives for player "Annika"
- **THEN** `GET /api/players` lists the worker id of Annika with the name "Annika"

#### Scenario: Not a GitHub login
- **WHEN** the player name contains characters a GitHub login cannot have
- **THEN** the entry has a name and no avatar address

### Requirement: The HUD pictures are served
`GET /assets/ui/<name>.png` and `GET /assets/ui/ui.json` SHALL serve the files of the viewer's `assets/ui` folder, with the content type of a PNG or of JSON, and nothing else: a name with other characters, a sub folder, another extension, a name that is only in the scene folder, or a path out of the folder SHALL be answered with 404. The scene's own route SHALL serve only the scene folder.

#### Scenario: A picture
- **WHEN** a client asks for `/assets/ui/clock_plate.png`
- **THEN** it gets the picture as `image/png`

#### Scenario: The wrong folder or a traversal
- **WHEN** a client asks for `/assets/ui/background.png` or `/assets/ui/../secret.png`
- **THEN** the answer is 404
