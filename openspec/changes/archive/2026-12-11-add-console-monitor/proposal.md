# Proposal

## Why

There is no easy way to see what the sim is doing. `main.ts` prints one summary line at the end of a run, and the producer writes a stray `console.log`. Stalls and workers only have random UUIDs, so printing the state is hard to read. While the market's content grows (more stalls, workers joining, more event types), the sim needs to be watchable and comparable between runs. The recorder seam from `sim-recording` makes this a small addition.

## What Changes

- A `ConsoleMonitor` that plugs in as a `SimRecorder`. For each tick it prints a summary line (tick, visitors, stock of every stall, tasks and how many are assigned, workers and how many are busy), followed by one indented line for each change in that tick (events, visitors, stall stock, tasks created, assigned and finished).
- A tick without changes prints only the summary line.
- IDs are shown shortened to their first 4 characters so the output is readable.
- Output goes through an injectable write function, defaulting to `console.log`, so tests can capture it.
- The formatting lives in a pure function from a tick record to lines, separate from the recorder, so a later dashboard can reuse it.
- `main.ts` registers the monitor next to the in-memory recorder.
- The `console.log("Change of Visitors")` in `VisitorChangeProducer` is removed, because the monitor now shows events.

## Capabilities

### New Capabilities
- `sim-monitoring`: what a console monitor prints for each tick of a run, and the guarantee that watching a run does not change it.

### Modified Capabilities
<!-- None. The sim-recording requirements stay as they are. -->

## Impact

- Code: new files under `packages/sim/src/monitoring/`; `packages/sim/src/main.ts`; `packages/sim/src/systems/events/EventProducers/VisitorChangeProducer.ts` (one line removed).
- No new dependencies. No change to game rules, `SimState`, `nextSimState` or `runSim`.
- Recording and replay: this change does not affect what is recorded per tick or how a finished day is replayed. The monitor only reads the tick record, like any other recorder.

## Out of Scope

- Pacing or stepping a run in real time, so it can be watched as it happens.
- A terminal dashboard that redraws in place, and a web view.
- Names for stalls and workers (shortened IDs are used until they exist).
- Writing the output to a file.
- Showing workers joining or leaving; that arrives with the worker lifecycle change.
- Changing `sim-recording`, `SimState` or `runSim`.
