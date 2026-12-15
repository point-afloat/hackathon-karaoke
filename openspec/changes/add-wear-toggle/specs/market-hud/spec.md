## ADDED Requirements

### Requirement: The elf customizer lists what the player owns as checkboxes
For a signed-in player whose elf has bought cosmetics, the elf customizer SHALL list each owned cosmetic with its name as a checkbox: ticked while the elf wears it. Changing a box SHALL call `POST /api/wear`; the box shows the choice at once and goes back with a message if the server refuses. A player who owns nothing yet SHALL see a short line saying that goods are bought at the stalls.

#### Scenario: Owned cosmetics
- **WHEN** an elf has bought a red scarf and a green hat and wears only the scarf
- **THEN** the customizer shows two checkboxes, "Red scarf" ticked and "Green hat" not

#### Scenario: Nothing owned
- **WHEN** the elf has bought no cosmetic
- **THEN** the customizer shows no checkbox and says goods are bought at the stalls
