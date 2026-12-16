# Spec Delta

## MODIFIED Requirements

### Requirement: Riddles are public and reveal nothing
A riddle SHALL be made by the configured riddle maker (Claude on Bedrock when configured, otherwise a template built from the hint lines of the drawn product and twist), and SHALL NOT contain the text of any part. `GET /api/riddles` SHALL list the login and riddle of every drawn brief, and nothing else about it.

#### Scenario: Riddle list
- **WHEN** two players have drawn
- **THEN** `/api/riddles` lists two entries, each with a login and a riddle only

#### Scenario: Maker fails
- **WHEN** the riddle maker fails or gives a riddle that contains a part text
- **THEN** the template riddle is stored
