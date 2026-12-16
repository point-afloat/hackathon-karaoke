# Tasks

Commands run from the named package folder. Use `npx tsc --noEmit` for types and `npx vitest run` for tests (the `test` script starts vitest in watch mode).

## 1. Starting from a state (`packages/sim`)

- [x] 1.1 Add `initialState?` to `runLive`, with the metadata seed taken from the state. Verify: tests show a run started from the state after 5 batch ticks, with the same inputs, numbering its ticks 6 to 8 and ending in the same state as a batch run of 8 ticks, `onStart` receiving that state and its seed, and runs without the option unchanged.

## 2. Reading and continuing the file (`packages/sim`)

- [x] 2.1 Make the reader return the valid length: add `parseJsonLinesPrefix(text)` (recording and valid character length) used by `parseJsonLines`, and `loadDay(path)` returning `{ recording, validBytes }` or `undefined` for a missing file or one without a valid header. Verify: tests show the valid length ending after the last complete line, a half-written last line excluded, a multi-byte character counted in bytes, and `undefined` for a missing file, an empty file and a file that starts with a frame.
- [x] 2.2 Add continue mode to `JsonLinesRecorder`: keep header and frames, truncate a half-written last line, append without a second header, and start a new file when there is no valid one. Verify: tests show a file with a header, 5 frames and half a line continued for 3 ticks holding one header and frames 1 to 8, a missing file started new, and a file without a valid header replaced.
- [x] 2.3 Show a resumed day is the same day: a test runs 8 ticks uninterrupted with a worker join at tick 3 and records it, then runs 5 ticks, "crashes" with a half-written line, continues from the state after tick 5 for 3 more ticks with the same inputs. Verify: the two files have equal headers and equal frames.

## 3. The server (`apps/server`)

- [x] 3.1 Add `resume` to `createMarketServer`: continue the day file when it is loadable (state from the last frame, seed from the file, same file appended), expose `resumedFromTick`; start a new day otherwise. Verify: tests show a server closed after 5 ticks and a second one started with resume continuing at tick 6 with a snapshot of tick 5 first, one header and consecutive frames 1 to 8 in the file after 3 more ticks, a missing file starting a new day, and a file with a damaged middle line starting a new day.
- [x] 3.2 Never overwrite a day: without resume, rename an existing day file to a `.bak` name next to it and expose `backedUpTo`. Verify: tests show the old file kept with its 100 lines under the backup name and a new file with a fresh header, and no backup when there was no file.
- [x] 3.3 Wire `RESUME=1` in `main.ts`, print what happened (resumed from tick N, or the backup path) and the `DAY_START` hint, and compute `startAt` from the resumed tick when `DAY_START` is not set. Verify: `npx tsc --noEmit` passes, and a test shows the computed start puts the resumed tick at the current time.

## 4. Integration

- [x] 4.1 Kill and resume for real: start the server with `TICK_MS=100`, let it run about 3 seconds, `kill -9` it, start it again with `RESUME=1`, read `/api/state`, and let it run again. Verify: the second start prints that it resumed from a tick near the first run's last tick, the tick continues rising, and the final file parses with one header and consecutive tick numbers (checked with a script).
- [x] 4.2 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim`, `packages/shared`, `apps/viewer` and `apps/server`, and `openspec validate add-day-resume`. Verify: all succeed.

## Workflow follow-up

- Archive the change after review.
