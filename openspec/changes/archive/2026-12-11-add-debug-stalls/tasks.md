# Tasks

Commands run from the named package folder. Use `npx tsc --noEmit` and `npx vitest run` (the `test` script is watch mode).

## 1. The sim (`packages/sim`)

- [x] 1.1 Add `types/testStall.ts` with the constants, use it in `createInitialState`, add the input `add_stall`, the event `stall_add`, the `inputsToEvents` case, the `EventSystem` case and the `formatTick` line. Verify: tests show the initial stall unchanged for seeds 1 and 1729, the input becoming its event after the producers' events, a full stall added by default, the stock clamped to 0..max, the low stall getting a refill task and a worker in the next tick, and a tick without the input unchanged.

## 2. The server (`apps/server`)

- [x] 2.1 Add the `add_stall` action with its optional `stock` to `parseDebugAction`. Verify: tests show the action with and without stock, and rejection of a fractional, negative, over-maximum or string stock; a server test shows 202 and the `stall_add` event with one more stall in the next tick.

## 3. The viewer (`apps/viewer`)

- [x] 3.1 Add `stall_add` to `narrate`, the two buttons to the panel, and the press kinds to `debugPanel.ts`. Verify: tests show the narration, the two presses becoming `add_stall` with and without stock, and the build with no sim path in `dist`.
- [x] 3.2 Try it for real in headless Chrome: add two low stalls with the buttons and look at the screenshot. Verify: more stalls on the plaza, several refill tasks in the same tick, and several elves walking to different stalls.

## 4. Check

- [x] 4.1 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim`, `packages/shared`, `apps/viewer`, `apps/server`, and `openspec validate add-debug-stalls`. Verify: all succeed.

## Workflow follow-up

- Archive the change after review.
