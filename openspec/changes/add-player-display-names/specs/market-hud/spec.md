# Spec Delta

## MODIFIED Requirements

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
