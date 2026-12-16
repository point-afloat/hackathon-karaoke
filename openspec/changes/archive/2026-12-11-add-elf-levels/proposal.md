# Proposal

## Why

Elves that have been working in the market for a long time should show it. A session that keeps the market stocked for hours is a small hero, and the team should be able to see which elf has been at it, and cheer when one grows.

## What Changes

- An elf counts the refill tasks it has finished (`refills`) and has a `level` from 1 to 3 that follows that count: level 2 from 8 refills, level 3 from 25 refills. New elves start at level 1.
- When an elf reaches a higher level in a tick, that tick's events include a `worker_level_up` event with the elf and its new level. It is an instant event added by the worker system at the end of the tick, like the others it is in the frame.
- The scene shows a badge on elves of level 2 and 3 (a small silver pin for level 2, a gold pin with a sparkle for level 3), and the message box says when an elf levels up.
- The dashboard's worker list shows each elf's level.
- Levels are only a picture and a story for now: they change nothing about how the market works.

## Capabilities

### New Capabilities
- `elf-levels`: counting finished refills, the three levels and the level-up event.

### Modified Capabilities
- `market-scene`: the badge.
- `run-viewer`: the level in the list and the level-up message.

## Impact

- Code: `packages/sim` (`types/Worker.ts`, new `types/level.ts`, `WorkerSystem`, `loop.ts`, `SimEvent`, `formatTick`); `apps/viewer` (`recording.ts`, `view.ts`, `sceneModel.ts`, `draw.ts`, `narrate.ts`, `viewer.ts`).
- Changes the sim's worker handling: finished refills are counted per elf. No existing rule changes; nothing reads the level.
- Recording and replay: the count and the level are in the worker in every frame, and the level-up event is in the frame's events, so a replay shows the badges and the messages as they were. A day recorded before this change has workers without the fields; the viewer shows them as level 1. Frame shape and `SCHEMA_VERSION` are unchanged.

## Out of Scope

- Any effect of levels on the sim (faster work, bigger refills): they can be added later on top of the level.
- A level above 3, losing levels, and levels for time spent without working.
- Persistence beyond the day file (an elf that leaves and returns starts again).
