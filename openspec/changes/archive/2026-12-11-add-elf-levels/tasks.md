# Tasks

Commands run from the named package folder. Use `npx tsc --noEmit` and `npx vitest run` (the `test` script is watch mode).

## 1. The sim (`packages/sim`)

- [x] 1.1 Add `types/level.ts` (`LEVEL_THRESHOLDS`, `levelFor`) and the optional `refills` and `level` on `WorkerElf`. Verify: tests show the levels for 0, 7, 8, 24, 25 and 400 refills, a missing count treated as 0, and the level never above 3.
- [x] 1.2 Credit finished refills to their elf in `WorkerSystem.makeWork`, before leavers are removed, and return the level-ups. Verify: tests show a count rising by one per finished refill, only the assignee credited, the level rising exactly at 8 and 25, no level-up in between, a leaver credited, and the existing worker tests passing.
- [x] 1.3 Add the `worker_level_up` event, make `nextSimState` list it in the tick's events after the others without putting it in the state's `SimEvents`, and add the `formatTick` line. Verify: tests show the event with the elf and level on the tick of the eighth refill, no event on the ninth, the event not in the state, a market without finished refills identical to before over 50 ticks, and level 3 and level 1 elves finishing the same task in the same number of ticks.

## 2. The viewer (`apps/viewer`)

- [x] 2.1 Read the level: optional `level` in the viewer's types, `level` in `tickView` (default 1) and the scene model, `L2`/`L3` in the worker list, and the level-up narration. Verify: tests show the default, the level passed through, and the sentence for levels 2 and 3 and nothing for an event without details.
- [x] 2.2 Draw the badge in `drawWorker`. Verify: tests show no badge at level 1, a silver badge at 2, a gold badge with a sparkle at 3, and no throw for any status; `npx tsc -p tsconfig.build.json` leaves no sim path in `dist`.
- [x] 2.3 Try it for real in headless Chrome: run with a fast tick and several low stalls so an elf reaches level 2, and look at the screenshot. Verify: the badge, the message and the list entry appear.

## 3. Check

- [x] 3.1 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim`, `packages/shared`, `apps/viewer`, `apps/server`, and `openspec validate add-elf-levels`. Verify: all succeed.

## Workflow follow-up

- Archive the change after review.
