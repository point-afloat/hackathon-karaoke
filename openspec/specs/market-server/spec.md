# market-server Specification

## Purpose
Runs the market as one service that ticks in real time, records the day, and lets browsers watch it live, including those that connect late.

## Requirements

### Requirement: The server runs the market
Starting the server SHALL start a live run of the sim with a seed and tick interval taken from the environment (with defaults), SHALL append the day to a lines recording file as it happens, and SHALL listen on a configurable port and host, by default on localhost only. Stopping the server SHALL stop the run and end the recorders.

#### Scenario: Start and stop
- **WHEN** the server is started and later stopped with Ctrl+C
- **THEN** the market ticked while it ran, the lines file holds its header and one line per tick, and the process exits without error

### Requirement: A snapshot gives the current state
`GET /api/state` SHALL return the current tick and the state after the latest finished tick as JSON.

#### Scenario: Snapshot after five ticks
- **WHEN** five ticks have finished and a client requests the snapshot
- **THEN** the response carries tick 5 and the state after tick 5

### Requirement: The stream sends the snapshot, then every frame
`GET /api/stream` SHALL answer as a Server-Sent Events stream. It SHALL first send a `snapshot` event with the current tick and state, then one `frame` event for every tick that finishes afterwards, holding the same frame fields the recorders receive. Frames SHALL arrive in tick order with none skipped while the client stays connected. A client that disconnects SHALL be dropped without affecting the run or other clients.

#### Scenario: Late viewer
- **WHEN** a client connects during tick 12
- **THEN** its first event is a snapshot for tick 12 and its next event is the frame of tick 13

#### Scenario: Two viewers, one leaves
- **WHEN** two clients are connected and one disconnects
- **THEN** the other still receives every following frame and the run continues

### Requirement: The viewer is served
The server SHALL serve the viewer page at `/` and its compiled scripts under `/dist/`, and nothing else from disk. Unknown paths SHALL answer 404.

#### Scenario: Unknown path
- **WHEN** a client requests `/etc/passwd` or `/dist/../package.json`
- **THEN** the answer is 404

### Requirement: A health check
`GET /health` SHALL answer 200 with the current tick, so a supervisor can tell the market is alive.

#### Scenario: Health
- **WHEN** the market has run 3 ticks
- **THEN** `/health` answers 200 and reports tick 3

### Requirement: The snapshot carries the clock
`GET /api/state` and the `snapshot` event of the stream SHALL also carry a clock: the time the day starts (`startAt`, an ISO time taken from the environment, by default the time the server started) and the length of a tick in milliseconds (`tickMs`). A viewer can then compute the market time of any tick as `startAt` plus the tick number times `tickMs`.

#### Scenario: Clock in the snapshot
- **WHEN** the server is started with a day start of 10:00 and a tick of 1000 ms
- **THEN** the snapshot carries that start time and 1000 as the tick length

### Requirement: A restart can continue the day
When started with resume enabled and a day file exists with a valid header, the server SHALL continue that day: the run starts from the state after the last finished tick in the file, uses the seed stored in the file, appends to the same file, and keeps counting ticks from there. If the file does not exist, the server SHALL start a new day.

#### Scenario: Resume after a kill
- **WHEN** the server is killed after tick 40 and started again with resume enabled
- **THEN** the market continues at tick 41, the file has one header and consecutive frames, and a viewer's snapshot shows the state after tick 40

### Requirement: A new day never overwrites an old one
When started without resume and a day file already exists, the server SHALL rename that file to a backup file next to it before starting, and SHALL tell the user where it went.

#### Scenario: Start without resume
- **WHEN** the server is started without resume and a day file with 100 frames exists
- **THEN** that file is kept under a backup name and a new file with a new header is started

### Requirement: A local test mode accepts debug actions
With test mode on, `POST /api/debug` SHALL accept a JSON body with an `action` of `add_worker`, `remove_worker` (a worker id), `visitors` (a whole number, absolute value at most 100) or `create_task` (a stall id), and SHALL queue the matching input for the next tick, answering with 202. It SHALL answer 400 for an unknown action or a bad body, and 413 for a body over the size limit. With test mode off, the endpoint SHALL answer 404.

#### Scenario: Add an elf
- **WHEN** `{"action":"add_worker"}` is posted in test mode
- **THEN** the answer is 202 with the new worker's id, and the next tick has a worker_join event for it

#### Scenario: Off by default
- **WHEN** the same request is posted without test mode
- **THEN** the answer is 404 and nothing is queued

### Requirement: Test mode is local and safe from other pages
The server SHALL refuse to start with test mode on unless it listens on a loopback address. The endpoint SHALL accept only a JSON content type (415 otherwise) and SHALL answer 403 to a request whose `Host` is not a loopback name or whose `Origin` is present and is not the server's own address. The snapshot SHALL say whether test mode is on.

#### Scenario: Not on a public address
- **WHEN** the server is started with test mode on and a non-loopback host
- **THEN** it refuses to start and says why

#### Scenario: Request from another page
- **WHEN** a request carries an `Origin` of another site
- **THEN** the answer is 403 and nothing is queued

#### Scenario: Rebinding
- **WHEN** a request carries a `Host` of a name that is not loopback
- **THEN** the answer is 403 and nothing is queued

### Requirement: The test mode can add a stall
With test mode on, `POST /api/debug` SHALL also accept the action `add_stall` with an optional whole-number `stock` between 0 and the stall maximum, and SHALL queue the matching input, answering 202. A stock that is not a whole number in that range SHALL be answered with 400.

#### Scenario: Add a low stall
- **WHEN** `{"action":"add_stall","stock":10}` is posted in test mode
- **THEN** the answer is 202 and the next tick has a `stall_add` event and one more stall

### Requirement: The test mode can trigger cozy events
With test mode on, `POST /api/debug` SHALL also accept `boost_stall` (a stall id), `weather` and `treat_worker` (a worker id), queue the matching input and answer 202. A missing or malformed id SHALL be answered with 400.

#### Scenario: Weather on demand
- **WHEN** `{"action":"weather"}` is posted in test mode
- **THEN** the answer is 202 and the next tick has a `weather` event

### Requirement: The server can host sign-in
The server SHALL offer the routes `/auth/login`, `/auth/callback`, `/auth/logout` and `/api/me` when sign-in is configured, and SHALL answer them with 404 otherwise. Sign-in SHALL NOT change what the hook endpoint, the stream, the snapshot or the test mode require.

#### Scenario: Other routes unchanged
- **WHEN** sign-in is configured
- **THEN** the hook endpoint still needs only its bearer token and the stream is still open

### Requirement: The server can host the secret briefs
When sign-in is on, the server SHALL offer `/api/brief` and `/api/riddles` and open the SQLite file named by `BRIEFS_DB`. Opening SHALL create missing directories and the table. These routes SHALL NOT change what the hook endpoint, the stream or the snapshot require or contain.

#### Scenario: Unchanged routes
- **WHEN** briefs are drawn
- **THEN** the stream and snapshot carry no brief data

### Requirement: The server can host the tombola
When sign-in is on, the server SHALL offer `/api/tombola`, `/api/tombola/public` and `/api/tombola/draw` and open the SQLite file named by `TOMBOLA_DB` (default `out/tombola.db`). The organizers are named by `ORGANIZER_GITHUB_USERS`; without any, nobody can draw and the start message says so. These routes SHALL NOT change what the hook endpoint, the stream or the snapshot require or contain.

#### Scenario: No organizer
- **WHEN** `ORGANIZER_GITHUB_USERS` is empty
- **THEN** every draw answers 403 and the start message names the setting

### Requirement: Scene images are served
The server SHALL serve `GET /assets/scene/<name>.png`, where `<name>` consists of letters, digits, `_` and `-`, from the viewer's `assets/scene` folder with content type `image/png`. Any other path under `/assets` SHALL answer 404.

#### Scenario: The background
- **WHEN** `/assets/scene/background.png` is requested
- **THEN** the image is returned with `image/png`

#### Scenario: Other paths
- **WHEN** a path with `..`, another extension or another folder is requested
- **THEN** the answer is 404 and nothing outside the folder is read

### Requirement: Scene data files are served
The server SHALL also serve `GET /assets/scene/<name>.json`, where `<name>` consists of letters, digits, `_` and `-`, with content type `application/json`. All other paths under `/assets` SHALL still answer 404.

#### Scenario: The atlas description
- **WHEN** `/assets/scene/sprites.json` is requested
- **THEN** the file is returned with `application/json`

### Requirement: Signed-in players set their preferences
`POST /api/preferences` SHALL accept a JSON body with `order` and `refused` lists of task kinds from a signed-in player and SHALL queue a `worker_join` and a `set_preferences` input for that player's own character only, answering 202; an unknown kind, a repeat or a kind that is both ordered and refused SHALL be answered with 400, and a request without a session with 401. `GET /api/preferences` SHALL answer a signed-in player with the current preferences, coins and stamina of their character. The per-player rate limit SHALL apply.

#### Scenario: Own preferences only
- **WHEN** player "ada" posts preferences
- **THEN** inputs for the character of "ada" are queued, whatever name the body carries

#### Scenario: Not signed in
- **WHEN** a request has no session
- **THEN** the answer is 401 and nothing is queued

#### Scenario: Bad kind
- **WHEN** the body names a kind that does not exist
- **THEN** the answer is 400 and nothing is queued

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

### Requirement: The HUD pictures are served
`GET /assets/ui/<name>.png` and `GET /assets/ui/ui.json` SHALL serve the files of the viewer's `assets/ui` folder, with the content type of a PNG or of JSON, and nothing else: a name with other characters, a sub folder, another extension, a name that is only in the scene folder, or a path out of the folder SHALL be answered with 404. The scene's own route SHALL serve only the scene folder.

#### Scenario: A picture
- **WHEN** a client asks for `/assets/ui/clock_plate.png`
- **THEN** it gets the picture as `image/png`

#### Scenario: The wrong folder or a traversal
- **WHEN** a client asks for `/assets/ui/background.png` or `/assets/ui/../secret.png`
- **THEN** the answer is 404

### Requirement: The players list carries avatars
`GET /api/players` SHALL include, for each player that has saved an avatar, the avatar's look and three colours, as `elf`. It SHALL NOT include anything else of the stored record.

#### Scenario: Avatar in the list
- **WHEN** a player has saved an avatar
- **THEN** their entry in the players list has the look and the three colours

### Requirement: Signed-in players can buy from a stall
`POST /api/purchase` with `{ stallId, itemId }` SHALL require a signed-in player (401 otherwise), a request from the same origin (403 otherwise) and SHALL use the per-player rate limit of the preferences route (429 with a retry hint). The worker SHALL be the one of the player's login. When the purchase is valid against the current state it SHALL push a `buy_item` input and answer 200 with the elf's coins after the price; otherwise it SHALL answer 409 with a plain reason (`closed stall`, `not sold here`, `not enough coins`, `sold out`, `already bought`, `no elf yet`) and push nothing. The player's name SHALL NOT be taken from the request body.

#### Scenario: Bought
- **WHEN** a signed-in player with enough coins posts a purchase for an item on an open stall's shelf
- **THEN** the answer is 200, one input is pushed, and the next frames show the coins and the item

#### Scenario: Refused
- **WHEN** the player has too few coins
- **THEN** the answer is 409 `not enough coins` and no input is pushed

#### Scenario: Not signed in
- **WHEN** the request has no session
- **THEN** the answer is 401

### Requirement: The goods are served
`GET /api/goods` SHALL answer with the catalogue (items and shelves) as JSON. It holds nothing secret.

#### Scenario: Listing
- **WHEN** the page asks for the goods
- **THEN** it gets every item with id, name, price, kind and the shelves

### Requirement: Signed-in players can buy a hint
`POST /api/hint` SHALL require a signed-in player (401), a request from the same origin (403), a JSON content type (415) and the per-player rate limit (429), and SHALL allow one request at a time per player (409 `busy`). It SHALL refuse with 409 and a reason (`no brief yet`, `no elf yet`, `not enough coins`, `no hints left`) and deliver nothing when the rules fail. Otherwise it SHALL push `buy_hint`, wait up to 3 seconds for the elf's counter to rise, write and store the hint, and answer 200 with its text. The player SHALL be the signed-in one, whatever the body says. `GET /api/hint` SHALL answer the owner with their hints for the brief held and how many are left, and SHALL deliver a paid hint that was not yet stored.

#### Scenario: Bought
- **WHEN** a signed-in player with a brief and 4 coins posts to the hint route
- **THEN** the answer is 200 with a hint text, and the elf has 4 fewer coins

#### Scenario: No brief
- **WHEN** a player without a brief posts
- **THEN** the answer is 409 `no brief yet` and no coins are taken

#### Scenario: Not signed in
- **WHEN** the request has no session
- **THEN** the answer is 401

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

### Requirement: A signed-in player can put what they own on or off
`POST /api/wear` with `{ itemId, on }` SHALL work for signed-in players only, for their own elf whatever the body says, from the same origin, with a JSON content type and the per-player rate limit (401, 403, 415 and 429 as for `POST /api/purchase`). It SHALL answer 409 with a reason (`no elf yet`, `not a cosmetic`, `not bought`) without pushing anything when the sim would refuse, and otherwise push one `set_worn` input and answer 200 with the list the elf will wear.

#### Scenario: Taking a bought scarf off
- **WHEN** a signed-in player whose elf bought a red scarf posts `{ "itemId": "red_scarf", "on": false }`
- **THEN** the answer is 200 and one `set_worn` input is queued for their own elf

#### Scenario: Something not bought
- **WHEN** the player posts an item they have not bought
- **THEN** the answer is 409 `not bought` and nothing is queued
