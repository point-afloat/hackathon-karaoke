# Tasks

Commands run from `packages/sim`. Use `npx tsc --noEmit` for types and `npx vitest run` for tests (the `test` script starts vitest in watch mode).

## 1. Formatting

- [x] 1.1 Add `shortId(id)` (first 4 characters) and `formatTick(record)` returning the summary line (tick, visitors, stock/max per stall, tasks with assigned count, workers with busy count) under `src/monitoring/`. Verify: unit tests check the exact summary line for a hand-built record, including a worker counted as busy and a task counted as assigned, and `npx vitest run` passes.
- [x] 1.2 Extend `formatTick` with the indented change lines (events, visitors old to new, stall stock old to new, tasks created, assigned and finished), and only the summary line when nothing changed. Verify: unit tests cover a tick with several changes, a quiet tick, and an instant event that is no longer in `next.SimEvents`, and `npx vitest run` passes.
- [x] 1.3 Add a test that ids appear shortened in the output (`076a7bf2-b19f-4197-9fc8-8f9587ff670a` shown as `076a`). Verify: the test passes in `npx vitest run`.

## 2. Recorder

- [x] 2.1 Implement `ConsoleMonitor` as a `SimRecorder` that writes every line of `formatTick` through an injected `write(line)` function, defaulting to `console.log`. Verify: a test with a captured `write` over a 3-tick `runSim` shows three summary lines for ticks 1, 2, 3 in order, and a second test shows that without a custom `write` the lines reach `console.log` (spy).
- [x] 2.2 Add tests that the monitor does not influence the run: states are equal with and without it, and a `structuredClone` of each tick record taken before printing equals the record afterwards. Verify: the tests pass in `npx vitest run`.

## 3. Wiring

- [x] 3.1 Remove `console.log("Change of Visitors")` from `VisitorChangeProducer`. Verify: `grep -rn "Change of Visitors" src` finds nothing and `npx vitest run` still passes.
- [x] 3.2 Register `ConsoleMonitor` next to `MemoryRecorder` in `main.ts`. Verify: `node --import tsx src/main.ts` prints 20 summary lines followed by the existing one-line summary, and exits 0.

## 4. Integration

- [x] 4.1 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim` and `packages/shared`, and `openspec validate add-console-monitor` from the repo root. Verify: all succeed with no errors.

## Workflow follow-up

- Archive the change after review.
