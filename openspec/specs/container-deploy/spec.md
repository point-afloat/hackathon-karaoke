# container-deploy Specification

## Purpose

How the market server is run as a Docker image, so the operator only sets environment variables and a volume.

## Requirements

### Requirement: The repository builds a Docker image that runs the server
A `Dockerfile` at the repository root SHALL build an image that installs the dependencies from the lockfile, builds the viewer (so `apps/viewer/dist` exists), and starts the market server with `tsx` on Node 24. A `.dockerignore` SHALL keep `.env` files, `out/`, `node_modules`, `dist`, `.git` and `openspec/` out of the build context. The image SHALL run as a user that is not root.

#### Scenario: Building
- **WHEN** `docker build` runs at the repository root
- **THEN** it succeeds and the image has `apps/viewer/dist/viewer.js`

#### Scenario: Starting
- **WHEN** the container starts with no GitHub settings
- **THEN** the server listens on port 8080 on all interfaces and says that sign-in is off

#### Scenario: Not root
- **WHEN** the container runs
- **THEN** its process is not user 0

### Requirement: The image holds the files the server serves
The image SHALL contain `apps/hook/market-setup.py`, `apps/hook/market-hook.mjs`, `docs/rules.md` and the viewer's `assets`, at the paths the server finds them by, so the download route and the page work without a mounted repository.

#### Scenario: Files present
- **WHEN** the built image is inspected
- **THEN** each of those files exists at its path

### Requirement: The container is configured by environment and a volume
The image SHALL default `HOST` to `0.0.0.0`, `PORT` to `8080`, and `DAY_FILE`, `BRIEFS_DB`, `AVATARS_DB` and `TOMBOLA_DB` to files in `/data`, which SHALL be a volume the user of the image can write. Every other setting (`MARKET_PLAYERS`, the GitHub settings, `SESSION_SECRET`, `MARKET_TOKEN`, `ORGANIZER_GITHUB_USERS`, `DAY_START`, `RESUME`) SHALL be read from the environment at run time. No secret SHALL be in the image, an `ARG`, or an `ENV` of the `Dockerfile`.

#### Scenario: Data survives
- **WHEN** the container is replaced and `/data` is the same volume and `RESUME=1`
- **THEN** the day, the briefs, the elves and the tombola are still there

#### Scenario: No secret in the image
- **WHEN** the image's history and environment are read
- **THEN** no GitHub secret, session secret or market token is in them

### Requirement: The settings are documented
`apps/server/SIGN_IN.md` SHALL describe running the image: the port, the volume, and the environment variables above with what each does and which are required for sign-in.

#### Scenario: A new operator
- **WHEN** the operator reads `SIGN_IN.md`
- **THEN** they can start the container with the needed variables and a volume
