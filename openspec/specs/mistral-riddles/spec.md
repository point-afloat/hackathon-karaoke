# mistral-riddles Specification

## Purpose
Lets Mistral write the public riddle of a secret brief and fresh briefs for the pool, with generic riddles and the curated pool as a safe fallback.

## Requirements

### Requirement: Mistral is used only when configured
The Mistral riddle maker SHALL be used only when `MISTRAL_API_KEY` is set and `MISTRAL_MODEL` (default `mistral-small-latest`) is valid. Otherwise the template riddle SHALL be used and the start message SHALL say so, naming what is missing and never a value.

#### Scenario: Not configured
- **WHEN** the API key is missing
- **THEN** riddles come from the template and the start message names `MISTRAL_API_KEY`

### Requirement: The call sends only the need and the service
The call SHALL go to the Mistral chat completions API with the configured model and the API key as the bearer token in the Authorization header. A riddle request SHALL contain the riddle prompt with the brief's title and tagline filled in; a request for fresh briefs SHALL contain the fresh prompt with five example briefs. Neither SHALL contain a constraint, the player's login, id or any other personal detail.

#### Scenario: Request content
- **WHEN** a riddle is written for alice
- **THEN** the request body holds the prompt, the title and the tagline, and no login, id, constraint or key

### Requirement: Mistral failures never block a draw
A timeout (8 seconds), a network error, a non-success status, an unreadable answer or a failed check SHALL make the draw use the template riddle. The log SHALL say only the kind of failure.

#### Scenario: Outage
- **WHEN** Mistral answers 503
- **THEN** the draw succeeds with the template riddle

### Requirement: The key stays secret
The API key SHALL NOT appear in any response, log line, error message, stored value or request body.

#### Scenario: A failing call
- **WHEN** Mistral echoes the request headers in an error body
- **THEN** no response or log line holds the key

### Requirement: A riddle or a fresh brief is checked
A riddle answer SHALL be one JSON object with a `riddle` of at most 20 words and at least 10 characters that, after control characters are removed, holds no word of four letters or more of the brief's title (whole words, any case). An answer for fresh briefs SHALL be one JSON object with a `briefs` list whose entries are each checked on their own. An answer or entry that fails a check SHALL NOT be used in part.

#### Scenario: A riddle that gives the brief away
- **WHEN** the riddle holds a long word of the title
- **THEN** a generic riddle is used

#### Scenario: A bad fresh brief
- **WHEN** one of the fresh briefs has no tagline
- **THEN** that one is dropped and the others are kept

### Requirement: Mistral writes hints with a fallback
When Mistral is configured, a hint SHALL be written by it from the title and tagline of the brief, with a short answer limit. The text SHALL be checked (not blank, at most 40 words) and trimmed. A timeout, a network error, an unreadable answer or a failed check SHALL use a curated fallback instead, and SHALL never stop the hint from being delivered. The log SHALL name only the kind of result, never the text.

#### Scenario: A long answer
- **WHEN** Mistral answers with 80 words
- **THEN** a fallback hint is delivered instead
