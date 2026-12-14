# Tasks

Commands run from `apps/server` (and `apps/viewer` where named). Use `npx tsc --noEmit` and `npx vitest run` (the `test` script is watch mode). This change is about authentication and secrets: **stop after every task** for review, and never read `.env` files or print secret values.

## 1. Configuration and sessions

- [x] 1.1 Add `auth/config.ts` with `loadAuthConfig(env)`: all five settings required, the session secret at least 32 characters, the allowlist parsed to lowercase logins, the public address without a trailing slash, and the list of missing names when disabled. Verify: tests show enabled with everything set, disabled with each one missing in turn, disabled with a short session secret, the allowlist trimmed and lowercased, and no value in the missing list.
- [x] 1.2 Add `auth/session.ts`: sign and verify the cookie, with the shape, signature and expiry checks, and the cookie header builders (flags, Secure by address). Verify: tests show a round trip, one changed character rejected, a cookie signed with another secret rejected, an expired one rejected, a garbage one rejected, the 12-hour expiry, and the flags for http and https.

## 2. The flow

- [x] 2.1 Add `auth/github.ts`: the code exchange and the profile fetch against an injected `fetch`, returning only id, login and a checked avatar address, and treating every failure shape as an error that carries no secret. Verify: tests with a fake GitHub show the success path, a refused code, a response without an id or login, a network error, a non-https or foreign avatar address left out, and the access token never returned.
- [x] 2.2 Add `auth/routes.ts`: login with the state cookie, the callback with the state check, the allowlist and the session, logout, and `/api/me`. Wire it into `server.ts` only when enabled (404 otherwise). Verify: tests show the full happy path against the fake GitHub, a forged and a missing state (400, no exchange), a stranger (403, no cookie), case-insensitive allowlist, 404 when disabled, me with and without a session, logout clearing the cookie, and the hook endpoint and stream unchanged.
- [x] 2.3 Prove that nothing leaks: a test runs a failing exchange and a successful sign-in with recognisable secret values and checks that no response body, header, redirect or console line contains them (except the session cookie, which holds no secret). Verify: the test passes.
- [x] 2.4 Wire the settings in `main.ts`: read the five variables, print whether sign-in is on, and name what is missing when it is off, never a value. Verify: `npx tsc --noEmit`, and a real run without the variables printing the off message and `/auth/login` answering 404.

## 3. The viewer

- [x] 3.1 Add `me.ts` and the control in the page: ask `/api/me`, show the link or the avatar, login and sign-out; show nothing when the server has no sign-in. Verify: tests show the three states (no sign-in, signed out, signed in), the avatar used only as an https address, and `npx tsc -p tsconfig.build.json` leaving no sim path in `dist`.

## 4. Check

- [x] 4.1 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim`, `packages/shared`, `apps/viewer`, `apps/server`, and `openspec validate add-github-sign-in`. Verify: all succeed.
- [x] 4.2 Write the short setup note for the user (the OAuth app to register, the five variables, how to test once), as a section of the change's design or a doc under `apps/server`. Verify: it names every variable and URL and contains no secret.

## Workflow follow-up

- Archive the change after review.
