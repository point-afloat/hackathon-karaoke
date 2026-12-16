# market-hud Specification

## Purpose

The HUD around the scene: plates, token counter, player cards, ticker, buttons and panels.

## Requirements

### Requirement: The HUD is a layer over the scene
The viewer SHALL show the clock, title, token counter, player cards, message ticker and buttons as HTML elements over the canvas, positioned relative to the scene so they scale with it. The canvas SHALL draw only the scene. The elements SHALL be framed with the pixel-art frames when those images are available, and with a plain border when not.

#### Scenario: Scaling
- **WHEN** the window is resized
- **THEN** the layer keeps its place relative to the scene

#### Scenario: Frames missing
- **WHEN** the frame images fail to load
- **THEN** the layer is still readable and usable

### Requirement: The top bar shows time, title and tokens
The top bar SHALL show a clock plate with the date and time of the shown position, a title plate with "LE SOUK-MERCATINO" and a day badge (default "Day 1 / Hackathon"), and a counter with the sum of the coins of all workers at the shown position, labelled "Tokens".

#### Scenario: Tokens
- **WHEN** two workers have 10 and 5 coins
- **THEN** the counter shows 15 Tokens

### Requirement: Player cards show each worker
The viewer SHALL show one card per worker, with the avatar, the name (the player's display name, else the name, else "Elf" and the short id) and a subtitle for what the worker is doing: the task kind in plain words while it has one, "resting" when its stamina is below the lowest effort of a task kind, "leaving" while released, otherwise "idle". The ticker's messages about an elf SHALL use the same name. A card SHALL NOT show anything about a player's brief.

#### Scenario: A display name
- **WHEN** the players list gives a worker the display name "Annika Weber"
- **THEN** its card shows "Annika Weber" and a hot-cocoa message reads "Annika Weber gets hot cocoa and zooms about."

#### Scenario: Only a login
- **WHEN** a worker has a name but no display name
- **THEN** the card shows the name

#### Scenario: Nobody has named the elf
- **WHEN** a worker has no entry in the players list
- **THEN** the card and the ticker say "Elf" and the short id

#### Scenario: Working elf
- **WHEN** a worker has a polish task assigned
- **THEN** its card says it is polishing a stall

#### Scenario: Tired elf
- **WHEN** a worker without a task has stamina 5
- **THEN** its card says "resting"

### Requirement: The ticker shows messages and three buttons
The bottom ticker SHALL show the latest two messages of the narration and three round buttons: a briefcase for the brief and riddles, a star for the tombola and a gear for preferences, the recording player and, when test mode is on, the test controls.

#### Scenario: Messages
- **WHEN** the shown position has narrated events
- **THEN** the latest two appear in the ticker

### Requirement: Panels open over the scene
A button SHALL open its panel over the scene with a title and a close button; Escape or the same button SHALL close it, and only one panel SHALL be open at a time. The brief, riddle and tombola content SHALL be the same as before.

#### Scenario: One at a time
- **WHEN** the tombola panel is open and the briefcase is pressed
- **THEN** the tombola panel closes and the brief panel opens

### Requirement: Players set their preferences in a panel
The preferences panel SHALL list the task kinds, let a signed-in player order them, mark kinds as never, show their character's coins and stamina, and save with `POST /api/preferences`. Without a session it SHALL ask the player to sign in. A refused save SHALL show the server's message and keep the player's edits.

#### Scenario: Saving
- **WHEN** a signed-in player ranks decorate first, marks refill as never and saves
- **THEN** the request carries order `["decorate_square"]` and refused `["refill"]`

#### Scenario: Not signed in
- **WHEN** the panel opens without a session
- **THEN** it asks the player to sign in and sends nothing

### Requirement: The page asks for sign-in first
When sign-in is configured and the viewer has no valid session, the page SHALL show only a sign-in page, the Hackathon Karaoke poster with a "Sign in with GitHub" button over it, and SHALL NOT open the stream or show the market. After sign-in the market SHALL appear with the sign-out button in the gear panel; there SHALL be no sign-in box over the scene. If the server answers 401 while watching, the sign-in screen SHALL come back. When sign-in is not configured the page SHALL show the market as before.

#### Scenario: Signed out
- **WHEN** the page loads without a session and sign-in is on
- **THEN** only the sign-in screen is visible and the stream is not opened

#### Scenario: Signed in
- **WHEN** the page loads with a session
- **THEN** the market is shown and the gear panel has a sign-out button

#### Scenario: Session ends
- **WHEN** the stream answers 401
- **THEN** the sign-in screen is shown again

#### Scenario: Sign-in off
- **WHEN** the server has no sign-in
- **THEN** the market is shown without a sign-in screen

### Requirement: The HUD shows coins and purchases
The player cards SHALL show each elf's coins, and the ticker SHALL show a message when the viewer buys ("You bought mulled wine") or when a purchase is refused (the reason).

#### Scenario: A purchase message
- **WHEN** the viewer buys mulled wine
- **THEN** the ticker shows a message naming it and the coins on the card go down

### Requirement: A bought hint is announced without its text
The ticker SHALL say that an elf asked the fortune teller for a hint, from the public event, and SHALL NOT show the hint. The brief panel SHALL show the owner's hints under the brief.

#### Scenario: The ticker
- **WHEN** a hint is bought
- **THEN** the ticker names the player and says they asked the fortune teller for a hint, with no hint text

### Requirement: The elf customizer lists what the player owns as checkboxes
For a signed-in player whose elf has bought cosmetics, the elf customizer SHALL list each owned cosmetic with its name as a checkbox: ticked while the elf wears it. Changing a box SHALL call `POST /api/wear`; the box shows the choice at once and goes back with a message if the server refuses. A player who owns nothing yet SHALL see a short line saying that goods are bought at the stalls.

#### Scenario: Owned cosmetics
- **WHEN** an elf has bought a red scarf and a green hat and wears only the scarf
- **THEN** the customizer shows two checkboxes, "Red scarf" ticked and "Green hat" not

#### Scenario: Nothing owned
- **WHEN** the elf has bought no cosmetic
- **THEN** the customizer shows no checkbox and says goods are bought at the stalls
