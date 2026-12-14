# Tasks

Commands from `apps/hook`: `npx tsc --noEmit`, `npx vitest run`. The user asked not to be asked between tasks; stop only for a contradiction with the specs, an unexpected failure, or real secrets. Never read `.env` files or print tokens.

## 1. The script's core

- [x] 1.1 Create `apps/hook` (`package.json`, `tsconfig.json` with `allowJs` and `checkJs`) and `market-hook.mjs` with `readConfig`, `buildEvent` and `sendEvent` (timeout, no redirects, retry on 429 for start and end). Verify: tests show config parsing (missing, bad URL, long name, default name), a body with exactly three keys and a hashed session, unknown events dropped, the retry rules with an injected fetch and sleep, and a hung server giving up.

## 2. Hook mode, setup and check

- [x] 2.1 Add the command line: hook mode (silent, exit 0), `setup` and `check`. Verify: tests show no output and exit 0 in every failure case, valid setup JSON with eight hooks and no file written, check settings from flags, check messages for 202, 401, 429 and unreachable, an http warning, and no token in any output.
- [x] 2.2 Run the real script against a real market server on a free port: a `SessionStart` through stdin makes a worker join and a `SessionEnd` releases it. Verify: the snapshot shows the worker appear and go; the server is stopped afterwards.

## 3. The guide and the check

- [x] 3.1 Write `apps/hook/README.md`. Verify: it covers install, the privacy promise, `check`, troubleshooting and the organizer part, and contains no token.
- [x] 3.2 Run `npx tsc --noEmit` and `npx vitest run` in all packages and `openspec validate add-hook-client`. Verify: all succeed.
