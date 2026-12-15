## ADDED Requirements

### Requirement: A stall interior sells goods
The interior of an open stall SHALL list the goods of its shelf with name, price and a Buy button to a signed-in viewer with an elf, and SHALL show the viewer's coins. A good that cannot be bought (too few coins, sold out, already bought) SHALL show its button disabled with the reason. After a purchase the panel SHALL show the new coins.

#### Scenario: Cannot afford
- **WHEN** the viewer has 2 coins and an item costs 4
- **THEN** its button is disabled and says "not enough coins"

#### Scenario: Not signed in
- **WHEN** a viewer who is not signed in opens a stall
- **THEN** the goods and their prices are shown without a Buy button

### Requirement: Elves show what they wear and when they are sluggish
An elf SHALL be drawn with each cosmetic in its `wears` list (an unknown id draws nothing), and while its `sluggishUntilTick` is above the selected tick it SHALL look sleepy (a slow bob and a small "z"). Both SHALL be derived only from the selected frame, so scrubbing and replay show them.

#### Scenario: A hat on a replayed day
- **WHEN** a frame is shown in which an elf wears a hat
- **THEN** the hat is drawn on that elf without any call to the sim or the server
