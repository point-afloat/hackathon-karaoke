# Tasks

Commands run from `packages/sim`. Use `npx tsc --noEmit` for types and `npx vitest run` for tests (the `test` script starts vitest in watch mode).

## 1. Shared pieces

- [x] 1.1 Move `Frame` and a new `toFrame(record)` into `src/recording/Frame.ts`; `MemoryRecorder` uses them and re-exports `Frame`. Verify: `npx tsc --noEmit` passes, all existing tests pass unchanged, and a new test shows `toFrame` copies tick, state after, events, created and finished tasks from a record.
- [x] 1.2 Move the "call a hook on every recorder, isolate failures" helper out of `runSim` into `src/recording/notifyRecorders.ts` and use it in `runSim`. Verify: the existing `runSim` tests pass unchanged, and a new test shows a throwing recorder is reported with its index and hook while the others still get the call, and a throwing error handler does not stop the loop.

## 2. The live runner

- [x] 2.1 Add `runLive` in `src/live/runLive.ts` with the injectable timer and clock: start, `onStart`, ticks at the interval (first tick one interval after the start), records handed to recorders, and a handle with `state()` and `tick()`. Verify: tests with a fake timer show 3 ticks after 3500 ms of a 1000 ms interval, `onStart` once before the first record, `tick()` and `state()` at 0 before the first tick and equal to the latest record afterwards.
- [x] 2.2 Add `stop()`. Verify: tests show no tick after `stop()`, `onEnd` once on every recorder when `stop()` is called twice, no pending timer left, and a stop called from a recorder during tick 2 lets tick 2 finish, runs no tick 3 and calls `onEnd` once.
- [x] 2.3 Add the timing rules. Verify: tests with a fake clock show the next delay is the interval minus the tick's duration, zero when the tick took longer than the interval, and that a timer firing 10 seconds late gives exactly one tick followed by a schedule one interval later (no burst).
- [x] 2.4 Add the `inputs(tick)` source and the error rules (`onRecorderError`, `onError` with `where`). Verify: tests show the source called with 1, 2, 3, a join pushed to a queue between ticks 2 and 3 applied in tick 3 only, a throwing source giving a tick without inputs plus one `onError` call with `where: "inputs"` and the run continuing, a throwing recorder not stopping the others, and a throwing tick stopping the run with `onEnd` once and `where: "tick"`.
- [x] 2.5 Show a live run matches a batch run: a test runs 10 live ticks with a fake timer and a join at tick 3, and `runSim` with the same seed and inputs. Verify: the final states are equal; plus one test with the default real timers and a 5 ms interval that records 3 ticks and stops.

## 3. The lines recording

- [x] 3.1 Add the pure `serializeHeader`, `serializeFrame` and `parseJsonLines(text)` in `src/recording/JsonLines.ts`. Verify: tests show a header and 3 frames parse to a recording with those fields, a half-written last line is ignored, a bad middle line throws, a missing header throws, and an empty text throws.
- [x] 3.2 Add `JsonLinesRecorder(path)`: header in `onStart` (creating directories, replacing a file), one appended line per finished tick. Verify: tests in a temp directory show exactly one line after `onStart`, 4 lines after 3 ticks (readable while the run is still going), an existing file replaced, a missing directory created, and the parsed file equal to a `MemoryRecorder`'s frames and initial state in a run with a worker join.
- [x] 3.3 Show a failure does not influence the run and the header is retried. Verify: a test with an unwritable path runs 5 ticks to the same final state as a plain run with the error handler called, and a test where the first write fails and later ones work ends with a file that starts with a header.

## 4. Entry point and integration

- [x] 4.1 Add `src/live.ts` (seed and interval from `SEED` and `TICK_MS`, console monitor plus a lines recorder writing `out/day.jsonl`, `stop()` on SIGINT and SIGTERM) and ignore nothing new (`out/` is already ignored). Verify: `TICK_MS=100 timeout -s INT 2 node --import tsx src/live.ts` prints about 20 tick lines, exits 0 after the interrupt, and `out/day.jsonl` has one more line than the number of tick lines printed.
- [x] 4.2 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim`, `packages/shared` and `apps/viewer`, and `openspec validate add-live-runner`. Verify: all succeed with no errors.

## Workflow follow-up

- Archive the change after review.
