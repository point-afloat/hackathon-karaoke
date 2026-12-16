# Spec Delta

## MODIFIED Requirements

### Requirement: The owner sees the problem and the hosting rules
`GET /api/brief` and `POST /api/brief` SHALL return, for a brief of the new shape, its title, tagline and constraint, the hosting rules from the pool file, the re-rolls left, the riddle and the time of drawing. The hosting rules SHALL NOT be stored with the brief.

#### Scenario: Owner reads it
- **WHEN** a player reads their brief
- **THEN** the answer has the title, tagline, constraint, hosting rules, re-rolls left and riddle

### Requirement: Riddles are public and reveal nothing
The riddle of a brief SHALL be written by Mistral from the riddle prompt when configured, otherwise a generic riddle line; it SHALL have at most 20 words and SHALL NOT contain a word of four letters or more of the brief's title. `GET /api/riddles` SHALL list the login and riddle of every drawn brief, and nothing else about it.

#### Scenario: Riddle list
- **WHEN** two players have drawn
- **THEN** `/api/riddles` lists two entries, each with a login and a riddle only

#### Scenario: Maker fails
- **WHEN** Mistral fails, is slow, or gives a riddle that fails a check
- **THEN** a generic riddle is stored

## RENAMED Requirements

- FROM: `### Requirement: Drawing is unpredictable and happens once per player`
- TO: `### Requirement: Drawing is seeded and happens once per player`

## ADDED Requirements

### Requirement: A brief is a title, a tagline and a constraint
A brief SHALL be one brief of the pool (a title and a tagline) together with one constraint of the pool, as stored `{kind: "pool", id, title, tagline, constraint}`.

#### Scenario: Shape
- **WHEN** a brief is drawn
- **THEN** it has an id, a title, a tagline and a constraint

## REMOVED Requirements

### Requirement: A brief is an open problem with constraints
