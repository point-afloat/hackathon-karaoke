# Design

## Context

`nextSimState(previousState)` in `packages/sim/src/loop.ts` runs the producers, applies the events, updates the stalls, creates tasks and lets workers progress, then returns only the next `SimState`. The events applied in a tick are dropped from the state once their effect ends, and the created and finished tasks are only intermediate values inside the function. `SimStep` in `types/simstep.ts` exists but is unused. `main.ts` is the only runner and prints the state each tick. See proposal.md for why.

State transitions never mutate their input, so holding references to earlier states is safe and costs nothing.

## Goals / Non-Goals

**Goals:**
- One seam where everything about a tick leaves the sim, so storage can change without touching the sim.
- Keep `nextSimState` free of side effects.
- A first recorder simple enough to replace.

**Non-Goals:**
- Choosing the final log format. The record is deliberately richer than the first recorder needs.
- Replay logic or a viewer.

## Decisions

**1. `nextSimState` returns `{ state, record }` and does not call recorders.**
The reducer stays pure and testable. Alternative: pass recorders into `nextSimState`. Rejected because it mixes side effects into the transition and makes every test construct recorders.

**2. `TickRecord = { tick, prev, next, events, createdTasks, finishedTasks }`.**
The values already exist inside `nextSimState` (`events`, `tasks`, `work.finished`), so emitting them costs nothing. `prev` and `next` are the actual state objects, which lets a recorder compute a snapshot, a diff or a summary. `tick` is the tick number after advancing (`next.tick`), so the first record of a run has tick 1, matching the spec scenarios. This replaces `SimStep`, which is removed.

**3. `SimRecorder` has three optional methods: `onStart(meta, initialState)`, `onTick(record)`, `onEnd()`.**
A recorder implements only what it needs. `meta` is `{ seed, schemaVersion }`, with `schemaVersion` a constant that future file recorders write into their header so old logs stay readable when the record grows.

**4. A `runSim` function owns the loop and the fan-out.**
`runSim({ seed, ticks, recorders, onRecorderError })` creates the initial state, calls each recorder's `onStart`, advances `ticks` times calling `onTick` for each recorder in registration order, then calls `onEnd`. `main.ts` becomes a thin caller. Putting the loop in a function, not in `main.ts`, is what makes the fan-out, ordering and error isolation testable. Alternative: keep the loop in `main.ts`. Rejected because it can only be tested by running the script.

**5. Each recorder call is wrapped in try/catch.**
A throwing recorder is reported through `onRecorderError` (default: `console.error` with the recorder's index and the error) and skipped for that call, and the loop continues. Alternative: let errors propagate. Rejected because a recording bug must not end a live day.

**6. `MemoryRecorder` stores references, not copies.**
It keeps `initialState` and `frames: { tick, state, events, createdTasks, finishedTasks }[]`, taking `state` from `record.next`. It does not store `prev`, since the previous frame's state is the same object. No cloning is needed because states are never mutated.

## Risks / Trade-offs

- **The record cannot be extended retroactively.** A field added later is missing from logs recorded earlier. → The record already carries both states and all three lists; add fields when new inputs exist (hooks, player input, LLM output), and keep `schemaVersion` so readers can tell.
- **Full frames in memory grow with the length of the day.** → Acceptable for the first recorder. A file recorder (JSONL) and delta or keyframe storage are separate, later recorders behind the same interface.
- **References are only safe while nobody mutates state.** A future system that mutates a state would silently corrupt every recorded frame. → The spec requires that the previous state is unchanged after a tick, and a test checks it.
- **Breaking return type.** `nextSimState` callers must read `.state`. → Only `main.ts` and `loop.test.ts` call it today, and both are updated in this change.
