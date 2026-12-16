# Tasks

Commands run from the named package folder. Use `npx tsc --noEmit` for types and `npx vitest run` for tests (the `test` script starts vitest in watch mode).

## 1. Clock from the server (`apps/server`)

- [x] 1.1 Add `clock: { startAt, tickMs }` to the snapshot of `/api/state` and the stream, with an option `startAt` (default: server start time) and `DAY_START` in `main.ts`. Verify: tests show a configured start and tick length in both, the default start being an ISO time, and the existing server tests still pass.

## 2. Viewer data (`apps/viewer`)

- [x] 2.1 Carry the task's `stallId` into `ViewState` and `TickView`. Verify: `npx tsc --noEmit` passes (including the sim compatibility test), and a `view` test shows the stall id on a task.
- [x] 2.2 Add `narrate(event)` and `messagesUpTo(recording, position, n)` in `src/narrate.ts`. Verify: tests cover crowd arriving and leaving with their size, a zero change giving no message, join and release naming the worker by its short id, an unknown event giving no message, and the last 3 messages when scrubbing to different positions.
- [x] 2.3 Add `formatClock(clock, tick, utc)` in `src/clock.ts`, and keep the clock in `LiveFeed.start`. Verify: tests show start 10:00 with 1000 ms at tick 90 giving 10:01:30 and the date and weekday, tick 0 giving the start, and a clock that survives `start` and is dropped by a snapshot without one.

## 3. Scene logic

- [x] 3.1 Add `layout.ts` (tree, tent, houses, gate, six stall slots with work points, idle spots), `visitorPosition`, `stepToward` and `Walkers`. Verify: tests show every slot and work point inside the canvas, a visitor's orbit staying outside every stall slot over a full period for all 60 indices, `stepToward` moving by speed times dt and never past the target, and `Walkers` starting a newcomer at the gate, moving toward targets, and dropping a worker that left.
- [x] 3.2 Add `buildScene(view)` in `src/sceneModel.ts`. Verify: tests show stalls taking slots in order with the fraction and the low flag at 20%, five closed slots for one stall, the number of hidden stalls for 8 stalls, the visitor cap at 60 for 200 visitors, a busy worker targeting the work point of its task's stall, an idle one an idle spot, and a releasing worker flagged.

## 4. Drawing

- [x] 4.1 Add `palette.ts` and the draw functions for the background (cobblestones, snow, stars), houses, tent, tree with lights, gate and lamps, with a recording stub context in tests. Verify: tests show each function runs without throwing and issues drawing calls, and the number of tree lights grows with the tick up to 48.
- [x] 4.2 Add `drawStall` (open with goods by fraction and the low sign, closed with shutters) and `drawFigure` for workers (with the releasing mark) and visitors. Verify: tests show more goods drawn for a full stall than a nearly empty one, the low sign only at or below 20%, and no throw for a worker at any status.
- [x] 4.3 Add `drawHud` (title, clock or tick, counts, message box) and `drawScene` composing everything. Verify: tests show the text calls carry the title, the clock text, the counts and up to 3 messages, and `drawScene` does not throw for no stalls, one stall, 8 stalls, 200 visitors and 30 workers.

## 5. Wiring

- [x] 5.1 Add the canvas (320 by 180, shown at 960 by 540, pixelated) and the collapsible dashboard to `index.html`, and a `requestAnimationFrame` loop in `viewer.ts` that draws the scene for the current selection in live and file mode. Verify: `npx tsc --noEmit` and `npx tsc -p tsconfig.build.json` pass, all viewer tests pass, `grep -R "packages/sim" dist` finds nothing, and no request for an image or font appears (the page references none).

## 6. Integration

- [x] 6.1 Run it and look: build the viewer, start the server with `DAY_START` set, post `SessionStart` for two sessions, take screenshots with headless Chrome at two moments, and view them. Verify: the screenshots show the plaza, tree, one open stall and five closed ones, figures, the HUD with the clock and a message about the joined worker; fix what looks wrong and take them again.
- [x] 6.2 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim`, `packages/shared`, `apps/viewer` and `apps/server`, and `openspec validate add-market-scene`. Verify: all succeed.

## Workflow follow-up

- Archive the change after review.
