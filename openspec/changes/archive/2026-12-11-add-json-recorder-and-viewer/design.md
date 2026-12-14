# Design

## Context

`runSim` hands every tick record to the registered `SimRecorder`s; `MemoryRecorder` turns each into a `Frame` (tick, state after, events, created and finished tasks) and keeps the initial state and `RunMeta` (`seed`, `schemaVersion`). `ConsoleMonitor` shows the same data as text. The repo is a pnpm workspace (`apps/*`, `packages/*`) but has no `apps/` yet. `pnpm` is not available to the agent shell, so the viewer must work with what is already installed (`typescript`, `tsx`, `vitest`) and add no dependencies. See proposal.md for scope.

## Goals / Non-Goals

**Goals:**
- A recording file that is exactly the frames the seam already delivers, versioned.
- A viewer that needs no bundler and no framework, whose logic is testable without a browser.

**Non-Goals:**
- Live streaming, layout, positions, names, and anything beyond a local dashboard (see proposal.md).

## Decisions

**1. The file is `{ schemaVersion, seed, initialState, frames }` and the frame is the existing `Frame`.**
A `Recording` type is exported next to the recorder. `schemaVersion` is `SCHEMA_VERSION` from `SimRecorder.ts`, so bumping it for a record change also changes the file. An alternative was one JSON line per tick (streamable, survives a crash). Rejected for now: the viewer needs the whole file anyway, a run is small (about 440 bytes per tick), and writing at the end keeps the recorder simple.

**2. `JsonFileRecorder` wraps a `MemoryRecorder` and writes in `onEnd`.**
It delegates `onStart` and `onTick`, then in `onEnd` serializes with a pure `serializeRecording(meta, initialState, frames)` and writes with `mkdirSync(recursive)` and `writeFileSync`. A write error just throws out of `onEnd`; `runSim` already catches it per recorder and reports it, so the run and its result are unaffected. The pure serializer is what tests check for the format; one test touches the real disk in a temp directory.

**3. The viewer imports sim types only, never sim code.**
Type imports use a relative path into `packages/sim/src` with `import type`, which `verbatimModuleSyntax` erases, so the compiled JavaScript has no import of sim code. The viewer therefore has its own small `parseRecording`, which checks the fields it uses and the version. An alternative was importing the `Frame` and `SimState` from `@market/sim`; the relative type import avoids a workspace dependency that would need an install.

**4. `tsc` is the build; no bundler.**
`apps/viewer` has `tsconfig.json` (typecheck, includes tests) and `tsconfig.build.json` (no tests, emits ES modules to `dist/`). The viewer's own files import each other with `.js` extensions so the browser can resolve them; TypeScript and vitest both map that to the `.ts` file. A bundler such as Vite would be nicer later but needs an install and is not needed for a dashboard.

**5. Logic is separate from the page.**
- `parseRecording(text)`: returns the recording or an error message (invalid JSON, missing fields, unknown version).
- `tickView(recording, position)`: pure function giving what the page shows: tick, visitors, stall bars (stock, max, fraction), workers with status (busy when some task names it as assignee, releasing when marked, otherwise idle), tasks, events as short lines. Position 0 is the initial state with no events; position n is frame n.
- `nextPosition(position, last)`: the play step, stopping at `last`.
- `viewer.ts` only wires these to the DOM: file fetch, scrubber input, play/pause with `setInterval`.
These are unit tested with vitest; the page itself is checked by serving it and looking at it.

**6. A small server script serves the page and the recording.**
`serve.ts` (run with `tsx`) is a `node:http` server: `/` gives `index.html`, `/dist/*.js` the compiled scripts, `/run.json` the recording at the path given as the first argument (default `packages/sim/out/run.json`). Needed because browsers do not load module scripts or fetch from `file://`. It binds to localhost only.

**7. `main.ts` writes `out/run.json` and `out/` is git-ignored.**
The path is relative to the working directory the sim is started from (`packages/sim`).

## Risks / Trade-offs

- **The file is only written at the end.** A crashed run leaves nothing. → Accepted; streaming writes are out of scope.
- **The viewer's relative type import couples it to the sim's source layout.** → Types only, erased at build; a move shows up as a type error in `tsc`.
- **The viewer shows only abstract state.** There are no names or positions, so it is a dashboard, not a market. → Intended; whether the frames carry enough for a scene is one of the things this change is meant to show.
- **Play speed is a fixed interval.** → Enough for now; a speed control can be added later.
- **The page cannot be tested in CI here.** The logic is unit tested; the rendering is checked by hand by serving it.
