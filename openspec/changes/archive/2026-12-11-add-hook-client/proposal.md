# Proposal

## Why

The server already accepts hook events (`POST /api/event`), but nothing sends them. Each player's Claude Code session has to turn into an elf in the market: a session that starts joins, a session that ends is released. The players need one small thing to install and a guide that fits on one page.

## What Changes

- A new package `apps/hook` with `market-hook.mjs`: a single file without dependencies (Node 18 or newer) that Claude Code runs as a command hook. It reads the hook's JSON from standard input and posts `{ event, player, session }` to `POST /api/event` with the bearer token.
- Privacy by construction: only the event name, the player name and a SHA-256 hash of the session id leave the machine. Prompts, tool names, file paths and the transcript are never read into the request. The server sees the hash, not the id.
- It never disturbs Claude: it prints nothing (the output of some hooks is fed to the model), always exits 0, gives up after 1.5 seconds per call and does not follow redirects (the token must not travel to another address). `SessionStart` and `SessionEnd` retry up to twice when the server answers 429, waiting `Retry-After` (at most 2 seconds).
- Configuration by environment variables: `MARKET_URL`, `MARKET_TOKEN`, `MARKET_PLAYER` (default: the operating-system user name, at most 40 characters). Without a valid URL or token it does nothing.
- `node market-hook.mjs setup --url … --token … [--player …]` prints the JSON to merge into `~/.claude/settings.json` (an `env` block and the eight hooks). It does not write any file.
- `node market-hook.mjs check` sends a harmless `Notification` event and says in plain words whether it worked (accepted, wrong token, rate limited, unreachable), warning when the URL is plain http to a non-local host. It never prints the token.
- `apps/hook/README.md`: the run guide for players (install, what is sent and what is not, check, troubleshooting) and a short part for the organizer (token, https, one token for the team).

## Capabilities

### New Capabilities
- `hook-client`: the script, its configuration, its privacy and failure behaviour, `setup` and `check`.

## Impact

- Code: new `apps/hook/` (`market-hook.mjs`, tests, `README.md`, `package.json`, `tsconfig.json`).
- No change to the server, the sim, the day file or replay: the events are the ones the server already accepts, and what is recorded per tick does not change.

## Out of Scope

- Writing or merging the player's settings file (the snippet is printed), serving the script from the server, packaging or publishing it.
- New effects for events other than `SessionStart` and `SessionEnd` (the server still accepts and ignores them).
- Cleaning up elves whose session never sent `SessionEnd` (a crash or killed terminal).
- Per-player tokens or linking the player name to the GitHub login.
