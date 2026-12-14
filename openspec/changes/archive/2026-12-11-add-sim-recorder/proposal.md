# Proposal

## Why

Players should be able to replay the finished day afterwards, as a memory of what happened at the market. Nothing records the sim today: `nextSimState` returns only the next state, and the events it applied are dropped from `SimState` once their effect ends. What to store, and in which format, is not decided yet and will change once we know what the viewer and the end-of-day summary need.

## What Changes

- `nextSimState` returns the next state together with a `TickRecord` describing the tick: the tick number, the previous and next state, the events applied, the tasks created and the tasks finished. It stays pure and calls nothing itself.
- A `SimRecorder` interface (`onStart`, `onTick`, `onEnd`) lets the runner hand each `TickRecord` to any number of recorders, so what is stored can change later without touching the sim.
- A first in-memory recorder keeps full frames (`{ tick, state, events, createdTasks, finishedTasks }`) for the whole run.
- The runner (`main.ts`) registers recorders and calls them after each tick. A recorder that throws is reported and does not stop the sim.
- **BREAKING**: the return type of `nextSimState` changes from `SimState` to `{ state, record }`. Callers (`main.ts`, `loop.test.ts`) are updated in this change.

## Capabilities

### New Capabilities
- `sim-recording`: what the sim emits for each tick, how recorders receive it, and what the first in-memory recorder keeps.

### Modified Capabilities
<!-- None. No specs exist yet. -->

## Impact

- Code: `packages/sim/src/loop.ts`, `main.ts`, `loop.test.ts`, `types/simstep.ts` (reshaped into the tick record); new recorder files under `packages/sim/src`.
- No new dependencies. No change to game rules or to the content of `SimState`.
- Step log and replay: this change adds the recording seam and a full-frame recorder. Replay means playing frames back, not re-running the reducer from logged inputs, so a recorded day stays valid when the rules change later. `openspec/config.yaml` was reworded to match, separately from this change.

## Out of Scope

- A viewer or any UI that plays frames back.
- Persisting to disk (a JSONL file recorder) and compression.
- Delta or keyframe storage.
- Recording external input (Claude hooks, player priorities) and LLM output; these become additional fields on the record when they exist.
- Re-running the reducer from a log (input-log replay).
- Changing `docs/design.md` or `openspec/config.yaml`.
