# Design

## Context

`WorkerSystem.makeWork` counts down tasks, removes leavers and assigns work; finished tasks are returned and applied by `StallSystem.applyRefills`. Instant events are listed in `record.events`; the ones that count are produced before the systems run. See proposal.md.

## Decisions

**1. The count and the level are both stored on the worker.** `WorkerElf` gets optional `refills` and `level`. Storing the level (not only deriving it from the count) means the viewer reads it from the frame and does not need to know the thresholds. Both are optional so old recordings and tests that build workers by hand still fit; the sim treats missing as 0 and level 1.

**2. Thresholds in one place.** `types/level.ts`: `LEVEL_THRESHOLDS = [0, 8, 25]` and `levelFor(refills)`. Pure, tested on its own. The numbers are a first guess: a stall at 80% asks for a refill, so a busy elf finishes one every few ticks.

**3. Crediting happens in `makeWork`, before leavers are removed.** `makeWork` credits each finished refill to its assignee, records which elves rose a level, then removes leavers, then assigns. It returns `levelUps: { workerId, level }[]` next to tasks, finished and workers. Existing callers read the fields they know and are not affected.

**4. The level-up event is added at the end of the tick.** `nextSimState` makes a `worker_level_up` event (id from the rng, after everything else has drawn) for each level-up and returns it in `record.events` after the other events. It is not added to the state's `SimEvents`, since it is instant, so no effect on `SimEvents` handling. Because it comes after the tick's rng draws, it cannot change the draws of any producer.

**5. A leaving elf that finishes its last task is still credited.** It is removed in the same tick; its level-up (if it earns one) is still told. Harmless, and a nice goodbye.

**6. The viewer draws the badge from the level.** `ViewState` workers gain optional `level`; `tickView` gives `level` (default 1); the scene model passes it; `drawWorker` draws a 3x3 pin at the elf's chest, silver for 2, gold with a twinkling pixel for 3. The list shows `L2`/`L3` after the status.

## Risks / Trade-offs

- **Another change to `WorkerSystem`.** → Additive, with a test that a market without finished refills is unchanged and that the existing tests pass.
- **Thresholds may feel wrong.** → They are two constants; the day will tell.
