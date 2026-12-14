# Spec Delta

## Purpose

Lets Claude on Amazon Bedrock write the public riddle of a secret brief, with the handwritten template as a safe fallback.

## ADDED Requirements

### Requirement: Bedrock is used only when fully configured
The Bedrock riddle maker SHALL be used only when `AWS_BEARER_TOKEN_BEDROCK`, `AWS_REGION` and `BEDROCK_MODEL_ID` are all set and valid. Otherwise the template riddle SHALL be used and the start message SHALL say so, naming what is missing and never a value.

#### Scenario: Not configured
- **WHEN** the model id is missing
- **THEN** riddles come from the template and the start message names `BEDROCK_MODEL_ID`

### Requirement: The call sends only the brief's parts
The call SHALL go to the Bedrock Runtime Converse API of the configured region and model with the bearer token in the Authorization header. The request SHALL contain the instruction and the parts of the brief, and SHALL NOT contain the player's login, id or any other personal detail.

#### Scenario: Request content
- **WHEN** a riddle is requested for alice's brief
- **THEN** the request body holds the brief's parts and no login, id or token

### Requirement: The answer is checked
The riddle SHALL be the `riddle` field of a JSON answer, a string of 10 to 240 characters after control characters are removed, and SHALL NOT contain the text of any part of the brief (compared without regard to case). An answer that fails a check SHALL NOT be used.

#### Scenario: A riddle that gives the brief away
- **WHEN** the answer contains the product text
- **THEN** the template riddle is used instead

### Requirement: Bedrock failures never block a draw
A timeout (8 seconds), a network error, a non-success status, an unreadable answer or a failed check SHALL make the draw use the template riddle. The log SHALL say only the kind of failure.

#### Scenario: Outage
- **WHEN** Bedrock answers 503
- **THEN** the draw succeeds with the template riddle

### Requirement: The token stays secret
The bearer token SHALL NOT appear in any response, log line, error message, stored value or request body.

#### Scenario: A failing call
- **WHEN** Bedrock echoes the request headers in an error body
- **THEN** no response or log line holds the token
