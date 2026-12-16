# market-opening Specification

## Purpose

How the market opens: it starts closed except the fortune teller's tent, waits until every allowed player has said they are ready, then opens its first stall and opens more as the team gets things done.

## Requirements

### Requirement: A signed-in day starts closed
When the server runs with sign-in on and starts a new day, the first state SHALL have no stall, no elf (every elf belongs to a player who joins), and a `market` record `{ open: false, opened: 0, tasksDone: 0 }`. The fortune teller's tent is part of the scene and SHALL be open from the start. A state without a `market` record (a day recorded before this change, or a start without sign-in) SHALL mean an open market. While the market is closed the sim SHALL report no service, so the visitors do not grow. With sign-in off the server, `main.ts` and the tests SHALL start as before.

#### Scenario: Closed start
- **WHEN** the server starts a new day with sign-in on
- **THEN** the first state has no stall and `market.open` is false

#### Scenario: A start without sign-in
- **WHEN** the server starts without sign-in
- **THEN** the first state is the usual one with its stall, and no waiting is shown

#### Scenario: An old day
- **WHEN** a day recorded before this change is played back
- **THEN** it is shown as an open market

### Requirement: A shared players setting
The server SHALL read `MARKET_PLAYERS`, a whole number from 1 to 8 (default 4), as the number of players the day waits for and the number of players the tree shows. When it is not set, `TREE_PLAYERS` SHALL be used with the same limits. A value that is set but wrong SHALL stop the start with a message naming the setting. The start line SHALL show the number and which setting gave it.

#### Scenario: The old name still works
- **WHEN** only `TREE_PLAYERS=6` is set
- **THEN** the server waits for 6 players and the tree shows 6

#### Scenario: A wrong value
- **WHEN** `MARKET_PLAYERS=0`
- **THEN** the server does not start and the message names `MARKET_PLAYERS`

### Requirement: The first sign-in shows an intro that ends in a ready button
While the market is not open, a signed-in player who has not said they are ready SHALL see a short intro of a few pages with a Next button, the last page ending in an "I'm ready" button. Pressing it SHALL send one request to the server. After it, the page SHALL show how many players are ready out of how many are needed and SHALL ask the server every 3 seconds until the market is open. Once the market is open, no intro and no waiting text SHALL be shown. For a new player the order SHALL be the intro, then the elf creator, then the join guide.

#### Scenario: A new player
- **WHEN** a signed-in player opens the page while the market is closed
- **THEN** the intro opens, and its last page has the ready button

#### Scenario: Waiting
- **WHEN** the player has pressed the button and two more players are needed
- **THEN** the page says 2 players are missing and keeps asking

#### Scenario: Already open
- **WHEN** a player opens the page after the market has opened
- **THEN** no intro and no waiting text are shown

#### Scenario: Sign-in off
- **WHEN** the server runs without sign-in
- **THEN** no intro is shown

### Requirement: The server counts the ready players and opens the market
`POST /api/ready` SHALL need a session and a request from the server's own page, SHALL mark the signed-in player as ready (a second press changes nothing) and SHALL answer `{ needed, ready, you, open }`. `GET /api/ready` SHALL answer the same without marking. When the number of ready players reaches `needed` while the market is closed, the server SHALL send one `open_market` input and never another. Both routes SHALL answer 404 when sign-in is off and 401 without a session. The set of ready players SHALL be kept in memory only.

#### Scenario: The last player clicks
- **WHEN** the fourth of four players presses the button
- **THEN** the server sends `open_market` once and the answer says `open: true` on the next tick

#### Scenario: Pressing twice
- **WHEN** a player presses the button twice
- **THEN** they count once

#### Scenario: Not signed in
- **WHEN** a request has no session
- **THEN** the answer is 401 and nothing is counted

#### Scenario: After a restart
- **WHEN** the server restarts before the market opened
- **THEN** the players are asked again, and when it restarts after the opening the market stays open

### Requirement: The market opens its first stall
A tick that gets `open_market` while the market is closed SHALL set `market.open` to true, tell it in a `market_open` event, and open the first stall in the same tick (see the next requirement). An `open_market` for a market that is already open SHALL change nothing and make no event. The ticker SHALL say that the market opens.

#### Scenario: Opening
- **WHEN** a tick gets `open_market` for a closed market
- **THEN** the next state has `market.open` true and one stall, and the events contain `market_open` and a `stall_add` with the reason `market_open`

#### Scenario: Opening twice
- **WHEN** a tick gets `open_market` for an open market
- **THEN** nothing changes and no event is made

### Requirement: Stalls open as the team gets things done
While the market is open, a tick SHALL open stalls until `market.opened` equals `1 + the number of thresholds that the activity has reached`, at most up to the number of stall slots (six). The activity SHALL be the commits on the tree plus `market.tasksDone`, which each tick raises by the number of tasks that finished in it. The default thresholds SHALL be 5, 15, 30, 50 and 80 and SHALL be settable with `MARKET_STALL_THRESHOLDS` (a list of whole numbers, rising, at most five); a wrong list SHALL stop the start with a message naming the setting. Each opened stall SHALL be a recorded `stall_add` event with the reason `activity`, and the ticker SHALL say that a stall opens. A stall SHALL never close again by this rule. A tick SHALL open every stall whose threshold it reached, so a slow tick never skips one.

#### Scenario: The fifth thing
- **WHEN** the market is open with one stall and the activity reaches 5
- **THEN** the tick opens a second stall and the events contain a `stall_add` with the reason `activity`

#### Scenario: A stall added by hand
- **WHEN** the test controls add a stall
- **THEN** `market.opened` is unchanged and the rule still counts only its own stalls

#### Scenario: All six
- **WHEN** the activity passes every threshold
- **THEN** six stalls are open and no more are opened

#### Scenario: A quiet day
- **WHEN** the team does nothing
- **THEN** the market keeps its one stall

### Requirement: The test controls can open the market
In local test mode the test controls SHALL have an "Open the market" button that sends `open_market`, so a closed market can be opened without players.

#### Scenario: Opening by hand
- **WHEN** the button is pressed on a closed market
- **THEN** the market opens as if all players were ready
