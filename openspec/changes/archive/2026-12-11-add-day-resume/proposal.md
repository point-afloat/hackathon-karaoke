# Proposal

## Why

The market runs for a whole day on a machine that can crash, be restarted for a fix, or lose power. Today a restart begins a new day at tick 0, and it replaces the day file, so a crash at hour six loses six hours of recording and the market's state. The lines file already holds every finished tick, which is enough to continue. The sim's random numbers are derived from the seed and the tick, so a run continued from a saved state goes on exactly as it would have.

## What Changes

- `runLive` can start from a given state instead of the initial state of a seed.
- The lines recorder can continue an existing file: it keeps the header, removes a half-written last line left by a crash, and appends the following ticks.
- A function that reads a day file and returns its recording and the length of its valid part.
- The server can resume the day from its file when started with `RESUME=1`: it takes the state after the last finished tick, continues the same file, and keeps the original seed. Without it, an existing day file is never overwritten: it is renamed to a backup file first.
- A resumed day keeps its tick numbers, so viewers see the market continue where it stopped.

## Capabilities

### New Capabilities
<!-- None. -->

### Modified Capabilities
- `live-runner`: a run can start from a given state.
- `json-lines-recording`: a recorder can continue an existing file.
- `market-server`: the server can resume a day, and never overwrites one.

## Impact

- Code: `packages/sim/src/live/runLive.ts`, `packages/sim/src/recording/JsonLines.ts` and `JsonLinesRecorder.ts`; `apps/server/src/server.ts` and `main.ts`.
- No change to the sim rules, `nextSimState`, the frame shape or the file format: a resumed file is an ordinary lines file.
- Recording and replay: a day that was interrupted and resumed is still one file with one header and consecutive frames, and plays back like any other. Time between the stop and the restart is not in the recording (the sim has no clock of its own), so playback shows no gap.

## Out of Scope

- Saving anything but the lines file (no separate snapshots), and recovering from a damaged file beyond dropping a half-written last line.
- Resuming inputs that were queued but not yet applied when the process died (a worker that joined in that last second is lost).
- Choosing among several day files, and cleaning up backups.
- Rewinding the market to an earlier tick.
