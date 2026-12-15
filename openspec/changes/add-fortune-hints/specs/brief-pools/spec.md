## ADDED Requirements

### Requirement: The pool file holds the hint prompt and fallbacks
The pool file SHALL also hold `hintPrompt` (a text with `{title}` and `{tagline}`) and `hintFallbacks` (at least 5 texts of 3 to 40 words). A file without them, or with a prompt missing a placeholder, SHALL stop the start with a message that names the field.

#### Scenario: A missing placeholder
- **WHEN** `hintPrompt` has no `{tagline}`
- **THEN** the start stops naming `hintPrompt`
