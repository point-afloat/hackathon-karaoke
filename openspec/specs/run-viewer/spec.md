# run-viewer Specification

## Purpose
Lets a person step through a recorded run in a browser and see the state of the market at any tick, to check that the recording holds what is needed to play a finished day back.

## Requirements

### Requirement: A recording is loaded and checked
The viewer SHALL load a recording file and show its first position (the initial state) once loaded. It SHALL refuse a file whose `schemaVersion` it does not know, and a file that is not valid JSON or lacks the fields of the recording, and show a message saying why instead of a tick.

#### Scenario: Unknown version
- **WHEN** the file's `schemaVersion` is not one the viewer supports
- **THEN** no tick is shown and the message names the version found and the versions supported

### Requirement: A tick shows the state of the market
For the selected position the viewer SHALL show the tick number, the visitor count, one stock bar per stall with its stock and maximum, each worker as busy, idle or releasing, each task with its type and assignee, and the events applied in that tick. A worker is busy when a task names it as assignee, and releasing when it carries the release mark.

#### Scenario: Busy releasing worker
- **WHEN** the selected tick has a released worker that is still on a task
- **THEN** that worker is shown as releasing and the task lists it as assignee

#### Scenario: Initial position
- **WHEN** the recording has just been loaded
- **THEN** the position shows tick 0 with the initial state and no events

### Requirement: The viewer moves through ticks
The viewer SHALL offer a scrubber covering every position from the initial state to the last frame, and play and pause controls. Moving the scrubber SHALL show that position. Playing SHALL advance one position per interval and stop at the last frame.

#### Scenario: Scrub to a tick
- **WHEN** the scrubber is moved to tick 12
- **THEN** the view shows the state after tick 12 and the events of tick 12

#### Scenario: Play to the end
- **WHEN** play is pressed on tick 18 of a 20-tick recording
- **THEN** the view advances to tick 20 and stops there with playback paused

### Requirement: The viewer only reads the recording
The viewer SHALL show only what a recording file or a live stream contains and SHALL NOT run or import the sim's logic.

#### Scenario: No sim code in the page
- **WHEN** the viewer page is loaded
- **THEN** its compiled scripts contain no import of, and no copy of, the sim's code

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

### Requirement: Test controls in test mode
When the live snapshot says test mode is on, the viewer SHALL show a panel with buttons to add an elf, remove a chosen elf, add or remove visitors and create a refill task for the stall, each sending the matching debug action and showing whether the server accepted it. Otherwise, and in file mode, the panel SHALL not be shown.

#### Scenario: Panel hidden
- **WHEN** the snapshot has no test mode flag, or a recording file is opened
- **THEN** no test controls are shown

#### Scenario: Remove an elf
- **WHEN** an elf is chosen and "remove" is pressed
- **THEN** a `remove_worker` action for its id is sent, and the elf is marked as leaving once the next tick arrives

### Requirement: Test controls can add stalls
The test controls panel SHALL have a button that adds a full stall and one that adds a low stall, each sending the `add_stall` action and showing the server's answer.

#### Scenario: Add a low stall
- **WHEN** "Add low stall" is pressed in test mode
- **THEN** an `add_stall` action with a low stock is sent

### Requirement: Cozy events are told and can be triggered
The message box SHALL tell each cozy event in a short friendly sentence that names the reason or the kind. The test controls SHALL have buttons to boost the chosen stall, make weather and give the chosen elf a treat.

#### Scenario: Narration
- **WHEN** a boost with the reason "cat in the window" appears for a stall
- **THEN** the message box says that a cat sits in the window of that stall and the stall is popular

### Requirement: Levels are shown and told
The worker list SHALL show each elf's level (level 1 when the recording has none), and the message box SHALL tell a level-up with the elf and the new level.

#### Scenario: Level-up message
- **WHEN** a `worker_level_up` event for level 2 appears
- **THEN** the message box says that the elf reached level 2

### Requirement: The viewer shows who is signed in
When the server offers sign-in, the viewer SHALL show a "Sign in with GitHub" link to `/auth/login` for a visitor without a session, and the signed-in user's avatar and login with a sign-out button otherwise. When the server does not offer sign-in, nothing SHALL be shown.

#### Scenario: Signed out and signed in
- **WHEN** `/api/me` answers 401 and then 200 after signing in
- **THEN** the link is replaced by the avatar, the login and the sign-out button

### Requirement: The viewer shows the brief and the riddles
When the server offers briefs, the viewer SHALL show a signed-in player a "Draw my secret brief" button, or their own brief once drawn, and SHALL show a list "Closed stalls" with each player's login and riddle. It SHALL show neither when the server does not offer briefs, and no brief to anyone who is not signed in. Texts SHALL be put on the page as text, never parsed as markup.

#### Scenario: Draw
- **WHEN** a signed-in player presses the button
- **THEN** their brief replaces the button

### Requirement: The viewer shows the tombola
When the server offers the tombola, the viewer SHALL show the drawn numbers (the latest highlighted) and the prizes with their winners to everyone, refreshed every 5 seconds; a signed-in player's own card with drawn numbers marked and own amendment text; and to an organizer a "Draw next number" button that is disabled while a draw is in progress. It SHALL show nothing when the server does not offer the tombola. Texts SHALL be put on the page as text, never parsed as markup.

#### Scenario: Organizer
- **WHEN** an organizer presses the button
- **THEN** the new number appears in the list after the answer
