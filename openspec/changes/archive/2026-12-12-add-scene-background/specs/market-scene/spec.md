# Spec Delta

## ADDED Requirements

### Requirement: The scene can be drawn over a background image
`drawScene` SHALL accept an optional background image. When given, it SHALL draw the image over the whole scene as the first layer and SHALL NOT draw the ground, houses, gate, lamps and garlands itself; everything else (tent, stalls, tree, people, HUD) SHALL be drawn on top. When it is not given, the scene SHALL be drawn as before. The viewer SHALL pass the image once it has loaded and SHALL keep drawing the old background if it has not loaded or fails to load.

#### Scenario: Image ready
- **WHEN** the scene is drawn with a background image
- **THEN** the image is drawn once at the top left, and no ground fill, house, gate, lamp or garland is drawn

#### Scenario: Image missing
- **WHEN** the scene is drawn without a background image
- **THEN** the drawn background appears exactly as before

### Requirement: The layout fits the background
The stall slots, the tree, the tent and the idle spots SHALL lie on the open ground of the background (x 30 to 290, y 56 to 132) with no stall overlapping another, the tent or the tree, and visitors SHALL never stand inside a stall or the tent.

#### Scenario: Visitors keep out
- **WHEN** a visitor's place is worked out at any time
- **THEN** it is inside the scene and outside every stall slot and the tent
