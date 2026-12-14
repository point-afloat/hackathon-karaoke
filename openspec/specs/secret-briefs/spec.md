# secret-briefs Specification

## Purpose
Gives every player one secret, absurd brief that only they can read, and a public riddle about it.

## Requirements

### Requirement: A brief is an open problem with constraints
A brief SHALL be drawn from the generator data file: one service, one item, one verb, one tech constraint and two different absurd constraints. It SHALL then be written as a title (at most six words), a problem of two or three sentences that describes a need and never a solution, one question that starts with "How might we", and three constraints. The three constraints SHALL be the drawn ones, restated.

#### Scenario: Shape
- **WHEN** a brief is drawn
- **THEN** it has a service, an item, a verb, a tech constraint, two different absurd constraints, a title, a problem, a question and three constraints

#### Scenario: The two absurd constraints differ
- **WHEN** the random source picks the same absurd constraint twice in a row
- **THEN** the second is drawn again until it differs

### Requirement: Drawing is unpredictable and happens once per player
A brief SHALL be drawn with a source of randomness that is not the sim's seeded generator. A player SHALL have at most one brief: drawing again SHALL return the brief that was drawn first, and two simultaneous draws SHALL end with one stored brief that both receive.

#### Scenario: Idempotent
- **WHEN** a signed-in player draws twice
- **THEN** both answers hold the same brief, and one is stored

### Requirement: Briefs are stored in SQLite and survive restarts
Briefs SHALL be stored in a SQLite file named by `BRIEFS_DB` (default `out/briefs.db`), keyed by the GitHub user id, with the login, the brief, the riddle and the time of drawing.

#### Scenario: Restart
- **WHEN** the server is restarted on the same file
- **THEN** a drawn brief is still there and drawing again returns it

### Requirement: Only the owner can read a brief
`GET /api/brief` SHALL answer with the signed-in player's own brief, 404 when none is drawn, and 401 without a session. `POST /api/brief` SHALL draw it (201 when new, 200 when it existed), SHALL need a session, and SHALL refuse a foreign `Origin` with 403. Brief answers SHALL NOT be cached. No other route, the stream, the snapshot, the day file and the console SHALL contain any part of a brief.

#### Scenario: Another player
- **WHEN** player B asks `GET /api/brief`
- **THEN** B gets only B's brief or 404, never A's

#### Scenario: No leak
- **WHEN** a brief is drawn
- **THEN** none of its texts appear in the stream, the snapshot, `/api/riddles` or the console

### Requirement: Riddles are public and reveal nothing
The riddle of a brief SHALL be written together with the rest of the brief (by Mistral when configured, otherwise from a generic template line), SHALL have at most 20 words, and SHALL NOT contain the service, the item or the verb of the brief. `GET /api/riddles` SHALL list the login and riddle of every drawn brief, and nothing else about it.

#### Scenario: Riddle list
- **WHEN** two players have drawn
- **THEN** `/api/riddles` lists two entries, each with a login and a riddle only

#### Scenario: Maker fails
- **WHEN** Mistral fails, is slow, or gives text that fails a check
- **THEN** the template text is stored, with a generic riddle

### Requirement: Briefs are available only with sign-in
The brief routes SHALL answer 404 when sign-in is not configured.

#### Scenario: No sign-in
- **WHEN** the server runs without sign-in settings
- **THEN** `/api/brief` and `/api/riddles` answer 404

### Requirement: The owner sees the problem and the hosting rules
`GET /api/brief` and `POST /api/brief` SHALL return, for a brief of the new shape, its title, problem, question, three constraints and the hosting rules from the data file, together with the riddle and the time of drawing. The hosting rules SHALL NOT be stored with the brief.

#### Scenario: Owner reads it
- **WHEN** a player reads their brief
- **THEN** the answer has the title, problem, question, three constraints, hosting rules and riddle

### Requirement: Briefs of the old shape keep working
A brief stored before this change (with a product, an audience, a twist and articles, and no `kind`) SHALL be read and returned as it is stored, SHALL still be listed in `/api/riddles` by its riddle, and SHALL never make a request fail. New draws SHALL use the new shape only.

#### Scenario: An old row
- **WHEN** the database holds an old-shape brief and its owner reads it
- **THEN** the answer has the old fields and the riddle
