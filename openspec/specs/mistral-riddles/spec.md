# mistral-riddles Specification

## Purpose
Lets Mistral write the text of a secret brief (title, problem, question, constraints) and its public riddle, with a template text as a safe fallback.

## Requirements

### Requirement: Mistral is used only when configured
The Mistral riddle maker SHALL be used only when `MISTRAL_API_KEY` is set and `MISTRAL_MODEL` (default `mistral-small-latest`) is valid. Otherwise the template riddle SHALL be used and the start message SHALL say so, naming what is missing and never a value.

#### Scenario: Not configured
- **WHEN** the API key is missing
- **THEN** riddles come from the template and the start message names `MISTRAL_API_KEY`

### Requirement: The call sends only the brief's parts
The call SHALL go to the Mistral chat completions API with the configured model and the API key as the bearer token in the Authorization header. The request SHALL contain the generator's instruction and the drawn ingredients (service, item, verb and the three constraints), and SHALL NOT contain the player's login, id or any other personal detail.

#### Scenario: Request content
- **WHEN** a brief is stitched for alice
- **THEN** the request body holds the instruction and the ingredients and no login, id or key

### Requirement: The answer is checked
The answer SHALL be one JSON object with a `title` of one to six words, a `problem` of two or three sentences, a `question` that starts with "How might we" and ends with a question mark, `constraints` with exactly three non-empty texts, and a `riddle` of at most 20 words and at least 10 characters. After control characters are removed, the riddle SHALL NOT contain the service, the item or the verb of the brief (compared without regard to case, as whole words or phrases). An answer that fails any check SHALL NOT be used in part.

#### Scenario: A riddle that gives the brief away
- **WHEN** the riddle contains the item text
- **THEN** the whole answer is unusable and the template text is used

#### Scenario: Four constraints
- **WHEN** the answer has four constraints
- **THEN** the template text is used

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

### Requirement: The Mistral call can write amendments
The same Mistral call SHALL also be able to write an amendment for a brief, asked for as JSON with an `amendment` field, from the ingredients, the title and the problem of the brief and never from a name, login or id. An amendment SHALL be a string of 10 to 300 characters after control characters are removed; unlike a riddle it MAY use the words of the brief, since only its owner reads it. Failures SHALL fall back to the handwritten list. The key rules of riddles apply unchanged.

#### Scenario: Amendment text
- **WHEN** Mistral answers with a good amendment
- **THEN** it is used

#### Scenario: Amendment request content
- **WHEN** an amendment is requested for a brief
- **THEN** the request holds the ingredients, title and problem and no login, id or key
