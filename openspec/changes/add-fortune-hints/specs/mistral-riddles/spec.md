## ADDED Requirements

### Requirement: Mistral writes hints with a fallback
When Mistral is configured, a hint SHALL be written by it from the title and tagline of the brief, with a short answer limit. The text SHALL be checked (not blank, at most 40 words) and trimmed. A timeout, a network error, an unreadable answer or a failed check SHALL use a curated fallback instead, and SHALL never stop the hint from being delivered. The log SHALL name only the kind of result, never the text.

#### Scenario: A long answer
- **WHEN** Mistral answers with 80 words
- **THEN** a fallback hint is delivered instead
