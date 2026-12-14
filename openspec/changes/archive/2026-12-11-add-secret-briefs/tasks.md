# Tasks

Commands run from `apps/server` (and `apps/viewer` where named): `npx tsc --noEmit`, `npx vitest run`. The user asked not to be asked between tasks; stop only for a contradiction with the specs, an unexpected failure, or real secrets. Never read `.env` files.

## 1. Parts, drawing and riddles

- [x] 1.1 Add `briefs/parts.ts` (handwritten lists: at least 8 products, 6 audiences, 8 twists, 12 articles; products and twists with hint lines) and `briefs/draw.ts` (`drawBrief(random)`, `secureRandom()` on `crypto.randomInt`). Verify: tests show the shape (2 or 3 distinct articles), that every list entry is reachable, determinism for an injected sequence, and that `secureRandom` stays in [0,1).
- [x] 1.2 Add `briefs/riddle.ts` (`riddleFor(brief)`, stable per brief). Verify: tests show the same brief gives the same riddle and that no part text appears in the riddle for every product and twist combination.

## 2. Storage

- [x] 2.1 Add `briefs/store.ts` with the `BriefStore` interface and the SQLite implementation (creates directories and the table; `save` is insert-or-ignore and returns the stored row). Verify: tests with `:memory:` and a temp file show get/save/riddles, the first draw winning on a second save, and a brief surviving a reopen of the file.

## 3. Routes

- [x] 3.1 Add `briefs/routes.ts` (`GET/POST /api/brief`, `GET /api/riddles`) and wire it into `server.ts` when sign-in is on, with `BRIEFS_DB` in `main.ts`. Verify: tests show 401 without a session, 404 before drawing, 201 then 200 with the same brief, player B never seeing A's brief, foreign Origin 403, no-store header, 404 for all routes when sign-in is off, and riddles listing only login and riddle.
- [x] 3.2 Prove no leak: a test draws briefs for two players and checks that no part text appears in the stream, the snapshot, the riddles, the day file or the console. Verify: the test passes.

## 4. The viewer

- [x] 4.1 Add `briefs.ts` (state loading, view model) and the panel in `index.html` and `viewer.ts`. Verify: tests show the states (not offered, can draw, has brief, riddle list) and that text is never put in as markup; `npx tsc -p tsconfig.build.json` succeeds.

## 5. Check

- [x] 5.1 Run `npx tsc --noEmit` and `npx vitest run` in all four packages and `openspec validate add-secret-briefs`. Verify: all succeed.
- [x] 5.2 Add a short note to `apps/server/SIGN_IN.md` (or a new `BRIEFS.md`) with `BRIEFS_DB`, where the file lives and that the organizer can read it. Verify: it names the variable and contains no secret.

## Workflow follow-up

- Archive the change after review.
