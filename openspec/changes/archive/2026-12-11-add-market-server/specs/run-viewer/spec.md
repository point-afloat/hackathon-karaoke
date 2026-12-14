# Spec Delta

## MODIFIED Requirements

### Requirement: The viewer only reads the recording
The viewer SHALL show only what a recording file or a live stream contains and SHALL NOT run or import the sim's logic.

#### Scenario: No sim code in the page
- **WHEN** the viewer page is loaded
- **THEN** its compiled scripts contain no import of, and no copy of, the sim's code

## ADDED Requirements

### Requirement: The viewer can follow a live run
When the page is served by the market server, the viewer SHALL connect to the live stream, start from the snapshot, and show every frame as it arrives. While following, it SHALL show the latest tick; the scrubber SHALL cover everything received since the connection, and moving it back SHALL stop following until the user chooses to follow again. If the connection is lost, the viewer SHALL say so and keep what it has.

#### Scenario: Following
- **WHEN** the viewer is connected and a new frame arrives while it is following
- **THEN** the view shows that frame's tick

#### Scenario: Looking back
- **WHEN** the user moves the scrubber to an earlier tick during a live run
- **THEN** the view shows that tick and stays there while newer frames arrive

#### Scenario: Connection lost
- **WHEN** the stream connection drops
- **THEN** the viewer shows a message that the connection was lost and keeps the received ticks visible
