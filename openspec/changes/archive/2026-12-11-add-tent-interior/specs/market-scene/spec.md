# Spec Delta

## ADDED Requirements

### Requirement: The tent can be entered
Clicking the tent on the plaza SHALL open the tent interior for that viewer only. The interior SHALL be drawn on the same canvas, SHALL always show a way back, and Escape or the back button SHALL return to the plaza. While a viewer is inside, the feed and the HUD SHALL continue, and nothing a viewer does inside SHALL be sent anywhere, stored or shown to other viewers.

#### Scenario: Enter and leave
- **WHEN** a viewer clicks the tent and later presses Escape
- **THEN** the interior is shown and then the plaza again, at the position the feed has reached

#### Scenario: Click outside the tent
- **WHEN** a viewer clicks the plaza away from the tent
- **THEN** nothing opens

### Requirement: The interior has things to click
The interior SHALL have a crystal ball, a cat, candles and an hourglass. Clicking the crystal ball SHALL show a fortune from a fixed list, a different one on each click until the list has been used. Clicking the cat SHALL make hearts rise. Clicking the candles SHALL put them out or light them again. Clicking the hourglass SHALL flip it, and it SHALL run out after a few seconds. The pointer SHALL show a hand over anything clickable.

#### Scenario: Fortunes
- **WHEN** the crystal ball is clicked twice
- **THEN** two different fortunes are shown, one after the other

#### Scenario: Candles
- **WHEN** the candles are clicked twice
- **THEN** they are out after the first click and lit after the second
