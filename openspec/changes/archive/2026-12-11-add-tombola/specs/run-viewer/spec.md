# Spec Delta

## ADDED Requirements

### Requirement: The viewer shows the tombola
When the server offers the tombola, the viewer SHALL show the drawn numbers (the latest highlighted) and the prizes with their winners to everyone, refreshed every 5 seconds; a signed-in player's own card with drawn numbers marked and own amendment text; and to an organizer a "Draw next number" button that is disabled while a draw is in progress. It SHALL show nothing when the server does not offer the tombola. Texts SHALL be put on the page as text, never parsed as markup.

#### Scenario: Organizer
- **WHEN** an organizer presses the button
- **THEN** the new number appears in the list after the answer
