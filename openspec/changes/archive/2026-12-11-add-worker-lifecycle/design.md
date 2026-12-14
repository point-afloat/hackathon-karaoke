# Design

## Context

`nextSimState(previousState)` gets all its events from producers registered in module-level singletons in `loop.ts`. `runSim` builds the initial state and calls `nextSimState` in a loop; nothing outside can add anything. `SimEvent` is one flat type with `type: "visitor_change"` and a required `delta`. `WorkerElf` is `{ id }`. `WorkerSystem.makeWork` counts down assigned tasks (finished ones leave the list), then pairs idle workers with open tasks, one task per worker. A worker is busy when some task names it as assignee. See proposal.md for motivation and the specs for behavior.

## Goals / Non-Goals

**Goals:**
- A way for outside code to put input into a running sim that stays visible in the recording.
- Join and release with "finish the task, then leave", using the existing tick order.

**Non-Goals:**
- Real-time pacing, the hook or network transport, worker traits, and forcing a worker out mid-task (see proposal.md).

## Decisions

**1. Inputs are an argument of the tick, not a producer that drains a hidden queue.**
`nextSimState(previousState, inputs = [])`. The inputs are converted to events inside the tick and applied after the producers' events. An alternative was a `QueueProducer` registered in the event system that empties a shared queue. Rejected: the producers are module-level singletons in `loop.ts`, so the queue would be a mutable global shared by every run and test, and `runSim` could not reach it without a refactor of the wiring. As an argument, the tick stays a function of its state and inputs, and a test can pass inputs directly.

**2. `InputQueue` and `SimInput` live outside the tick logic, under `src/input/`.**
`InputQueue` has `push(input)` and `drain()` (returns the inputs in order and empties the queue). `SimInput` is a union: `{ type: "worker_join", workerId }` and `{ type: "worker_release", workerId }`, with ids supplied by the caller. The sim never touches the queue; only the runner does.

**3. `runSim` takes `inputs?: (tick: number) => SimInput[]`.**
It is called once at the start of each tick with the number that tick will have (the number its record carries) and its result is passed to `nextSimState`. A queue is used as `inputs: () => queue.drain()`; a script is a function of the tick number. Because the call happens only at the start of a tick, an input pushed during a tick is picked up by the next one. An alternative was passing the queue itself; a function covers both the queue and scripted input and keeps `runSim` free of the queue type.

**4. Inputs become events through a pure function, after the producers draw.**
`inputsToEvents(inputs, rng)` returns one event per input with an id from `createId(rng)`. It runs after the producers have called the rng, so adding inputs does not change what the producers draw in that tick. The tick's event list is the producers' events followed by the input events.

**5. `SimEvent` becomes a union with a shared base.**
`{ id, expiresAtTick? }` combined with one of `{ type: "visitor_change", delta }`, `{ type: "worker_join", workerId }`, `{ type: "worker_release", workerId }`. The `never` check in `applyEvents` makes a new kind a compile error until it is handled, and the monitor's event formatting has to switch on the kind too.

**6. Applying worker events and removing leavers.**
- In `applyEvents`: `worker_join` appends `{ id }` unless that id exists; `worker_release` sets `releasing: true` on the worker with that id and does nothing for an unknown id. Both are idempotent.
- In `WorkerSystem.makeWork`, after the countdown and before assignment: workers that are releasing and not assigned to any task still running are removed. Then idle workers that are not releasing take open tasks. It returns the new worker list next to `tasks` and `finished`, and `loop.ts` stores it.
- Consequences: an idle worker released in tick t leaves in tick t; a busy one leaves in the tick its task finishes, in the same pass that applies the finished task's effect (the stall refill); a worker that joins in tick t can take a task in tick t.

**7. The monitor derives joined and left from the states.**
Workers present in `next` but not in `prev` print `worker <id> joined`; the reverse prints `worker <id> left`. They come after the stall lines and before the task lines. Event lines for worker events print the worker's short id instead of a visitor value. The summary line is unchanged.

**8. `main.ts` runs a short script.**
A second worker joins around tick 5 and the first is released around tick 12, with ids from `randomUUID()` (caller-supplied ids are by design). This shows the feature in the monitor without any transport.

## Risks / Trade-offs

- **The `SimEvent` union is a breaking type change.** → The compiler points at every reader of `delta` (the applier and the monitor); both are updated in this change.
- **Join and release in the same tick for the same worker** applies in order, so the worker appears in the record's events and is gone in the state of that tick. → Accepted and covered by a test.
- **Worker ids are not validated.** A caller can pass any UUID, including one that clashes with a stall id. → Out of scope until a transport exists.
- **Input ids come from the shared rng.** Adding or removing inputs changes ids drawn later in the same tick. → Only the order within a tick matters; the producers draw first so their behavior is unaffected.
- **The summary line does not show releasing workers.** The spec for it stays as it is. → A later change can add it if watching proves it necessary.
