# Spec Delta

## ADDED Requirements

### Requirement: The viewer shows the brief and the riddles
When the server offers briefs, the viewer SHALL show a signed-in player a "Draw my secret brief" button, or their own brief once drawn, and SHALL show a list "Closed stalls" with each player's login and riddle. It SHALL show neither when the server does not offer briefs, and no brief to anyone who is not signed in. Texts SHALL be put on the page as text, never parsed as markup.

#### Scenario: Draw
- **WHEN** a signed-in player presses the button
- **THEN** their brief replaces the button
