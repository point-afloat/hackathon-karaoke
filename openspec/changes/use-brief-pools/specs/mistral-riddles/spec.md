# Spec Delta

## MODIFIED Requirements

### Requirement: The call sends only the need and the service
The call SHALL go to the Mistral chat completions API with the configured model and the API key as the bearer token in the Authorization header. A riddle request SHALL contain the riddle prompt with the brief's title and tagline filled in; a request for fresh briefs SHALL contain the fresh prompt with five example briefs. Neither SHALL contain a constraint, the player's login, id or any other personal detail.

#### Scenario: Request content
- **WHEN** a riddle is written for alice
- **THEN** the request body holds the prompt, the title and the tagline, and no login, id, constraint or key

## ADDED Requirements

### Requirement: A riddle or a fresh brief is checked
A riddle answer SHALL be one JSON object with a `riddle` of at most 20 words and at least 10 characters that, after control characters are removed, holds no word of four letters or more of the brief's title (whole words, any case). An answer for fresh briefs SHALL be one JSON object with a `briefs` list whose entries are each checked on their own. An answer or entry that fails a check SHALL NOT be used in part.

#### Scenario: A riddle that gives the brief away
- **WHEN** the riddle holds a long word of the title
- **THEN** a generic riddle is used

#### Scenario: A bad fresh brief
- **WHEN** one of the fresh briefs has no tagline
- **THEN** that one is dropped and the others are kept

## REMOVED Requirements

### Requirement: The answer is checked

### Requirement: The Mistral call can write amendments
