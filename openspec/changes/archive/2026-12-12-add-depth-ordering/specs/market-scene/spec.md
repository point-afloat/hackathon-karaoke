# Spec Delta

## ADDED Requirements

### Requirement: Things are drawn by depth
Stalls, the tent, the tree, animals, visitors and elves SHALL be drawn back to front by the vertical position of their feet; a figure whose feet are above the feet of a stall or the tent SHALL be drawn behind it and one whose feet are below SHALL be drawn in front. The low-stock signs and sparkles of stalls SHALL be drawn over all of them.

#### Scenario: Behind a stall
- **WHEN** an elf's feet are above the feet of a stall
- **THEN** the elf is drawn before the stall

#### Scenario: In front of a stall
- **WHEN** an elf's feet are below the feet of a stall
- **THEN** the elf is drawn after the stall

#### Scenario: Stalls among themselves
- **WHEN** the scene is drawn
- **THEN** the stalls at the back are drawn before the stalls in front of them
