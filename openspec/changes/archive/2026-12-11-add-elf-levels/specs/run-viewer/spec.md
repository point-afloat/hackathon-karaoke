# Spec Delta

## ADDED Requirements

### Requirement: Levels are shown and told
The worker list SHALL show each elf's level (level 1 when the recording has none), and the message box SHALL tell a level-up with the elf and the new level.

#### Scenario: Level-up message
- **WHEN** a `worker_level_up` event for level 2 appears
- **THEN** the message box says that the elf reached level 2
