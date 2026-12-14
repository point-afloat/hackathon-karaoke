# Design

## Context

`runLive` builds the initial state with `createInitialState(seed)`. The tick's random numbers come from `createRng(seed + tick)`, so the next tick depends only on the state and the inputs. `JsonLinesRecorder` writes a header in `onStart` (replacing the file) and appends one frame line per tick. `parseJsonLines` reads such a file, tolerating a half-written last line. The server creates the run and the recorders in `createMarketServer`. See proposal.md for scope.

## Goals / Non-Goals

**Goals:**
- A killed market comes back at the tick it stopped, with the same file continuing.
- Never lose a day by starting a new one.

**Non-Goals:**
- Extra snapshots, queued inputs, backup management, rewinding (see proposal.md).

## Decisions

**1. The last frame's state is the resume point.**
Every frame holds the full state after its tick (about 440 bytes), so the file already is the save game. The state read back from JSON equals the one in memory except for fields that were `undefined` (absent in JSON, absent as optional fields in the types), so the sim continues identically. A test shows a resumed run produces the same frames as an uninterrupted one.

**2. `runLive` gets `initialState?`; the metadata seed comes from the state.**
`let state = options.initialState ?? createInitialState(seed)`, and `onStart` gets `{ seed: state.seed, schemaVersion }`. `seed` stays a required option so existing callers do not change; it is only used to build the state. The first tick of a resumed run is `state.tick + 1` because `nextSimState` already numbers from the state.

**3. Reading gives the valid length.**
`parseJsonLines` is built on a function that also returns how many characters of the text form complete, parseable lines. `loadDay(path)` reads the file and returns `{ recording, validBytes }` (the character length converted to bytes), or `undefined` if the file is missing or has no valid header.

**4. The recorder's continue mode truncates, then appends.**
`new JsonLinesRecorder(path, { continue: true })`. In `onStart` it calls `loadDay`: with a valid header it truncates the file to `validBytes` (dropping a half-written last line, which would otherwise corrupt the next append) and marks the header as written, so `onStart` writes nothing. Without a valid file it behaves as before and starts a new one. Truncating is the only destructive step, and it removes only bytes that no reader accepts.

**5. The server decides between resume, new day and backup.**
`createMarketServer({ resume, dayFile, ... })`:
- `resume` and a loadable file: state is the last frame's state (or the header's initial state when there are no frames), the recorder continues the file, `seed` comes from the file, and `resumedFromTick` is exposed on the returned handle.
- otherwise, if `dayFile` exists: it is renamed to `<name>.<UTC time>.bak` before the new run starts, and the handle exposes `backedUpTo`.
`main.ts` prints either result. Resuming is opt-in (`RESUME=1`), because starting a fresh day and finding the old tick count would be the worse surprise.

**6. The clock on resume.**
The file does not store `startAt`. With `DAY_START` set, the clock is the one the day started with. Without it, `startAt` is computed so that the resumed tick is "now" (`now - tick * tickMs`), so the time keeps going forward. For the real day, setting `DAY_START` once is the way to keep the HUD right; this is noted in the printed start message.

## Risks / Trade-offs

- **Inputs queued during the crash are lost.** A hook event that arrived in the last tick and was not applied is gone. → Out of scope; at worst a worker is missing until its session starts again.
- **Workers whose sessions ended during the downtime stay in the market.** Their release never arrived. → Accepted for now; releasing is an input, and a later change can age out silent workers.
- **A resumed file loses the downtime.** Playback shows no gap. → Intended; the sim has no wall clock of its own.
- **A corrupt middle line stops the resume.** `loadDay` returns nothing and the server starts a new day (backing the damaged file up). → Safe: nothing is deleted.
- **Truncation on resume touches the file.** → Only bytes that no reader accepts are removed, and a test covers a half-written line.
