# Proposal

## Why

The market only has one kind of random event (visitors arriving or leaving), so the day is quiet. The game should feel cozy and funny, and give the team small things to notice and smile about: a cat in a stall window, a gingerbread breeze, an elf given cocoa. Everything that happens must be kind: nothing takes goods away, scares guests off or punishes an elf.

## What Changes

- Three new kinds of random event, all instant events that leave their lasting effect in the state:
  - `stall_boost`: a stall is suddenly popular for a while (a cat in the window, a street musician, a mention in the paper). It carries a reason, a factor above 1 and a duration; applying it adds a modifier to the stall.
  - `weather`: a cozy market-wide moment (soft snow, a starry sky, a gingerbread breeze) that brings a few more visitors.
  - `worker_treat`: an elf is given a treat (hot cocoa, gingerbread, a knitted scarf) and works twice as fast for a while.
- Producers for them, drawing from the tick's rng after the existing visitor producer, so the existing visitor events stay as they are.
- Stall sales use the modifiers: a stall's effective attractiveness is its base times the factors of its active modifiers, and shares still add up to 1. A boosted stall takes a larger share of the visitors; the others a smaller one, so total sales do not grow. Expired modifiers are removed.
- Task progress counts double for an elf with an active treat.
- Test inputs for each (`boost_stall`, `weather`, `treat_worker`), debug actions and three buttons in the test controls, so each event can be made to happen on demand.
- The viewer says each event in words in the message box, shows a sparkle over a boosted stall, and a glow on an elf with a treat.

## Capabilities

### New Capabilities
- `cozy-events`: the three events, their effects and their random production.

### Modified Capabilities
- `sim-input`: inputs that trigger the events.
- `market-server`: the debug actions.
- `run-viewer`: the debug buttons and the narration.
- `market-scene`: the sparkle and the glow.

## Impact

- Code: `packages/sim` (new `systems/events/cozy.ts` and three producers, `SimEvent`, `Stall`, `Worker`, `EventSystem`, `StallSystem`, `WorkerSystem`, `loop.ts`, `SimInput`, `inputsToEvents`, `formatTick`); `apps/server` (`debugActions.ts`); `apps/viewer` (`recording.ts`, `narrate.ts`, `sceneModel.ts`, `draw.ts`, `debugPanel.ts`, `index.html`, `viewer.ts`).
- This changes the sim's own logic: event handling, how stalls sell, and how tasks count down. Every new rule is additive and only acts when one of the new events has happened; a tick in which none happened and no modifier or treat is active behaves as before.
- Recording and replay: the events are in the frames; their effects are in the state (stall modifiers, a worker's treat), which every frame carries in full. A new random producer changes the rng draws after the visitor producer, so a day recorded earlier does not match a new run of the same seed, which replay does not need (it plays recorded frames). The frame shape and `SCHEMA_VERSION` are unchanged.

## Out of Scope

- Levels of elves (the next change), and any unhappy event.
- Events that change the rules of the whole day, and chains of events.
- Sound, and a weather effect in the picture beyond the message.
- Tuning the odds beyond a first guess: they are constants in one place.
