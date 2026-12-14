# Tasks

Commands run from the named package folder. Use `npx tsc --noEmit` and `npx vitest run` (the `test` script is watch mode).

## 1. Events and effects (`packages/sim`)

- [x] 1.1 Add the event types (`stall_boost`, `weather`, `worker_treat`), `treatUntilTick` on the worker, and `cozy.ts` with the three builders. Verify: tests show every drawn value in its range over 1000 draws, a boost factor always above 1, a weather delta always positive, and the same rng giving the same event.
- [x] 1.2 Apply the events in `EventSystem` (boost adds a modifier, weather adds visitors, treat marks the worker; unknown stall or worker changes nothing). Verify: tests for each case, including the expiry tick of the modifier and the treat.
- [x] 1.3 Use the modifiers in `StallSystem.updateStalls` and remove inactive ones. Verify: tests show the 12-visitor example (8 and 4), shares still adding up to the visitors, a modifier active for exactly its duration and then removed, and a market without modifiers selling as before.
- [x] 1.4 Double the progress for a treated worker in `completeWork`/`makeWork`. Verify: tests show 4 ticks left becoming 2 and then finished, an untreated worker unchanged, an expired treat unchanged, and the existing worker tests still passing.
- [x] 1.5 Add the three producers with their chances, add them to `loop.ts` after the visitor producer, and add the `formatTick` lines. Verify: tests show the visitor events of seed 1729 over 200 ticks identical to before, the same seed giving the same cozy events twice, none without stalls or without workers, and over 3000 ticks each kind happening at about its chance (within a loose band).

## 2. Inputs and server

- [x] 2.1 Add the inputs `boost_stall`, `weather`, `treat_worker` and their `inputsToEvents` cases. Verify: tests show each input becoming its event after the producers' events with details in range, and a boost input leaving a modifier on the stall.
- [x] 2.2 Add the three debug actions to `parseDebugAction`. Verify: tests show each parsed, ids required and checked as UUIDs for boost and treat, and a server test shows 202 and the event in the next tick for each.

## 3. The viewer

- [x] 3.1 Narrate the three events with the reasons and kinds, and add the optional fields to the viewer's types. Verify: tests show a sentence for each reason and kind and nothing for an event with missing fields.
- [x] 3.2 Derive `boosted` and `treated` in `buildScene`, and draw the stars and the glow. Verify: tests show the flags true only while active, scrubbing back changing them, and no throw drawing boosted and treated things; `npx tsc -p tsconfig.build.json` leaves no sim path in `dist`.
- [x] 3.3 Add the three buttons to the test controls. Verify: tests show the presses becoming the right actions.
- [x] 3.4 Try it in headless Chrome: trigger each event with the buttons and look at the screenshot. Verify: the messages, the stars over a stall and the glow on an elf appear.

## 4. Check

- [x] 4.1 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim`, `packages/shared`, `apps/viewer`, `apps/server`, and `openspec validate add-cozy-events`. Verify: all succeed.

## Workflow follow-up

- Archive the change after review.
