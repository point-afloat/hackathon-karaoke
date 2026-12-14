# Spec Delta

## ADDED Requirements

### Requirement: The server is told how the tree's time line runs
The server SHALL read `TREE_START` (default `09:00`), `TREE_END` (default `14:00`), `TREE_SLOT_MINUTES` (default `60`), `TREE_TZ` (default `Europe/Berlin`) and `TREE_PLAYERS` (default `4`) from its environment and SHALL send them to the viewer with the clock, in the snapshot and in the stream. Times SHALL be `HH:MM`, the end SHALL be after the start, the slot length SHALL be a multiple of 5 and at least 5, and the players SHALL be from 1 to 8; with any other value the server SHALL NOT start and SHALL name the setting. The server SHALL work out the bin of a commit (the minute of the day in `TREE_TZ`, divided by 5, rounded down) from its own clock when the event arrives. Changing a setting and restarting SHALL NOT change any recorded commit.

#### Scenario: The defaults
- **WHEN** the server starts with none of the tree settings
- **THEN** the snapshot's clock part carries 09:00, 14:00, 60 minutes, `Europe/Berlin` and 4 players

#### Scenario: A later end
- **WHEN** the server is restarted with `TREE_END=15:30` and `TREE_SLOT_MINUTES=30`
- **THEN** the snapshot carries the new values, and the commits of the day so far are unchanged

#### Scenario: A bad setting
- **WHEN** the server starts with `TREE_END` before `TREE_START`, or `TREE_SLOT_MINUTES=7`
- **THEN** it does not start and the message names that setting

#### Scenario: The bin of a commit
- **WHEN** a commit arrives at 09:04 and another at 09:05 in `TREE_TZ`
- **THEN** their bins are 108 and 109

### Requirement: Signed-in players get a one-use code to join
With sign-in on, `POST /api/join-code` SHALL, for a signed-in session, make a code of 8 characters valid for 15 minutes and for one use, and return it with the ready-made join command; a player has one live code, a new one replacing the old. `POST /api/join` with a code SHALL return the team token and the player's name once and delete the code. A wrong, used or expired code SHALL get one and the same answer. The route SHALL be rate limited per address (429 when empty). Without a session `join-code` SHALL be refused, and with sign-in off both routes SHALL answer 404. Codes SHALL be kept in memory only, and the token SHALL NOT appear in a URL or a log line.

#### Scenario: A code works once
- **WHEN** a signed-in player's code is used twice
- **THEN** the first call returns the token and the player's name, and the second gets the same answer as a wrong code

#### Scenario: A code expires
- **WHEN** 15 minutes have passed
- **THEN** the code is refused like a wrong one

#### Scenario: A new code replaces the old
- **WHEN** a player asks for a second code
- **THEN** the first no longer works

#### Scenario: No session
- **WHEN** `join-code` is called without a signed-in session, or with sign-in off
- **THEN** it is refused (401) or answers 404

#### Scenario: Guessing
- **WHEN** one address sends many wrong codes
- **THEN** it is answered 429 and none of them gives a hint

### Requirement: The hook script is served
`GET /hook/market-hook.mjs` SHALL serve the hook script as a public file with no secret in it, with sign-in on, and answer 404 with sign-in off.

#### Scenario: The script
- **WHEN** the file is requested
- **THEN** the answer is the script's text and it contains no token

### Requirement: The rules text is served
With sign-in on, `GET /hook/rules.md` SHALL serve the market's rules as a public text file that is the same for everyone and holds no secret, and answer 404 with sign-in off. The thresholds it names for the tree's bulb stages SHALL be the ones the viewer uses.

#### Scenario: The rules
- **WHEN** the file is requested
- **THEN** the answer is text with no token or address in it

#### Scenario: The stages agree
- **WHEN** the file names the commit counts for each bulb stage
- **THEN** they are 1, 3, 6 and 10, as in the viewer
