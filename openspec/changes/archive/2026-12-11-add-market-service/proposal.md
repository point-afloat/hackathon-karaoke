# Proposal

## Why

Today the number of visitors is a random walk with no link to the market: it drifts up and up (it reached 179 in a test) whatever the elves do. The game should reward good service: a market with full stalls and elves keeping up draws a bigger crowd, and one with empty stalls and waiting refills a smaller one. That makes the work of the elves, and so the sessions of the team, visible in the crowd.

## What Changes

- A **service score** from 0 to 1, computed from the state at the end of each tick: how full the stalls are (70%) and how few refill tasks are waiting for an elf (30%).
- The visitors **follow the service**: each tick the count moves a few steps towards a target that grows with the score, from a small minimum (so the market never empties, in keeping with the cozy tone) to a maximum crowd. The random visitor events and the cozy weather stay: they are gusts on top, and the count then settles back.
- The service score is kept in the state, so every frame carries it. The console line shows it when present.
- The viewer shows a small cheer meter (five stars) in the scene's HUD.

## Capabilities

### New Capabilities
- `market-service`: the service score and how it steers the visitors.

### Modified Capabilities
- `market-scene`: the cheer meter.

## Impact

- Code: `packages/sim` (new `systems/market/Service.ts`, `types/simstate.ts`, `loop.ts`, `formatTick`); `apps/viewer` (`recording.ts`, `view.ts`, `sceneModel.ts`, `draw.ts`).
- This changes the sim's own visitor logic: the visitor count is now also moved by the service at the end of each tick. Random events and inputs still change it as before. The numbers (weights, minimum 5, maximum 60, step size) are first guesses in one file.
- Recording and replay: the score and the visitors are in every frame's state. Nothing else is needed to replay. The initial state of a seed does not carry a score (it appears from the first tick), so existing seeds start as before. Frame shape and `SCHEMA_VERSION` are unchanged; the viewer treats a missing score as unknown.

## Out of Scope

- Other inputs to the service (the number of elves, levels, goods that are not stock) and different visitor kinds.
- Changing how much visitors buy, or the stalls' shares.
- Making the visitors leave in anger: the pull is only a drift, and never below the minimum.
