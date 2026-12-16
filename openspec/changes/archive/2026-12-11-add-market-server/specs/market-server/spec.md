# Spec Delta

## Purpose
Runs the market as one service that ticks in real time, records the day, and lets browsers watch it live, including those that connect late.

## ADDED Requirements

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
