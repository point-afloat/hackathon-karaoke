# Tasks

Commands run from the named package folder. Use `npx tsc --noEmit` for types and `npx vitest run` for tests (the `test` script starts vitest in watch mode).

## 1. Recording file (`packages/sim`)

- [x] 1.1 Add a `Recording` type and a pure `serializeRecording(meta, initialState, frames)` in `src/recording/`, using the `Frame` shape from `MemoryRecorder` and `schemaVersion` from the run meta. Verify: tests show the output parses to an object with `schemaVersion`, `seed`, `initialState` and `frames` in tick order, and `npx tsc --noEmit` passes.
- [ ] 1.2 Add `JsonFileRecorder(path)`: it keeps frames through a `MemoryRecorder`, and in `onEnd` creates missing directories and writes the file, replacing an existing one. Verify: tests in a temp directory show no file before the run ends and 3 frames after a 3-tick run, a missing parent directory created, an existing file replaced, and the parsed file equal to the frames and initial state of a `MemoryRecorder` registered in the same run with a worker join input.
- [ ] 1.3 Show that a write failure does not change the run: a test runs 5 ticks with a path that cannot be written next to a plain run. Verify: both final states are equal and the `onRecorderError` handler is called once with the file recorder's index and hook `onEnd`.
- [ ] 1.4 Register the recorder in `main.ts` writing `out/run.json`, and add `out` to the root `.gitignore`. Verify: `node --import tsx src/main.ts` exits 0, `out/run.json` exists with 20 frames (`node -e` reading it prints 20), and `git status` does not list `out/`.

## 2. Viewer logic (`apps/viewer`)

- [x] 2.1 Scaffold the package: `package.json` (name `@market/viewer`, scripts `typecheck`, `build`, `serve`, `test`), `tsconfig.json` and `tsconfig.build.json` extending the base config with the `dom` lib and `dist` as output of the build. Verify: `npx tsc --noEmit` passes in `apps/viewer` with a placeholder source file, and `npx tsc -p tsconfig.build.json` writes a `.js` file to `dist/`.
- [x] 2.2 Add `parseRecording(text)` returning the recording or an error message. Verify: tests cover a valid file, text that is not JSON, a file missing `frames`, and an unknown `schemaVersion` whose message names the version found and the supported ones.
- [x] 2.3 Add `tickView(recording, position)`. Verify: tests cover position 0 (initial state, no events), a stall bar fraction, a worker that is busy, one that is idle, one that is releasing while still on a task, task assignees, and the events of the selected tick as short lines.
- [x] 2.4 Add `nextPosition(position, last)`. Verify: tests show it moves one step forward and stays at `last`, and that play stops there.

## 3. Page and server (`apps/viewer`)

- [x] 3.1 Add `index.html` and `viewer.ts`: fetch `/run.json`, parse, show the error message or the view from `tickView`, a scrubber from 0 to the last frame, and play/pause using `nextPosition`. The viewer imports sim types only. Verify: `npx tsc --noEmit` and `npx tsc -p tsconfig.build.json` pass, and `grep -R "sim/src" dist` finds no `import` line (type imports are erased).
- [x] 3.2 Add `serve.ts`: a localhost-only `node:http` server for `/`, `/dist/*.js` and `/run.json` (first argument, default `../../packages/sim/out/run.json`), with 404 for anything else and no path outside those. Verify: with the server running, `curl` returns 200 for `/`, `/dist/viewer.js` and `/run.json`, 404 for `/nope`, and 404 for a `/dist/../package.json` style path.

## 4. Integration

- [x] 4.1 Run the whole check: record with `node --import tsx src/main.ts` in `packages/sim`, build and serve the viewer, then run `npx tsc --noEmit` and `npx vitest run` in `packages/sim`, `packages/shared` and `apps/viewer`, and `openspec validate add-json-recorder-and-viewer`. Verify: all succeed; then open the served page and confirm by eye that scrubbing to tick 5 shows 2 workers and tick 13 shows the stall at full stock with one worker (the user does the last look).

## Workflow follow-up

- Archive the change after review.
