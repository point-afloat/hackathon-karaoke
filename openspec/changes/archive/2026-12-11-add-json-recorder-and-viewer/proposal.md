# Proposal

## Why

The sim can only be watched as text in the console, and a finished run disappears when the process ends. The idea is that players replay a finished day as a "memory" by playing back recorded frames. Nothing stores frames outside memory yet and nothing draws them. A recording file plus a small viewer is the cheapest way to check that the frames hold what a picture needs, before a live view or a market scene is built.

## What Changes

- A `JsonFileRecorder` that plugs in as a `SimRecorder` and, when the run ends, writes one JSON file: `schemaVersion`, `seed`, the initial state, and one frame per tick (the same frame shape `MemoryRecorder` keeps: tick, state after the tick, events, created tasks, finished tasks).
- A static viewer in a new `apps/viewer` package: plain HTML and TypeScript, no framework. It loads a recording file and shows, for the selected tick, the visitor count, one stock bar per stall, the workers (busy, idle or releasing), the tasks with their assignee, and the events of that tick. A scrubber and play/pause move through the ticks.
- A tiny local server script that serves the viewer and the recording, because browsers do not load module scripts or fetch files from `file://`.
- `main.ts` registers the file recorder next to the others and writes `out/run.json`; `out/` is git-ignored.

## Capabilities

### New Capabilities
- `json-recording`: the layout of the recording file and when and how it is written.
- `run-viewer`: what the viewer shows for a tick and how it moves through a recording.

### Modified Capabilities
<!-- None. sim-recording stays as it is; the file recorder is one more SimRecorder. -->

## Impact

- Code: new `packages/sim/src/recording/JsonFileRecorder.ts` (and tests), `packages/sim/src/main.ts`, `.gitignore`; new `apps/viewer/` (workspace package, matched by the existing `apps/*` entry).
- No new dependencies. The viewer only imports types from the sim, so it needs no bundler; `tsc` compiles it.
- No change to game rules, `SimState`, `nextSimState`, `runSim` or the `SimRecorder` interface.
- Recording and replay: this change adds the first stored form of a finished day. The file is the frames the recorder seam already delivers, so what is recorded per tick does not change. The file carries `schemaVersion` (the existing `SCHEMA_VERSION`), so a viewer can refuse a file shape it does not know. Playing a recording back never re-runs the sim.

## Out of Scope

- Live view while the sim runs (WebSocket or similar) and a paced runner.
- Positions, movement and a market layout; the viewer is a dashboard of the abstract state.
- Names for stalls and workers (short ids are shown).
- Loading recordings from a player-facing UI, upload, or storing them anywhere but a local file.
- Compression, streaming writes, and migrating files from older schema versions.
- Frameworks, bundlers and styling beyond plain HTML, CSS and TypeScript.
