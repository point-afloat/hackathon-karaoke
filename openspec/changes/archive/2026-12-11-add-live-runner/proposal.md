# Proposal

## Why

The market has to run for a whole hackathon day (2026-12-16) and be watched while it runs. `runSim` computes a fixed number of ticks in a tight loop and returns, so nothing can run alongside it, feed it input as the day goes on, or ask what the state is right now. The recording that exists today (`JsonFileRecorder`) is written only when the run ends, so a crash at hour six loses the day. A live runner and a recorder that writes as it goes are the base for everything that follows (server, hook endpoint, live client).

## What Changes

- A `runLive` function that ticks `nextSimState` on a timer (default one tick per second, configurable) instead of in a tight loop. It takes the same `inputs(tick)` source as `runSim` and the same recorders, and returns a handle with `stop()`, the current state and the current tick.
- Timing rules: one tick at a time, never overlapping; a late or slow tick is not made up for with a burst of extra ticks; the clock and timer are injectable so tests do not wait in real time.
- `stop()` ends the run cleanly: no further ticks, and `onEnd` is called once on every recorder.
- A `JsonLinesRecorder` that appends one JSON line per tick as it happens, after a header line with `schemaVersion`, `seed` and the initial state. A reader that turns such a file back into a recording and tolerates a half-written last line.
- A runnable script `src/live.ts` that runs the market live with the console monitor and the lines recorder, and stops cleanly on Ctrl+C.
- Shared code: the conversion from a tick record to a frame moves out of `MemoryRecorder` so all stored forms use it, and the "tell every recorder, isolate failures" helper moves out of `runSim` so `runLive` uses it too. Neither changes behavior.

## Capabilities

### New Capabilities
- `live-runner`: running the sim in real time, with inputs, recorders, timing rules and a clean stop.
- `json-lines-recording`: the append-as-you-go recording file and reading it back.

### Modified Capabilities
<!-- None. sim-recording, json-recording and sim-input stay as they are. -->

## Impact

- Code: new `packages/sim/src/live/` (runner), `packages/sim/src/recording/JsonLinesRecorder.ts` and a small frame module, `packages/sim/src/live.ts`; behavior-preserving edits to `MemoryRecorder.ts` and `runSim.ts`.
- No new dependencies. No change to game rules, `SimState`, `nextSimState`, the `SimRecorder` interface or the frame shape.
- Recording and replay: frames are unchanged. The lines file is a second stored form of the same frames (next to the one-shot JSON file) and carries `schemaVersion`; reading it gives the same `Recording` shape the JSON file has.

## Out of Scope

- The HTTP and WebSocket server and the hook endpoint (the next change).
- Resuming a run from a lines file after a restart.
- A client or any rendering.
- A time step (`dt`) and rates over market time; ticks stay whole numbers.
- Changing sim rules, `runSim`'s behavior, or the `SimRecorder` interface.
- Rotating, compressing or uploading the file.
