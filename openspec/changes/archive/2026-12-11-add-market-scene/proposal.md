# Proposal

## Why

The live viewer is a dashboard of numbers. The market needs to look like the concept art: a night-time plaza with the tree in the middle, stalls around it, visitors walking, workers going to the stall they are working on, and a message line that says what just happened. This is the first version of that picture. It uses only what the sim already sends, so it can run today, and the layout and drawing code are the base for replacing shapes with real sprites later.

## What Changes

- A canvas scene in `apps/viewer`, drawn with plain shapes at a small pixel size and scaled up without smoothing, in the palette of the concept art (indigo and plum with gold and rose light). No images and no libraries.
- Fixed plaza layout: the tree in the centre, six stall slots around it, a fortune tent, a row of houses, and an arch gate. Each stall in the state takes a slot; unused slots show closed stalls with shutters (the future personal-app stalls). A stall shows its goods in proportion to its stock and a warning when it is nearly empty.
- Workers are figures: busy ones walk to the stall of their task, idle ones wait near the gate, a worker that is releasing is marked. Visitors are figures walking around the tree, one per visitor up to a cap.
- A HUD: title, the market clock, visitor and worker counts, and a message box at the bottom that narrates events in words ("A crowd of 5 visitors arrives", "Elf 5c26 joined the market").
- The market clock: the server adds a start time and tick length to the snapshot so the viewer can show a date and time. Without it (a recording file) the HUD shows the tick.
- The dashboard stays below the scene, in a collapsible section.

## Capabilities

### New Capabilities
- `market-scene`: what the scene shows for a tick and how it moves.

### Modified Capabilities
- `market-server`: the snapshot also carries the clock.

## Impact

- Code: new modules in `apps/viewer/src/` (layout, narration, clock, scene model, drawing) and changes to `viewer.ts`, `index.html`; `apps/server/src/server.ts` (snapshot) and `main.ts` (`DAY_START`).
- No new dependencies. No change to the sim, `runLive`, the recorders or the frame shape.
- Recording and replay: nothing new is recorded; the scene is drawn from the same frames, so a recorded day replays as a picture the same way. Stall positions are the viewer's layout, not part of the recording (the sim has no positions yet), so a layout change redraws old recordings differently.

## Out of Scope

- Sprites, tilesets, animation frames, sound and any art assets; shapes only.
- Positions in the sim, pathfinding, and visitors as individuals in the sim (the count is drawn as figures).
- Manager portraits, cursors, emotes, sliders, the garland-by-commit tree, ornaments and the tent dialogue.
- Day and night changes, weather and falling snow.
- Click interaction and any input from the browser.
