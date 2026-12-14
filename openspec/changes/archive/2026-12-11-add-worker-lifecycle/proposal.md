# Proposal

## Why

The market has exactly one worker, created at the start of the run. The design says agents are created through Claude hooks while the day is running and are removed when they are done, finishing their task first. Today nothing can reach the sim once it runs: every event comes from a producer inside the tick. The sim needs a way to receive input from outside, and workers joining and leaving is the first thing that uses it.

## What Changes

- An `InputQueue` that outside code pushes inputs into, and that the runner drains at the start of each tick. Two inputs exist at first: a worker joins (with an id supplied by the caller) and a worker is released.
- `nextSimState` accepts the inputs of the tick as an optional argument and turns each into an event that is applied in that tick, after the producers' events. With no inputs it behaves as today.
- `runSim` takes an optional source of inputs and hands each tick its inputs.
- Worker lifecycle rules: a joining worker is added to the state; a duplicate join is ignored. Releasing an idle worker removes it in that tick. Releasing a busy worker marks it as releasing: it gets no new tasks, finishes the task it has, and leaves in the tick that task finishes. Releasing an unknown worker is ignored.
- The console monitor lists workers joining and leaving, and prints worker events without a visitor delta.
- **BREAKING**: `SimEvent` becomes a union of event kinds. The `delta` field exists only on the visitor event, so code that reads `event.delta` (the event applier and the monitor) must check the kind first. `WorkerElf` gains an optional `releasing` flag.

## Capabilities

### New Capabilities
- `sim-input`: how outside input is queued, handed to the sim for a tick, and applied as events in that tick.
- `worker-lifecycle`: how workers join and are released, including finishing the current task before leaving.

### Modified Capabilities
- `sim-monitoring`: the changes listed under a tick's summary line also include workers joining and leaving.

## Impact

- Code: `packages/sim/src/loop.ts`, `types/SimEvent.ts`, `types/Worker.ts`, `systems/events/EventSystem.ts`, `systems/workers/WorkerSystem.ts`, `recording/runSim.ts`, `monitoring/formatTick.ts`, `main.ts`; new files for the queue and the input types.
- No new dependencies. No change to the `TickRecord` shape or to the recorder interface.
- Recording and replay: inputs become events, and events are already part of every tick record and every recorded frame. A recorded day therefore contains the workers that joined and left, and replaying it by playing back frames needs no change.

## Out of Scope

- Pacing or a live loop, so the sim runs against real time (inputs come from tests and from a script in `main.ts`).
- The transport that feeds the queue: the Claude hook, an HTTP endpoint or stdin.
- Worker traits generated from a seed, experience, and different worker types.
- Player priorities and any input other than join and release.
- Forcing a worker out in the middle of a task.
- Persisting the queue or the inputs.
