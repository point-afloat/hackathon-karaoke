# Spec Delta

## ADDED Requirements

### Requirement: The players list carries avatars
`GET /api/players` SHALL include, for each player that has saved an avatar, the avatar's look and three colours, as `elf`. It SHALL NOT include anything else of the stored record.

#### Scenario: Avatar in the list
- **WHEN** a player has saved an avatar
- **THEN** their entry in the players list has the look and the three colours
