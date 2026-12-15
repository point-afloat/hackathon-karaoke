## 1. Sim

- [x] 1.1 Add `HINT_PRICE` (4) and `HINT_MAX` (3), the `hints` field of the elf, the `buy_hint` input, the `hint_buy` event, `whyNoHint`, its validation in `inputsToEvents`, and its application (with the check again) in the event system; tests for each refusal, two in one tick, and an older state (`cd packages/sim && npx vitest run && npx tsc --noEmit`, all pass).

## 2. Pool file and hint writer

- [x] 2.1 Add `hintPrompt` and `hintFallbacks` to `brief-pools.json` (ten generic nudges) and to `loadPool` with their checks; tests for each broken case naming the field (`cd apps/server && npx vitest run src/briefs/pool`, passes).
- [x] 2.2 Add `writeHint` to the pool writer (Mistral from title and tagline only, check, trim, seeded fallback, log of the kind only) and a `hints` table with `saveHint`, `hintsOf(userId, briefId)` and `hintCount(userId)` in the store (added when missing); tests including what is sent to Mistral and every fallback case (`npx vitest run src/briefs`, passes).

## 3. Server route

- [x] 3.1 Add `POST /api/hint` and `GET /api/hint` (session, origin, type, rate limit, lock, checks, push, bounded wait, write, store, recovery of a paid hint) and the hints in the owner's brief view; wire them; tests for each answer, the lock, the recovery and that nothing but the owner gets a hint (`npx vitest run && npx tsc --noEmit`, pass).
- [x] 3.2 Extend the leak tests so that hint text is looked for in the stream, snapshot, day file, `/api/riddles` and the console (`npx vitest run src/briefs/leaks src/briefs/mistralLeaks`, pass).

## 4. Viewer

- [x] 4.1 Add the hint panel in the tent (offer, busy sign, reasons, the hint) and the hints in the brief panel, with the pure functions in a tested module; add the ticker line for `hint_buy` (`cd apps/viewer && npx vitest run && npx tsc -p tsconfig.build.json`, pass and rebuilds `dist`).

## 5. Close

- [x] 5.1 Update `SIGN_IN.md` (the new pool fields, the hint price and limit, privacy); sync the specs, run `openspec validate --specs`, and run all package tests and type checks (all pass).
- [x] 5.2 Ran a local server (temporary day file and briefs database, fast ticks, debug on): with no brief the route answered 409 no brief yet; after the draw an elf with coins bought three hints (coins 8 to 4 to 0, each about 65 ms, all three different fallbacks since there was no Mistral key), the fourth got 409 no hints left, GET /api/brief carried the 3 hints, and the day file held 3 hint_buy events and none of the hint texts. Mistral itself was not called.
