# Spec Delta

## MODIFIED Requirements

### Requirement: The back stalls have their own look
With a sprite atlas that has them, the two stalls at the back of the square SHALL be drawn as the stargazer's stall (globe, books, stars; back left) and the cheese stall (back right) when a stall of the state is in their slot, and SHALL be drawn closed, with their shutters down and the same straight shape, when not. Without those sprites, they are drawn as the plain straight stalls, open or closed.

#### Scenario: Open back stalls
- **WHEN** the scene is drawn with sprites and the state has five stalls
- **THEN** the stargazer's stall is drawn open and the cheese stall is drawn closed

#### Scenario: Always the same look
- **WHEN** the scene is drawn with sprites, with six stalls
- **THEN** the stargazer's stall and the cheese stall are each drawn once and no plain straight stall is drawn

### Requirement: A stall can be entered
Clicking an open stall on the plaza (a stall of the state is in its slot) SHALL open that stall's interior for that viewer only, drawn on the same canvas: a plank wall, a sign with the stall's name, two shelves whose boxes show how full the stall is, the stall's owner large and breathing behind a counter, and the Back button of the tent. Escape or the Back button SHALL return to the plaza. A closed stall, the back stalls included, SHALL not be entered. The interior is a placeholder layout until each stall has its own picture; it SHALL be drawn from the recorded state and the clock only.

#### Scenario: A closed back stall
- **WHEN** the viewer clicks a back stall whose slot has no stall
- **THEN** nothing opens

#### Scenario: An open stall
- **WHEN** the viewer clicks an open stall
- **THEN** its interior opens, and Escape returns to the plaza
