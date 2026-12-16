# Spec Delta

## MODIFIED Requirements

### Requirement: The scene can be drawn with sprites
`drawScene` SHALL accept an optional sprite atlas. With it, stalls, the tree, visitors and elves SHALL be drawn from sprites; without it, they SHALL be drawn as before. A stall in a slot SHALL be an open stall sprite and an empty slot a closed one, with the same look; open stalls SHALL NOT show their stock as a bar, but SHALL keep the low-stock sign and the sparkles. Visitors SHALL use one of eight townsfolk sprites by index. Elves SHALL use the sprite for their level, keep the treated glow and the releasing halo, and show a speech bubble while working. The tree SHALL carry one bauble for every four tree lights, at most 12.

#### Scenario: Open and closed stalls
- **WHEN** a scene with one stall in slot 0 is drawn with sprites
- **THEN** slot 0 is drawn with an open stall sprite and every other slot with a closed one

#### Scenario: Baubles grow with the tree lights
- **WHEN** the tick gives 8 tree lights
- **THEN** two baubles are drawn on the tree, and at 48 lights twelve

#### Scenario: No sprites
- **WHEN** the scene is drawn without an atlas
- **THEN** stalls, tree, visitors and elves are drawn from rectangles as before

#### Scenario: No stock bar
- **WHEN** a healthy stall is drawn with sprites
- **THEN** nothing but its sprite is drawn for it, and a stall at or below the low-stock level also gets the low-stock sign
