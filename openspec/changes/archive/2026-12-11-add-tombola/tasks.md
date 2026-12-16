# Tasks

Commands from `apps/server` (and `apps/viewer`): `npx tsc --noEmit`, `npx vitest run`. The user asked not to be asked between tasks; stop only for a contradiction with the specs, an unexpected failure, or real secrets. Never read `.env` files or print tokens.

## 1. The pure core

- [x] 1.1 Add `tombola/card.ts` (`makeCard`) and `tombola/tiers.ts` (`reachedAt`, `decideAwards`). Verify: tests show 15 distinct numbers in 3 rows of 5 within 1..90 for many random cards, each tier reached at the right draw, earliest card winning, the lower id winning a tie, a tier won once, and a late card winning at creation.

## 2. Storage

- [x] 2.1 Add `tombola/store.ts` (draws, cards, awards, with `awards.tier` unique, `busy_timeout`). Verify: tests with `:memory:` and a temp file show draws in order and unique, card kept, an award written once per tier, and persistence across reopen.

## 3. Amendments

- [x] 3.1 Refactor `briefs/bedrock.ts` so `createBedrockMaker` uses a shared `askClaude(config, fetch, { system, user })`, and add `tombola/amendments.ts` (list of at least 10, `makeAmendmentMaker`). Verify: the existing Bedrock tests still pass; new tests show the amendment taken from a clean answer, a too short or too long one refused, a failing Bedrock giving a list entry, and no token in any output.

## 4. Routes

- [x] 4.1 Add `tombola/routes.ts` (`GET /api/tombola`, `GET /api/tombola/public`, `POST /api/tombola/draw`) with the mutex, wire it in `server.ts` and `main.ts` (`TOMBOLA_DB`, `ORGANIZER_GITHUB_USERS`, start lines naming what is missing). Verify: tests show 401 without a session, 403 for a non-organizer and a foreign origin, a draw giving a new number each time, 409 after 90, concurrent draws giving distinct numbers, a stable card, the first ambo winner getting an amendment only they can read, 404 when sign-in is off, no-store headers.
- [x] 4.2 Prove no leak: a test checks that no amendment text and no card appears in the public view, the stream, the snapshot, the day file or the console. Verify: the test passes.

## 5. The viewer

- [x] 5.1 Add `tombola.ts` (state, parsing, view model) and the panel in `index.html` and `viewer.ts` with the 5-second refresh and the organizer button. Verify: tests show off/public/player/organizer states, marked numbers, parsing of bad shapes, and the build succeeds.

## 6. Check

- [x] 6.1 Run `npx tsc --noEmit` and `npx vitest run` in all four packages and `openspec validate add-tombola`. Verify: all succeed.
- [x] 6.2 Add the settings and the rules (tiers, cards, the ambo amendment) to `apps/server/SIGN_IN.md`. Verify: it names the variables and contains no secret.

## Workflow follow-up

- Archive the change after review.
