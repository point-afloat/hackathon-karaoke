# Proposal

## Why

Players connect their own commits to the market with a personalised Python file. Today they must find the "Download souk-setup.py" link in a panel they may never open, so on the day some will be in the game without their commits counting. The natural moment is "I'm ready": every player presses it once, and from then on they wait. The game should hand them the file there.

The server is also about to run as a Docker image (on Sliplane), and there is no production Dockerfile: only the devcontainer one. The image must carry the files the server serves to players (`apps/hook/market-setup.py`, `market-hook.mjs`, `docs/rules.md`) and the built viewer, which is not in git (`dist` is ignored). Without it the download returns an error.

## What Changes

- **The download starts from the "I'm ready" click.** After the press is accepted, the page starts the download of `GET /hook/setup.py` (the file `souk-setup.py`, with the market's address, the team token and the player's login already in it), once per browser tab session, and never without a click. The waiting text then says the file was saved and how to run it (`python3 souk-setup.py`, Python 3.14 or newer, in a repository the player commits in). If the download cannot start, the same text shows the link instead of an error. The join guide keeps its download link.
- **A Docker image.** A root `Dockerfile` (Node 24; `pnpm install` from the lockfile; viewer built with `tsc -p tsconfig.build.json`; the server run from source with `tsx`) and a `.dockerignore`. The image holds the hook files and the rules file. Defaults: `HOST=0.0.0.0`, `PORT=8080`, and the day file and the three databases under `/data`, a volume. It runs as a non-root user. No secret is in the image or in a build argument: the GitHub settings, `SESSION_SECRET`, `MARKET_TOKEN` and the rest are runtime environment variables.
- **Docs.** `apps/server/SIGN_IN.md` gains a short section on running the image: the settings (`MARKET_PLAYERS`, the GitHub ones, `ORGANIZER_GITHUB_USERS`, `DAY_START`, `RESUME`), the volume, and the port.
- Python 3.14 or newer is the stated minimum of the setup file (the texts were already changed).

## Capabilities

### New Capabilities
- `setup-download`: when the page starts the download of the setup file, what it tells the player, and what protects the file.
- `container-deploy`: what the Docker image contains and how it is configured.

### Modified Capabilities
- None. The route and the file already exist; the older `add-tree-decorations` change mentions the join routes but does not own them.

## Impact

- Code: `apps/viewer` (`ready.ts`, `viewer.ts`: the press, the text), a new `Dockerfile` and `.dockerignore` at the repository root, `apps/server/SIGN_IN.md`. The server's route and the script are unchanged.
- Recording and replay: none. Nothing about the download is in the state, the frames or the day file.
- Privacy and secrets: the file holds the team token, so the route stays as it is (session only, same origin, `no-store`, rate limited). The image and the build must hold no secret; the viewer never logs the file. The download is one request per player and tab.

## Out of Scope

- Changing the Node join command or removing it.
- A real GitHub sign-in end-to-end test, and testing on Windows.
- Publishing the image to a registry, CI, and Sliplane's own configuration.
- Changing the setup script itself.
