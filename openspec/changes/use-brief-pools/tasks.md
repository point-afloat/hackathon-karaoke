# Tasks

## 1. The pool file

- [x] 1.1 Save the pasted JSON as `apps/server/src/briefs/brief-pools.json` exactly as given, and add `pool.ts` with the types and `loadPool(path?)`, a hand-written check of every rule of the spec naming the field. Verify: `npx vitest run` in `apps/server` with tests for the real file and for each broken case; `npx tsc --noEmit` clean.
- [x] 1.2 Load it in `main.ts` (a broken file stops the start; the log line shows the pool version and day seed only, `BRIEF_SEED` optional) and document `BRIEF_SEED`, `BRIEF_REROLLS` and `FRESH_BRIEFS` in `.env.example`. Verify: a start with a broken copy shows the message and does not listen; a normal start logs the line.

## 2. The seeded draw

- [x] 2.1 `seed.ts` (a hash to a seeded random) and `drawPair(pool, held, seed, userId, roll)` with no duplicates against what others hold. Verify: tests for a fixed seed giving a fixed result, no duplicates among 8 players, the first entry used when everything is held, the current pair excluded on a re-roll.

## 3. Mistral calls

- [x] 3.1 `writeRiddle` (riddlePrompt, checks, generic fallback) and `freshBriefs` (freshPrompt, per entry checks) in `mistral.ts`/`stitch.ts`, each never throwing through `withFallback` style wrappers; the amendment call stays until task 4.2 switches the tombola (so every checkpoint compiles). Verify: tests for good answers, each failed check, status 503, junk, network error, key never in an output, a request that holds no login or constraint.

## 4. Routes and the store

- [x] 4.1 Store: column `rerolls` and table `fresh_briefs` added when missing; old rows unchanged. Routes: draw and `POST /api/brief/reroll` with the answer holding hosting rules and `rerollsLeft`; the pick and the insert in one synchronous step; fresh briefs loaded into the pool at the first draw. Remove `generator.json`, `generator.ts`, `draw.ts` ingredients and `stitch.ts` text parts that are no longer used. Sensitive (a stored data shape): stop after this task. Verify: tests for a draw on a fixed seed with fresh briefs off, two simultaneous draws without duplicates, a re-roll, the 409 after the limit, old-shape rows read back unchanged, other players never seeing a brief, and no brief text in the stream, the snapshot, `/api/riddles`, the day file or the console.
- [x] 4.2 Tombola amendments from `tombolaTwists`. Verify: the tombola tests pass with a test that no request goes to Mistral.

## 5. The viewer

- [x] 5.1 `briefs.ts` parses the three shapes and the panel shows title, tagline, constraint, hosting rules and a "Draw another (n left)" button that posts to the re-roll route and refreshes. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/viewer`, tests for each shape and the button states, then `npx tsc -p tsconfig.build.json`.

## 6. Docs and check

- [x] 6.1 Update `SIGN_IN.md` (pool file, variables, fresh briefs, re-rolls). Verify: the text matches the code.
- [x] 6.2 Sync the specs, run `openspec validate --specs`, and the tests and type checks of every package. Verify: all green.
