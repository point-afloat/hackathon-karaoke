## ADDED Requirements

### Requirement: The crystal ball offers a hint
Clicking the crystal ball SHALL still show a fortune. For a signed-in viewer with an elf and a brief it SHALL also offer "Ask for a hint" with the price and the number left; a viewer who cannot ask SHALL see the reason (no brief yet, not enough coins, no hints left). While a hint is written a busy sign SHALL show. The bought hint SHALL be shown to its owner only, in the tent, and the number left SHALL be derived from the selected frame.

#### Scenario: Not enough coins
- **WHEN** a viewer with 2 coins clicks the crystal ball
- **THEN** the offer is disabled and says "not enough coins"

#### Scenario: A hint arrives
- **WHEN** the viewer asks for a hint
- **THEN** a busy sign shows, and then the hint text appears in the tent
