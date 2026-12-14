# Tasks

## 1. The data file

- [x] 1.1 Save the user's version 4 JSON as `apps/server/src/briefs/generator.json` exactly as given, and add `generator.ts` with the types and `loadGenerator(path?)` that validates the shape (every field and list, at least two different absurd constraints, all six template placeholders) and throws one error naming the field. Verify: `npx vitest run` in `apps/server` with tests for the real file passing and for each broken case (missing field, empty list, blank entry, one absurd constraint, missing placeholder) naming the field; `npx tsc --noEmit` clean.
- [x] 1.2 Load it in `main.ts` at start so a broken file stops the server with the message. Verify: start the server with a copy of the file that has no `{service}` (a test or a one-off run) and see the message and no listening; start with the real file and see the normal start.

## 2. The draw

- [x] 2.1 Add `drawIngredients(random, data)` to `draw.ts` (one service, item, verb, tech, two different absurd constraints; re-draw the second absurd until it differs). The old `drawBrief` and `parts.ts` stay until task 4.1 switches the routes, so every checkpoint still compiles; 4.1 deletes them. Verify: tests with an injected random source for the shape, for the re-draw when two draws are equal, and for every list entry being reachable; `npx tsc --noEmit` clean.

## 3. The stitched brief

- [x] 3.1 Add `stitch.ts`: the request (the file's `stitchPrompt` and the ingredients, no personal detail), `checkStitched` with every rule of the spec, and `templateBrief(ingredients, data)` (template sentence, plain title, question, drawn constraints, generic riddle chosen by a stable hash). Verify: tests for each check passing and failing (title seven words, problem one and four sentences, question not "How might we", two and four constraints, riddle 21 words, riddle naming the service, item or verb as a whole word but not as part of another word), for the template brief passing its own checks for every item and verb in the file, and for a request body that holds no login, id or key.
- [x] 3.2 Wire it: `mistral.ts` gets `createStitcher`, `riddleMaker.ts` gets `withTemplateFallback` (races the timeout, checks, and returns the template brief on any failure, never throwing). The old `withFallback`, `riddle.ts`, hint lookups and old maker stay until task 4.1 switches the routes (so every checkpoint compiles); 4.1 removes them. Verify: the Mistral tests updated (status 503, junk, network error, key echoed back give the template brief and no key in any output), `mistralLeaks.test.ts` still passing, and `npx vitest run` in `apps/server`.

## 4. Routes and the store

- [x] 4.1 Update `routes.ts` and `store.ts` and delete the old `drawBrief`, `parts.ts`, `riddle.ts`, `createMistralMaker`, `withFallback` and their tests, and use `withTemplateFallback(createStitcher(...))` in `main.ts`: draw ingredients, stitch, save the new shape with `kind: "problem"`; the owner's answer adds the hosting rules from the data file; old-shape rows are read and returned as stored and never fail; `/api/riddles` unchanged. Sensitive (a stored data shape): stop after this task. Verify: tests for a new draw (201 and the full answer), the same brief on a second draw, a database row in the old shape read back unchanged, another player never seeing it, and no part of a brief in the stream, the snapshot, `/api/riddles` or the console.
- [x] 4.2 Adapt the tombola amendment in `amendments.ts` to the new shape (ingredients, title, problem; no personal detail; list fallback unchanged; old-shape briefs still get a prompt). Verify: `amendments.test.ts` and `routes.test.ts` of the tombola pass with new tests for the request content and for an old-shape brief.

## 5. The viewer

- [x] 5.1 Update `apps/viewer/src/briefs.ts` and its panel in `viewer.ts`: parse both shapes, show title, problem, question, the three constraints and the hosting rules for the new one, the old lines for the old one, all with `textContent`. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/viewer`, tests for both shapes and for a malformed answer, then `npx tsc -p tsconfig.build.json`.

## 6. Docs and check

- [x] 6.1 Document the data file in `apps/server/SIGN_IN.md` (where it is, what it holds, how to change it, that a broken file stops the server) and a line about clearing `BRIEFS_DB` to give everyone the new kind of brief. Verify: the text matches the code and the spec.
- [x] 6.2 Sync the specs, run `openspec validate --specs`, and the tests and type checks of every package. Verify: all green.
