# secret-briefs Specification

## Purpose
Gives every player one secret, absurd brief that only they can read, and a public riddle about it.

## Requirements

### Requirement: Drawing is seeded and happens once per player
A brief SHALL be drawn from the day's seed (not the sim's generator), as described in the `brief-pools` capability. A player SHALL have at most one brief at a time: a second draw request SHALL return the brief that was drawn first (a re-roll is the only way to change it), and two simultaneous draws SHALL end with one stored brief that both receive.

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
The riddle of a brief SHALL be written by Mistral from the riddle prompt when configured, otherwise a generic riddle line; it SHALL have at most 20 words and SHALL NOT contain a word of four letters or more of the brief's title. `GET /api/riddles` SHALL list the login and riddle of every drawn brief, and nothing else about it.

#### Scenario: Riddle list
- **WHEN** two players have drawn
- **THEN** `/api/riddles` lists two entries, each with a login and a riddle only

#### Scenario: Maker fails
- **WHEN** Mistral fails, is slow, or gives a riddle that fails a check
- **THEN** a generic riddle is stored

### Requirement: Briefs are available only with sign-in
The brief routes SHALL answer 404 when sign-in is not configured.

#### Scenario: No sign-in
- **WHEN** the server runs without sign-in settings
- **THEN** `/api/brief` and `/api/riddles` answer 404

### Requirement: The owner sees the problem and the hosting rules
`GET /api/brief` and `POST /api/brief` SHALL return, for a brief of the new shape, its title, tagline and constraint, the hosting rules from the pool file, the re-rolls left, the riddle and the time of drawing. The hosting rules SHALL NOT be stored with the brief.

#### Scenario: Owner reads it
- **WHEN** a player reads their brief
- **THEN** the answer has the title, tagline, constraint, hosting rules, re-rolls left and riddle

### Requirement: Briefs of the old shape keep working
A brief stored before this change (with a product, an audience, a twist and articles, and no `kind`) SHALL be read and returned as it is stored, SHALL still be listed in `/api/riddles` by its riddle, and SHALL never make a request fail. New draws SHALL use the new shape only.

#### Scenario: An old row
- **WHEN** the database holds an old-shape brief and its owner reads it
- **THEN** the answer has the old fields and the riddle

### Requirement: A brief is a title, a tagline and a constraint
A brief SHALL be one brief of the pool (a title and a tagline) together with one constraint of the pool, as stored `{kind: "pool", id, title, tagline, constraint}`.

#### Scenario: Shape
- **WHEN** a brief is drawn
- **THEN** it has an id, a title, a tagline and a constraint

### Requirement: The owner's view carries the hints
The view of a brief that its owner receives SHALL also hold the hints bought for the brief held now, in the order bought. Hints SHALL NOT be in any answer to anyone else, and SHALL NOT be stored in a place that is public.

#### Scenario: Another player
- **WHEN** a player asks for the brief view of another player
- **THEN** they cannot get it, and no hint of the other player appears anywhere they can read

### Requirement: A brief can be drawn again only while La Befana is handing out the surprises
`POST /api/brief/reroll` SHALL be accepted from the moment a player has their brief, for as long as La Befana is on the plaza, so a player can swap it straight away when they first open it. Once she has been sent away (the market is open) it SHALL answer 409 and change nothing, and `GET /api/brief` and `POST /api/brief` SHALL report 0 re-rolls left, so the viewer offers no "Draw another". The surprise panel that opens when a player takes their brief from her SHALL show "Draw another (N left)" while N is more than 0. A day with no opening to wait for (SKIP_INTRO) has no handout, and there the re-roll stays open.

#### Scenario: Straight after taking the brief
- **WHEN** a player has just taken their brief from La Befana
- **THEN** the surprise panel offers "Draw another" and a request to draw again is accepted

#### Scenario: After she has left
- **WHEN** a player asks to draw again after the market has opened
- **THEN** the answer is 409, the brief is unchanged and the re-rolls left are 0
