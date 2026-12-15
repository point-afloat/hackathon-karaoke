# brief-pools Specification

## Purpose

The pool file the briefs are drawn from, its checks at start, the seeded draw without duplicates, re-rolls and the optional fresh briefs.

## Requirements

### Requirement: One pool file holds the content
The server SHALL read `apps/server/src/briefs/brief-pools.json` at start. It SHALL hold a whole-number `version`, `hostingRules`, `constraints` and `tombolaTwists` (non-empty lists of non-blank texts), `briefs` (a non-empty list of objects with a unique non-blank `id`, a `title` and a `tagline`), a `riddlePrompt` containing `{title}` and `{tagline}`, and a `freshPrompt` containing `{n}` and `{examples}`.

#### Scenario: A complete file
- **WHEN** the file has every field
- **THEN** the server starts and logs only the day seed and the pool version about briefs

#### Scenario: A broken file
- **WHEN** a brief has no tagline or two briefs share an id
- **THEN** the server refuses to start and the message names the field

### Requirement: The draw is seeded and has no duplicates
A brief SHALL be one brief and one constraint of the pool, chosen from a seeded shuffle (seed from the day seed, the player and the roll number). A player SHALL NOT get a brief or a constraint that another player holds while any is free.

#### Scenario: Same seed, same draw
- **WHEN** the same day seed is used with fresh briefs off and the same players draw in the same order
- **THEN** every player gets the same brief and constraint as before

#### Scenario: Nobody shares
- **WHEN** four players draw
- **THEN** their four briefs differ and their four constraints differ

### Requirement: A player may draw again a few times
`POST /api/brief/reroll` SHALL give the signed-in player a new brief and constraint that no other player holds and that differ from their current ones, and SHALL put the old pair back. It SHALL be refused with status 409 after `BRIEF_REROLLS` re-rolls (default 3). The answer SHALL tell how many are left.

#### Scenario: A re-roll
- **WHEN** a player with a brief re-rolls
- **THEN** they hold a different brief and constraint and one fewer re-roll is left

#### Scenario: No re-roll left
- **WHEN** the player has used all re-rolls
- **THEN** the answer is 409 and the brief is unchanged

### Requirement: Fresh briefs are optional
Unless `FRESH_BRIEFS` is `0` and when Mistral is configured, the first draw SHALL ask Mistral for 15 more briefs with `freshPrompt`, giving 5 random briefs of the pool as examples. Each result SHALL be checked (a title of one to ten words, a tagline of one to fifteen words, not a title already in the pool) and the valid ones SHALL be added to the pool and kept across restarts. When the call fails or nothing passes, the curated pool SHALL be used.

#### Scenario: Fresh briefs off
- **WHEN** `FRESH_BRIEFS=0`
- **THEN** no call for briefs is made and only the curated briefs are drawn

#### Scenario: The call fails
- **WHEN** Mistral does not answer
- **THEN** the draw uses the curated pool and succeeds

### Requirement: The pool file holds the hint prompt and fallbacks
The pool file SHALL also hold `hintPrompt` (a text with `{title}` and `{tagline}`) and `hintFallbacks` (at least 5 texts of 3 to 40 words). A file without them, or with a prompt missing a placeholder, SHALL stop the start with a message that names the field.

#### Scenario: A missing placeholder
- **WHEN** `hintPrompt` has no `{tagline}`
- **THEN** the start stops naming `hintPrompt`
