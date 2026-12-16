# player-avatars Specification

## Purpose
Players make their own elf: a look and a colour for the hat, the scarf and the coat.

## Requirements

### Requirement: An avatar is a look and three colours
An avatar SHALL have a `look` from 0 to 3 and a colour number from 0 to 7 for each of `hat`, `scarf` and `coat`. The 8 colours SHALL be red, green, blue, purple, pink, gold, teal and cream, and be the same for the viewer and the server.

#### Scenario: Valid avatar
- **WHEN** an avatar has look 2, hat 0, scarf 4 and coat 7
- **THEN** it is valid

#### Scenario: Out of range
- **WHEN** an avatar has look 4 or a colour 8 or a colour that is not a whole number
- **THEN** it is not valid

### Requirement: Colouring keeps the shading
Recolouring SHALL change the hue of the pixels in the hat, scarf and coat regions of a look to the hue of the chosen colour and keep their lightness, so light and shadow stay; pixels outside the regions SHALL NOT change. Recolouring SHALL NOT change a picture's size or its transparent pixels, and SHALL NOT change the input.

#### Scenario: Only the regions change
- **WHEN** a look is recoloured with a green hat
- **THEN** pixels that are not in the hat region are the same as before

#### Scenario: Shading stays
- **WHEN** two pixels of the hat differ in lightness before the recolouring
- **THEN** they differ in lightness in the same order after it

### Requirement: Players save their own avatar
`GET /api/avatar` SHALL answer a signed-in player with their stored avatar, or 404 if they have none, and 401 without a session. `POST /api/avatar` SHALL store a valid avatar for the signed-in player only, answering 200 with it, replace an earlier one, and answer 400 for an invalid one, 403 for another origin, 415 for a body that is not JSON, 413 for one that is too large, 429 when rate limited and 401 without a session. The avatar SHALL be kept across server restarts.

#### Scenario: First save
- **WHEN** a signed-in player without an avatar posts look 1, hat 3, scarf 0, coat 5
- **THEN** the answer is 200 with that avatar and `GET` returns it

#### Scenario: Not for someone else
- **WHEN** the body names another player
- **THEN** it is ignored and only the signed-in player's avatar is stored

#### Scenario: Restart
- **WHEN** the server is restarted
- **THEN** the stored avatars are still there

### Requirement: An elf wears its player's avatar
An elf of a player with an avatar SHALL be drawn with that look and those colours, and the level SHALL be shown by a badge over the head: silver at level 2, gold at level 3, none at level 1. An elf without an avatar SHALL be drawn as before. The player card SHALL show the head of the player's elf.

#### Scenario: Own colours
- **WHEN** a player has saved a purple hat
- **THEN** their elf is drawn with a purple hat

#### Scenario: No avatar
- **WHEN** a worker has no player or the player has not saved an avatar
- **THEN** the elf is drawn by the old rule

### Requirement: A new player is asked to create one
After sign-in, a player who has no stored avatar SHALL be shown the creator, which can be closed; until they save, their elf uses the default look. The creator SHALL show a preview that changes with every choice and SHALL be reachable later.

#### Scenario: First login
- **WHEN** a player signs in for the first time
- **THEN** the creator opens

#### Scenario: Returning player
- **WHEN** a player with a stored avatar signs in
- **THEN** the creator does not open by itself
