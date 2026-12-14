# brief-generator-data Specification

## Purpose

The data file that describes how a brief is drawn and written, and the check that stops the server when the file is broken.

## Requirements

### Requirement: One data file describes the generator
The server SHALL read `apps/server/src/briefs/generator.json` at start. The file SHALL hold: a `version`, a `drawRule` text, `hostingRules` (a list of texts), a `template` text, a `stitchPrompt` text, the lists `services`, `items` and `verbs`, and `constraints` with the lists `tech` and `absurd`.

#### Scenario: A complete file
- **WHEN** the file has every field
- **THEN** the server starts and draws from its lists

### Requirement: A broken file stops the server
The server SHALL refuse to start, with a message naming the field, when a field is missing or of the wrong type, when a list is empty or holds a non-text or blank entry, when `constraints.absurd` has fewer than two different entries, or when `template` lacks any of `{verb}`, `{item}`, `{service}`, `{tech}`, `{absurd1}` and `{absurd2}`.

#### Scenario: One absurd constraint
- **WHEN** `constraints.absurd` holds a single entry
- **THEN** the server does not start and the message names `constraints.absurd`

#### Scenario: A missing placeholder
- **WHEN** the template has no `{service}`
- **THEN** the server does not start and the message names `template`

### Requirement: Hosting rules are shown, not stored
The `hostingRules` SHALL be shown to a player with their brief, taken from the file at the time the brief is read and not stored with the brief.

#### Scenario: A rule is changed
- **WHEN** a rule in the file changes and the server restarts
- **THEN** a player who drew earlier sees the changed rule
