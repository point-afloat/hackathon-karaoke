# Spec Delta

## ADDED Requirements

### Requirement: The Bedrock call can write amendments
The same Bedrock call SHALL also be able to write an amendment for a brief, asked for as JSON with an `amendment` field. An amendment SHALL be a string of 10 to 300 characters after control characters are removed; unlike a riddle it MAY use the words of the brief, since only its owner reads it. Failures SHALL fall back to the handwritten list. The token rules of riddles apply unchanged.

#### Scenario: Amendment text
- **WHEN** Bedrock answers with a good amendment
- **THEN** it is used
