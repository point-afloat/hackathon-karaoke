# Design

## Context

`runSim({ seed, ticks, recorders, inputs, onRecorderError })` builds the initial state, tells the recorders `onStart`, loops `nextSimState(state, inputs(tick))`, tells them `onTick` for each record and `onEnd`, with each recorder call wrapped in try/catch. `nextSimState` and every recorder hook are synchronous. `MemoryRecorder` turns a tick record into a `Frame`; `JsonFileRecorder` wraps it and writes at the end. The market must tick about once a second for a day (roughly 36,000 ticks at about 440 bytes each). See proposal.md for scope.

## Goals / Non-Goals

**Goals:**
- A runner that can be started, asked for its state, fed input, and stopped, with timing that cannot pile up work.
- A recording that survives a crash.
- Tests that do not wait in real time.

**Non-Goals:**
- The server, the hook endpoint, resuming, a client, and a time step `dt` (see proposal.md).

## Decisions

**1. Self-rescheduling `setTimeout`, not `setInterval`.**
Each tick runs, then schedules the next with `delay = max(0, interval - tickDuration)`, where `tickDuration` is measured with the injected clock. Because the tick and all recorder hooks are synchronous, two ticks can never overlap, and a late timer produces one late tick, not a queue. After a stall the next tick is one interval after the late one: the schedule drifts instead of replaying lost time. The alternative, scheduling against absolute times, would fire a burst of ticks after a stall. Rejected, because the market has no use for them (the sim has no `dt`, so catching up would just run it faster).

**2. Timer and clock are options with real defaults.**
`runLive` takes `timer?: { set(fn, ms): unknown; clear(handle): void }` and `now?: () => number`, defaulting to `setTimeout`, `clearTimeout` and `Date.now`. Tests pass a fake timer they advance by hand. One test uses the real timers with a tiny interval to prove the default wiring.

**3. The handle is `{ stop(), state(), tick() }`.**
`state()` returns the latest finished state (the initial one before tick 1) and `tick()` its number. States are never mutated, so handing out the reference is safe for a server that sends a snapshot to a late viewer. There is no `start()`: the run starts when `runLive` is called, like `runSim`.

**4. `stop()` finalizes once.**
It sets a stopped flag, clears the timer, and calls `onEnd` on every recorder once. A repeated call does nothing. If it is called from inside a recorder during a tick, the flag is checked after the tick, so that tick finishes and no next one is scheduled; `onEnd` then runs after the tick, not in the middle of the recorder loop.

**5. Errors by source.**
- A recorder error goes to `onRecorderError` (same shape as `runSim`).
- An input source error goes to `onError(error, { where: "inputs" })`; the tick runs with no inputs.
- A tick error goes to `onError(error, { where: "tick" })` and ends the run through the same finalizing path as `stop()`.
Both handlers default to `console.error`. A day-long run should not die from one bad input call, but a failing `nextSimState` means the state is untrustworthy, so it stops and closes the files.

**6. Share two small pieces instead of copying them.**
- `toFrame(record): Frame` and the `Frame` type move to `recording/Frame.ts`; `MemoryRecorder` imports them and re-exports the type, so existing imports keep working.
- The "call a hook on every recorder and isolate failures" helper moves out of `runSim` into `recording/notifyRecorders.ts`, used by both runners. This is a behavior-preserving extraction; the existing `runSim` tests are the proof.

**7. `JsonLinesRecorder` appends synchronously.**
It writes the header in `onStart` (creating directories, replacing an existing file) and one frame line per tick with `appendFileSync`. The writes are tiny and one per second, so blocking is not a concern, and sync writes keep the order and make a crash lose at most the line being written. Lines are `{"kind":"header",...}` and `{"kind":"frame",...}`. If the header write failed, the next hook tries it again before appending, so the file never starts without a header. A pure `parseJsonLines(text): Recording` reads the file back; it drops an unparseable final line (a half-written one), and throws for a bad line elsewhere or a missing header.

**8. `live.ts` is the entry point for a real run.**
It reads the seed and interval from environment variables (`SEED`, `TICK_MS`), registers the console monitor and a lines recorder writing `out/day.jsonl`, and on `SIGINT` and `SIGTERM` calls `stop()`. The server change will replace it as the way to run the market; it stays useful for running the sim headless.

## Risks / Trade-offs

- **Sync file writes block the loop for a moment.** → One small line per tick; revisit if the server shows jitter.
- **A tick that takes longer than the interval makes the market run slower than real time.** → Accepted; the sim has no `dt` yet, and a tick of this sim takes microseconds. A warning could come with the server.
- **Drift after a stall.** → The market's idea of time is ticks, not the wall clock, so drift is harmless until the sim needs real time (the later `dt` work).
- **No resume.** A restart begins a new day. → Out of scope here; the lines file is what a later resume would read.
- **Moving `toFrame` and the notify helper touches working code.** → The extractions are mechanical, and the existing tests for `MemoryRecorder`, `runSim` and `JsonFileRecorder` must pass unchanged.
