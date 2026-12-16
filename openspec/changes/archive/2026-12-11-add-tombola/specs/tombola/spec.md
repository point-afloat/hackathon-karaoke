# Spec Delta

## Purpose

A public tombola that the organizer draws by button, with cards for the players, prize tiers, and secret amendments for winners.

## ADDED Requirements

### Requirement: Numbers are drawn by an organizer, one at a time
Only a signed-in user whose login is in `ORGANIZER_GITHUB_USERS` SHALL be able to draw. `POST /api/tombola/draw` SHALL draw one number from 1 to 90 that has not been drawn, with a source of randomness that is not the sim's seeded generator, SHALL store it with its position in the order of draws, and SHALL refuse a foreign `Origin` with 403, a non-organizer with 403, no session with 401, and a finished game with 409. Concurrent draws SHALL be handled one after the other, never giving the same number twice.

#### Scenario: A draw
- **WHEN** the organizer draws
- **THEN** a new number is stored as draw number n+1 and the answer holds it

#### Scenario: Not an organizer
- **WHEN** another signed-in player draws
- **THEN** the answer is 403 and nothing is drawn

#### Scenario: All drawn
- **WHEN** 90 numbers are drawn
- **THEN** the next draw answers 409

### Requirement: Each player has one card
A signed-in player SHALL get one card of 15 distinct numbers from 1 to 90 in 3 rows of 5, made once with secure randomness on first request and kept (it survives restarts). A player's card SHALL be visible to that player only.

#### Scenario: Stable card
- **WHEN** a player asks twice
- **THEN** both answers show the same card

### Requirement: Prize tiers are won once each
A tier is reached when a card has 2 (ambo), 3 (terno), 4 (quaterna) or 5 (cinquina) drawn numbers in one row, or all 15 (tombola). Each tier SHALL be awarded once, to the card that reached it at the earliest draw, with the lower GitHub id winning a tie. Awards SHALL be worked out after every draw and when a card is made, from all draws so far.

#### Scenario: First to ambo
- **WHEN** two cards reach ambo at draws 7 and 9
- **THEN** the card of draw 7 wins ambo, and the other does not

#### Scenario: Late card
- **WHEN** a player's card is made after many draws and already holds a tier no one won
- **THEN** that player wins the tier when the card is made

### Requirement: The ambo winner gets a secret amendment
The ambo winner SHALL get one amendment, written for their brief by Claude on Bedrock when configured (otherwise from a handwritten list), checked to be 10 to 300 characters, stored with the prize, and returned only to that player. A Bedrock failure SHALL fall back to the list. Players without a brief SHALL get an amendment from the list.

#### Scenario: Private text
- **WHEN** alice wins ambo
- **THEN** only alice's own view holds the amendment; the public view says only that a prize went to alice

### Requirement: The public sees numbers and prizes, never amendments
`GET /api/tombola/public` SHALL answer without a session with the drawn numbers in order and the prizes (tier, login, draw number), and nothing else. Tombola answers SHALL NOT be cached. No amendment text and no card SHALL appear in the stream, the snapshot, the day file, the public view or the console.

#### Scenario: Public view
- **WHEN** anyone asks the public view
- **THEN** they see numbers and prizes, no cards and no amendments

### Requirement: The tombola is available only with sign-in
The tombola routes SHALL answer 404 when sign-in is not configured.

#### Scenario: Off
- **WHEN** sign-in is off
- **THEN** all tombola routes answer 404
