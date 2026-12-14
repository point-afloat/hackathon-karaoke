# Spec Delta

## ADDED Requirements

### Requirement: Scene data files are served
The server SHALL also serve `GET /assets/scene/<name>.json`, where `<name>` consists of letters, digits, `_` and `-`, with content type `application/json`. All other paths under `/assets` SHALL still answer 404.

#### Scenario: The atlas description
- **WHEN** `/assets/scene/sprites.json` is requested
- **THEN** the file is returned with `application/json`
