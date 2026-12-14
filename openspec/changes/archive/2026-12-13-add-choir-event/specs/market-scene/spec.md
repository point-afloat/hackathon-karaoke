# Spec Delta

## ADDED Requirements

### Requirement: A choir sings in front of the tree
While `SimState.choir` is set, and with a sprite atlas that has the choir sprites, the scene SHALL draw four singers, separate from the visitor crowd (they SHALL NOT use up or change any visitor look). They SHALL come in through the gate, walk round the stalls, the tent and the tree to a row in front of the tree, stand there and sing, and walk back out through the gate in the last 12 ticks of the choir. They SHALL be sorted by their feet like every other figure and SHALL use the path-finding of the other walkers. While walking they SHALL show the side pose of the way they go, or the back pose when going away from the viewer, and while standing the front pose, changing between the singing and the smiling face every 2 seconds, each singer a little out of step. While they sing, each singer SHALL send up music notes, one about every second, drawn from the note sprites, that rise about 14 pixels, sway and fade out; a note's place and look SHALL be a pure function of the clock and the singer, so nothing about the notes is stored. Without a choir in the state, or without the sprites, nothing is drawn, and a recording with no `choir` is drawn as before. The narration SHALL say when the choir arrives.

#### Scenario: Four singers in the row
- **WHEN** a choir has been running for 30 ticks
- **THEN** four choir figures are drawn at four different places in front of the tree, none inside a stall, the tent or the tree

#### Scenario: Coming and going
- **WHEN** the choir has been running for 2 ticks, and again when 4 ticks are left
- **THEN** the singers are between the gate and their row, with the side or back pose, not in the front pose

#### Scenario: Notes while singing
- **WHEN** the choir is singing at two times a second apart
- **THEN** each singer has notes above it, at different places at the two times, and none while they walk

#### Scenario: No choir
- **WHEN** a state has no `choir`, or the atlas has no choir sprites
- **THEN** no choir figure and no note is drawn

#### Scenario: Depth
- **WHEN** a singer stands in front of the tree and a visitor stands behind it
- **THEN** the visitor is drawn before the singer
