# Design

## Context

Events come from producers and inputs, are applied in `EventSystem.applyEvents`, and instant ones leave `SimEvents` after their tick. `Stall` already has `modifiers: { factor, expiresAtTick }[]` that nothing uses. Sales are in `StallSystem.updateStalls` (shares add up to 1). Task progress is `WorkerSystem.completeWork`. See proposal.md for scope and tone.

## Decisions

**1. Instant events, lasting effects in the state.** All three events are instant (no `expiresAtTick`, so `SimEvents` stays empty as the existing tests expect). Their lasting effect lives where it acts: a stall modifier, and a new `treatUntilTick` on the worker. The events carry a `durationTicks` for the effect, and the reason or kind for the message. Frames carry the whole state, so replay and the viewer see the effect without extra data.

**2. One module builds the events.** `systems/events/cozy.ts` has `makeStallBoost(rng, stallId)`, `makeWeather(rng)`, `makeWorkerTreat(rng, workerId)`, each drawing the details (reason, factor rounded to 0.1 in 1.5..2.5, duration 15..34 for boosts, kind and delta 3..8 for weather, reason and duration 10..24 for treats) and the id. The producers and the input conversion both use them, so a triggered event is the same kind of thing as a random one and the ranges live in one place.

**3. Producers draw after the visitor producer.** In `loop.ts` they are added after `VisitorChangeProducer`, so the visitor events of a given seed and tick do not change. Each draws its chance first and only then the details. Chances are constants (0.04, 0.015, 0.03) at the top of their files.

**4. Modifiers are applied in `EventSystem`, used in `StallSystem`.** Applying `stall_boost` appends `{ factor, expiresAtTick: state.tick + durationTicks }` (checking the stall exists). In `updateStalls(ctx)` a modifier is active at tick `t` when `expiresAtTick > t`. A stall's effective attractiveness is `baseAttractiveness × product(active factors)`; the share is that over the sum, as now. The returned stalls keep only modifiers still active at `t + 1`.

**5. Treat doubles progress.** `completeWork(tasks, workers = [], tick = 0)`: a task's countdown is 2 when its assignee is a worker with `treatUntilTick > tick`, else 1. `makeWork` passes the workers and `ctx.state.tick`. Defaults keep existing callers and tests as they are. A worker's expired `treatUntilTick` is left as it is (harmless, compared with the tick).

**6. The viewer derives the visuals from the frame.** `ViewState` gains optional `modifiers` on stalls and `treatUntilTick` on workers; `buildScene` marks `boosted` (some modifier with factor > 1 and `expiresAtTick > tick`) and `treated`; the draw functions add the stars and the glow. Narration maps reasons and kinds to sentences in one table.

**7. Debug triggers reuse the inputs.** `boost_stall`, `weather`, `treat_worker` inputs go through `inputsToEvents` with the same builders. `inputsToEvents` stays free of the tick because the events carry durations, not expiry ticks.

## Risks / Trade-offs

- **Changes the sim's selling and work rules.** → Only active when an event has happened; tests show unchanged behaviour for a market without modifiers or treats.
- **Odds are a first guess.** → Constants in one place; the debug buttons let you see each event at once.
- **A boost changes shares, not total sales.** → Intended and keeps the "shares add up to 1" rule.
