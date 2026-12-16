## ADDED Requirements

### Requirement: The HUD shows coins and purchases
The player cards SHALL show each elf's coins, and the ticker SHALL show a message when the viewer buys ("You bought mulled wine") or when a purchase is refused (the reason).

#### Scenario: A purchase message
- **WHEN** the viewer buys mulled wine
- **THEN** the ticker shows a message naming it and the coins on the card go down
