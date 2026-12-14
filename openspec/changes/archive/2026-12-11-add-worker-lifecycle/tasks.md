# Tasks

Commands run from `packages/sim`. Use `npx tsc --noEmit` for types and `npx vitest run` for tests (the `test` script starts vitest in watch mode).

## 1. Events and worker state

- [x] 1.1 Turn `SimEvent` into a union (`visitor_change` with `delta`, `worker_join` and `worker_release` with `workerId`, sharing `id` and `expiresAtTick`), add an optional `releasing` flag to `WorkerElf`, and update the readers of `event.delta`: the event line in `formatTick` prints the visitor value for `visitor_change` and `worker <id>` for worker events. Verify: `npx tsc --noEmit` passes, all existing tests pass, and a new `formatTick` test shows an `event worker_join <id> worker <id>` line with no visitor value.
- [x] 1.2 Handle `worker_join` and `worker_release` in `applyEvents`: join adds `{ id }` unless the id exists; release sets `releasing: true` on that worker and ignores an unknown id; both are idempotent. Verify: unit tests cover a new join, a duplicate join leaving the existing worker unchanged, a release marking the worker, a release of an unknown id changing nothing, and `npx vitest run` passes.

## 2. Leaving and assignment

- [x] 2.1 Change `WorkerSystem.makeWork` to remove releasing workers that have no running task after the countdown, to skip releasing workers when assigning, and to return the worker list next to `tasks` and `finished`; make `loop.ts` store that list. Verify: unit tests show an idle releasing worker removed in the same pass, a busy releasing worker kept until its task finishes and removed in that pass, a releasing worker not given an open task, and a worker that just joined given an open task; the existing tests still pass.
- [x] 2.2 Add a `nextSimState` test on a hand-built state with a busy releasing worker whose task has two ticks left. Verify: the worker is still in the state after tick 1, and in the tick the task finishes the worker is gone and the stall is back at full stock.

## 3. Inputs

- [x] 3.1 Add `SimInput` (`worker_join`, `worker_release`, each with `workerId`) and `InputQueue` with `push` and `drain` under `src/input/`. Verify: tests show the order is kept, `drain` empties the queue, and an empty queue returns nothing.
- [x] 3.2 Add `inputsToEvents(inputs, rng)` and an optional `inputs` argument to `nextSimState` that applies the input events after the producers' events in that tick. Verify: tests show a join input listed in `record.events` after the producers' events and applied in that tick, `nextSimState(state)` equal to `nextSimState(state, [])` over 50 ticks, and the same seed with the same inputs giving equal states.
- [x] 3.3 Add `inputs?: (tick: number) => SimInput[]` to `runSim`, called once at the start of every tick with the number of that tick. Verify: tests show the function called with 1, 2, 3 for a three-tick run, an input pushed from a recorder during tick 3 applied in tick 4 only, a run without the option unchanged, and a memory-recorded frame listing the join event of its tick.

## 4. Monitor and wiring

- [x] 4.1 Make `formatTick` print `worker <id> joined` and `worker <id> left` from comparing the workers of `prev` and `next`, after the stall lines and before the task lines. Verify: unit tests cover a join, a leave, both in one tick, and a quiet tick that still prints only the summary line.
- [x] 4.2 Add a script to `main.ts`: a second worker joins at tick 5 and the first worker is released at tick 12, with ids from `randomUUID()`. Verify: `node --import tsx src/main.ts` prints a `joined` line in tick 5, a `left` line once the released worker's task has finished, and exits 0.

## 5. Integration

- [x] 5.1 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim` and `packages/shared`, and `openspec validate add-worker-lifecycle` from the repo root. Verify: all succeed with no errors.

## Workflow follow-up

- Archive the change after review.
