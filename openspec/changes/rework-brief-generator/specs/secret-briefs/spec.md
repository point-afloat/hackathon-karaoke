# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: A brief is made of handwritten parts`
- TO: `### Requirement: A brief is an open problem with constraints`

## MODIFIED Requirements

### Requirement: A brief is an open problem with constraints
A brief SHALL be drawn from the generator data file: one service, one item, one verb, one tech constraint and two different absurd constraints. It SHALL then be written as a title (at most six words), a problem of two or three sentences that describes a need and never a solution, one question that starts with "How might we", and three constraints. The three constraints SHALL be the drawn ones, restated.

#### Scenario: Shape
- **WHEN** a brief is drawn
- **THEN** it has a service, an item, a verb, a tech constraint, two different absurd constraints, a title, a problem, a question and three constraints

#### Scenario: The two absurd constraints differ
- **WHEN** the random source picks the same absurd constraint twice in a row
- **THEN** the second is drawn again until it differs

### Requirement: Riddles are public and reveal nothing
The riddle of a brief SHALL be written together with the rest of the brief (by Mistral when configured, otherwise from a generic template line), SHALL have at most 20 words, and SHALL NOT contain the service, the item or the verb of the brief. `GET /api/riddles` SHALL list the login and riddle of every drawn brief, and nothing else about it.

#### Scenario: Riddle list
- **WHEN** two players have drawn
- **THEN** `/api/riddles` lists two entries, each with a login and a riddle only

#### Scenario: Maker fails
- **WHEN** Mistral fails, is slow, or gives text that fails a check
- **THEN** the template text is stored, with a generic riddle

## ADDED Requirements

### Requirement: The owner sees the problem and the hosting rules
`GET /api/brief` and `POST /api/brief` SHALL return, for a brief of the new shape, its title, problem, question, three constraints and the hosting rules from the data file, together with the riddle and the time of drawing. The hosting rules SHALL NOT be stored with the brief.

#### Scenario: Owner reads it
- **WHEN** a player reads their brief
- **THEN** the answer has the title, problem, question, three constraints, hosting rules and riddle

### Requirement: Briefs of the old shape keep working
A brief stored before this change (with a product, an audience, a twist and articles, and no `kind`) SHALL be read and returned as it is stored, SHALL still be listed in `/api/riddles` by its riddle, and SHALL never make a request fail. New draws SHALL use the new shape only.

#### Scenario: An old row
- **WHEN** the database holds an old-shape brief and its owner reads it
- **THEN** the answer has the old fields and the riddle
