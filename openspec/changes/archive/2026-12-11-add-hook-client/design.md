# Design

## Context

The server (`apps/server/src/server.ts`, `hookEvents.ts`) takes `Authorization: Bearer <token>` and a JSON body of at most 8 KB with `event`, `player` and `session`, and rate limits calls. Claude Code runs a command hook with the event's JSON on standard input (it contains `hook_event_name` and `session_id`, among other fields) and takes the exit code and, for some events, the output into account. The token is printed by the server at start (`MARKET_TOKEN` sets it).

## Decisions

**1. One plain file.** `market-hook.mjs`, JavaScript with JSDoc types, no dependencies, so a player can copy one file. Node 18 has `fetch` and `AbortSignal.timeout`. The repo type-checks it (`checkJs`) and tests it with vitest. The functions (`readConfig`, `buildEvent`, `sendEvent`, `runHook`, `settingsSnippet`, `check`) are exported; the command line runs only when the file is the entry point.

**2. Only three fields leave.** `buildEvent` reads `hook_event_name` and `session_id` from the hook's JSON and nothing else. The session id is hashed with SHA-256 (first 32 hex characters), so the id never leaves the machine and the same session always gives the same value, which is what the server needs to map it to one elf.

**3. Silent and harmless.** In hook mode there is no output at all and the exit code is 0 whatever happens (bad input, no config, network error, 4xx or 5xx). A timeout of 1.5 seconds per attempt keeps tool calls from waiting. Redirects are refused (`redirect: "error"`).

**4. Retry only where it matters.** A lost `PostToolUse` costs nothing, so it is sent once. A lost `SessionStart` or `SessionEnd` leaves a missing or stuck elf, so these two retry up to twice on 429, waiting the `Retry-After` value capped at 2 seconds. Other failures are not retried.

**5. Configuration.** `readConfig(env, whoami)` needs `MARKET_URL` (http or https, parsed with `URL`) and `MARKET_TOKEN` (non-empty); otherwise it reports why and the hook does nothing. `MARKET_PLAYER` is trimmed and cut to 40 characters; it defaults to the OS user name.

**6. `setup` prints, never writes.** The merged settings file belongs to the player. `setup` prints an `env` block and the eight hooks, each `{ "hooks": [{ "type": "command", "command": "node \"<absolute path to the script>\"" }] }`. Paths with spaces are quoted.

**7. `check` talks.** It posts `Notification` (accepted and ignored by the sim) with the session `check` and reports the outcome in words. It says so when the URL is http and the host is not local, because the token would travel unencrypted.

## Risks / Trade-offs

- **The token is in the player's settings file.** It is a shared team token, as the server design already has it. The guide says so. A leaked token is limited by the rate limit and cannot do more than join and release elves.
- **A player can use any player name.** There is one token for the team, so the name is trusted. Accepted; the day is among colleagues.
- **Node must be installed.** Claude Code players normally have it; the guide says to run `node --version`.
