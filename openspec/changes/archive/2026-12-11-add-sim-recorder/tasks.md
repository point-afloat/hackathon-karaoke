# Tasks

Commands run from `packages/sim`. Use `npx vitest run` for tests (the `test` script starts vitest in watch mode) and `pnpm typecheck` for types.

## 1. Tick record

- [x] 1.1 Replace `types/simstep.ts` with a `TickRecord` type (`tick`, `prev`, `next`, `events`, `createdTasks`, `finishedTasks`) and remove `SimStep`. Verify: `pnpm typecheck` passes and `grep -rn SimStep src` finds nothing.
- [x] 1.2 Change `nextSimState` to return `{ state, record }`, building the record from the values it already computes (`events`, `tasks`, `work.finished`), with `tick` equal to `next.tick`. Verify: new tests in `loop.test.ts` cover "tick with activity" (scan a seeded run for a tick that has an event) and "tick without activity" (empty lists), and `npx vitest run` passes.
- [x] 1.3 Add a test that an instant event appears in `record.events` while the returned `state.SimEvents` no longer contains it. Verify: the test passes in `npx vitest run`.
- [x] 1.4 Extend the existing "does not mutate the previous state" test to also assert that `record.prev` is the same object as the input and equals its snapshot. Verify: the test passes in `npx vitest run`.
- [x] 1.5 Update the callers (`main.ts` and the `run` helper in `loop.test.ts`) to read `.state`. Verify: `pnpm typecheck` passes and the four existing tests still pass.

## 2. Recorder interface and runner

- [x] 2.1 Add `SimRecorder` (optional `onStart(meta, initialState)`, `onTick(record)`, `onEnd()`) and `RunMeta` (`seed`, `schemaVersion`) with a `SCHEMA_VERSION` constant under `src/recording/`. Verify: `pnpm typecheck` passes.
- [x] 2.2 Implement `runSim({ seed, ticks, recorders, onRecorderError })` that creates the initial state, calls `onStart`, advances `ticks` times calling `onTick` on every recorder in registration order, then calls `onEnd`. Verify: a test with two fake recorders over a 3-tick run shows each got one start, records for ticks 1, 2, 3 in order, and one end.
- [ ] 2.3 Wrap every recorder call in try/catch and report failures through `onRecorderError` (default `console.error`, naming the recorder's index). Verify: a test where one recorder throws in `onTick` shows the error was reported, the other recorder still received that record, and all ticks ran.
- [ ] 2.4 Add a test that the sequence of states is identical with zero recorders and with one recorder. Verify: the test passes in `npx vitest run`.

## 3. In-memory recorder

- [ ] 3.1 Implement `MemoryRecorder` keeping `initialState` and `frames` (`tick`, `state`, `events`, `createdTasks`, `finishedTasks`) taken from each record, without copying. Verify: a test over a 3-tick run shows the initial state plus frames for ticks 1, 2, 3 in order.
- [ ] 3.2 Add a test that an earlier frame is unchanged after the run continues (compare against a `structuredClone` taken when it was recorded). Verify: the test passes in `npx vitest run`.
- [x] 3.3 Change `main.ts` to call `runSim` with a `MemoryRecorder` and print a one-line summary (number of frames, number of events, final visitors) instead of every state. Verify: `node --import tsx src/main.ts` prints the summary and exits 0.

## 4. Integration

- [x] 4.1 Run the whole check: `pnpm typecheck`, `npx vitest run` and `openspec validate add-sim-recorder` from the repo root. Verify: all three succeed with no errors.

## Workflow follow-up

- Archive the change after review.
