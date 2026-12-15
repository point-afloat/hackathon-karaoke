## 1. The sim

- [x] 1.1 Add `SimState.stripes`, the input `find_stripes`, the event `stripes_found`, the treat reason `stripes_found` (300 ticks, a constant), their conversion in `inputsToEvents`, their effect in `EventSystem` (once only) and the `formatTick` line. Verify: `npx vitest run` and `npx tsc --noEmit` in `packages/sim` pass, with tests for the first find with a treat, a second find and two in one tick, a finder without an elf, and an old state.

## 2. The server

- [x] 2.1 Add `POST /api/stripes` (session, same-origin, per-player rate limit, 202) that queues `find_stripes` for the player's elf, and the debug action `stripes`. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/server` pass, with tests for 202 and the queued input, 401, 403 and 429.

## 3. The viewer

- [x] 3.1 Read `stripes` in `recording.ts`, `view.ts` and `sceneModel.ts`, hide his figure once found, and add the click (his box plus the margin, behind back, tent and stalls) that posts once. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/viewer` pass, with tests for hit, miss, signed out, and the figure hidden once found.
- [x] 3.2 Add the effect (red circle, sparkles, hop, walk to the gate) in a new `stripesFound.ts` and `draw.ts`, wire it in `viewer.ts` from the first frame that shows `stripes`, and add the narration line "<name> found Waldo!" in `narrate.ts` and a "Find him" test control. Verify: tests that the effect lasts about 4 seconds and is a pure function of the clock, the line with and without a known name, then screenshots at the click, in the middle and at the end.

## 4. Check

- [x] 4.1 Sync the specs, run all packages and `openspec validate --specs`, and try the whole find on a test server with two players clicking. Verify: all green, only one find counts, and the finder's elf glows for five minutes.
