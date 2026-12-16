# Spec Delta

## ADDED Requirements

### Requirement: Scene images are served
The server SHALL serve `GET /assets/scene/<name>.png`, where `<name>` consists of letters, digits, `_` and `-`, from the viewer's `assets/scene` folder with content type `image/png`. Any other path under `/assets` SHALL answer 404.

#### Scenario: The background
- **WHEN** `/assets/scene/background.png` is requested
- **THEN** the image is returned with `image/png`

#### Scenario: Other paths
- **WHEN** a path with `..`, another extension or another folder is requested
- **THEN** the answer is 404 and nothing outside the folder is read
