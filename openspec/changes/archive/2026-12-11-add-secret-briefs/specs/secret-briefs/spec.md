# Spec Delta

## Purpose

Gives every player one secret, absurd brief that only they can read, and a public riddle about it.

## ADDED Requirements

### Requirement: A brief is made of handwritten parts
A brief SHALL consist of one product, one audience, one twist and two or three distinct mandatory articles, each chosen from a handwritten list. Every part SHALL carry its text and a hint line that is used only for riddles.

#### Scenario: Shape
- **WHEN** a brief is drawn
- **THEN** it has a product, an audience, a twist and two or three different articles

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
A riddle SHALL be built from the hint lines of the drawn product and twist with a fixed template, and SHALL NOT contain the text of any part. `GET /api/riddles` SHALL list the login and riddle of every drawn brief, and nothing else about it.

#### Scenario: Riddle list
- **WHEN** two players have drawn
- **THEN** `/api/riddles` lists two entries, each with a login and a riddle only

### Requirement: Briefs are available only with sign-in
The brief routes SHALL answer 404 when sign-in is not configured.

#### Scenario: No sign-in
- **WHEN** the server runs without sign-in settings
- **THEN** `/api/brief` and `/api/riddles` answer 404
