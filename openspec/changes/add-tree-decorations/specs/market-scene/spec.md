# Spec Delta

## MODIFIED Requirements

### Requirement: The scene can be drawn with sprites
`drawScene` SHALL accept an optional sprite atlas. With it, stalls, the tree, visitors and elves SHALL be drawn from sprites; without it, they SHALL be drawn as before. A stall in a slot SHALL be an open stall sprite and an empty slot a closed one, with the same look; open stalls SHALL NOT show their stock as a bar, but SHALL keep the low-stock sign and the sparkles. Visitors SHALL use townsfolk sprites by index: the first 41 figures SHALL all look different (39 ordinary townsfolk and the two named ones, Howl and Sophie), and only after that SHALL the ordinary ones start over; Howl and Sophie SHALL appear at most once each and never repeat. Elves SHALL use the sprite for their level, keep the treated glow and the releasing halo, and show a speech bubble while working. The tree SHALL carry one ornament sprite for every ornament of the selected state, its look chosen from the player who hung it, and its lights SHALL show the commits of the selected state's tree (see "The tree is the time line of the day").

#### Scenario: Open and closed stalls
- **WHEN** a scene with one stall in slot 0 is drawn with sprites
- **THEN** slot 0 is drawn with an open stall sprite and every other slot with a closed one

#### Scenario: Ornaments are the hung ornaments
- **WHEN** the state has 5 ornaments
- **THEN** five ornament sprites are drawn on the tree, and none when it has none

#### Scenario: Baubles grow with the tree lights
- **WHEN** a state without a tree is drawn at a tick that gives 8 tree lights
- **THEN** the old time-driven lights are drawn with two baubles, and at 48 lights twelve (only for states recorded before trees were kept)

#### Scenario: Looks are used up before they repeat
- **WHEN** a scene with 80 visitor figures is drawn with sprites
- **THEN** the first 41 figures have 41 different looks including Howl and Sophie, the rest repeat ordinary townsfolk, and Howl and Sophie are drawn once each

#### Scenario: No sprites
- **WHEN** the scene is drawn without an atlas
- **THEN** stalls, tree, visitors and elves are drawn from rectangles as before

#### Scenario: No stock bar
- **WHEN** a healthy stall is drawn with sprites
- **THEN** nothing but its sprite is drawn for it, and a stall at or below the low-stock level also gets the low-stock sign

## ADDED Requirements

### Requirement: The tree is the time line of the day
The tree SHALL be drawn undecorated from its own picture, with four string-light wires winding from its foot to its star, one for each of the first `players` players to commit (in the order of the state's tree), and one bulb on each wire for each time slot between the configured start and end. The first slot SHALL be at the foot and the last just under the star. A bulb SHALL never be dark: it SHALL have one of five stages chosen by the player's commits in its slot (the 5-minute bins of the state grouped into slots by the configured start, end and slot length; bins before the start in the first slot and bins from the end on in the last): 0 commits dim, 1 or 2 lit, 3 to 5 bright, 6 to 9 big, 10 or more sparkling. The colour of a bulb SHALL be the colour of its player's wire. A bulb SHALL stay where it is, and only its stage and, for the sparkling stage, its twinkle (from the clock) SHALL change. Changing the end time or the slot length SHALL regroup the same commits into the new slots without losing any. A state without a `tree` SHALL be drawn with the old time-driven lights and the baubles for every four of them.

#### Scenario: Nothing yet
- **WHEN** the tree has no commits and the slot length gives five slots
- **THEN** 20 dim bulbs are drawn, five on each of four wires, from the foot to the star

#### Scenario: Commits raise a bulb
- **WHEN** a player has 1, 3, 6 and 10 commits in a slot
- **THEN** that bulb is drawn lit, bright, big and sparkling in turn, and the player's other bulbs are unchanged

#### Scenario: Other end time
- **WHEN** the end time moves from 14:00 to 15:00, or the slot length from 60 to 30 minutes
- **THEN** the bulbs are re-spaced to the new slots and every recorded commit still counts in the slot that holds its time

#### Scenario: Early and late commits
- **WHEN** a commit was made before the start or after the end
- **THEN** it counts in the first or the last slot

#### Scenario: More players than wires
- **WHEN** five players have committed and four wires are set
- **THEN** only the first four players' wires are drawn

#### Scenario: An old recording
- **WHEN** a recording's state has no tree
- **THEN** the tree is drawn with one light per 20 ticks and one bauble for every four lights, as before

#### Scenario: Stable places
- **WHEN** one more commit or ornament arrives
- **THEN** the bulbs and the earlier ornaments are drawn where they were
