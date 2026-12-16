# Design

## Context

The viewer receives, for a position, a `TickView` (tick, visitors, stalls with stock, workers with status, tasks, events) built from the frames of a recording or a live feed. The sim has one stall, a visitor count and no positions. A concept image exists (plaza, tree in the centre, stalls around it, tent, arch gate, HUD, message box). Chrome is installed, so the drawn scene can be screenshotted and looked at. See proposal.md for scope.

## Goals / Non-Goals

**Goals:**
- A scene that looks like the concept art in shape and colour, driven only by the existing data.
- Logic that can be tested without a browser; only the final drawing calls need a browser to see.

**Non-Goals:**
- Sprites, sim positions, interaction, weather, day and night (see proposal.md).

## Decisions

**1. A 320 by 180 canvas scaled to 960 by 540 with `image-rendering: pixelated`.**
Drawing at a low resolution with `fillRect` gives the pixel look without assets. Text uses a small monospace font, which is the one part that stays soft. An alternative was drawing at full size; rejected, because the pixel look is the style target.

**2. Fixed layout in one `layout.ts`.**
Constants for the tree, tent, houses, gate, six stall slots (each with a counter rectangle and a `work` point in front of it) and the idle spots near the gate. Stalls take slots in state order. The layout is the viewer's invention and not part of the recording (stated in proposal.md); moving things is a one-file change.

**3. Pure model first, drawing second.**
- `buildScene(view)` returns what to draw: stalls with slot, fraction and low flag; the closed slots; how many stalls did not fit; workers with their target place (the work point of their task's stall, or an idle spot) and status; the visitor figure count (capped at 60); HUD numbers.
- `visitorPosition(index, seconds)` gives a figure's place from its index and time: an ellipse around the tree with a per-figure radius, phase and speed, so the crowd moves without any per-visitor state.
- `stepToward(position, target, speed, dt)` moves a worker; a `Walkers` map keeps each worker's current place, starts newcomers at the gate and drops those that left.
- `narrate(event)` and `messagesUpTo(recording, position, n)` produce the message text from events, scanning backwards from the position, so scrubbing shows the right messages without keeping state.
- `formatClock(clock, tick, utc)` gives date and time from `startAt` plus the tick times `tickMs`; the page uses local time, tests use UTC.
Drawing functions then only turn the model into `fillRect` calls.

**4. Drawing is split by thing and smoke-tested with a recording context.**
`drawBackground`, `drawHouses`, `drawTent`, `drawTree`, `drawStall`, `drawFigure`, `drawHud` and `drawScene` take a `CanvasRenderingContext2D`-like object. Tests pass a stub that records calls and check they do not throw for empty, normal and crowded scenes and that the text calls carry the title, clock and messages. How it looks is checked by screenshot, not by test.

**5. The tree's lights are a placeholder.**
The garland by commit is a later feature. For now the number of lights grows with the tick (one per 20 ticks, up to 48) and they twinkle with time, so the tree visibly fills through the day.

**6. A render loop runs the animation.**
`requestAnimationFrame` redraws the scene every frame from the current selection (recording, position, clock), advancing walkers by the frame time. The dashboard keeps redrawing only on selection changes, as before, and sits in a `<details>` below the scene.

**7. The clock comes from the server.**
The snapshot (both `/api/state` and the stream's first event) gets `clock: { startAt, tickMs }`. `startAt` defaults to the server's start time and can be set with `DAY_START` (an ISO time) so the HUD can show the day starting at 10:00 on the 16th. A recording file has no clock, so the HUD shows the tick. `LiveFeed` keeps the clock from the snapshot.

**8. Tasks carry `stallId` into the view.**
The viewer's types and `TickView` get the optional `stallId` of a task so a busy worker can walk to the right stall; a test checks the sim's real type still fits.

## Risks / Trade-offs

- **Shapes will not match the concept art's detail.** → Accepted; the structure, palette and motion are what carries over, and sprites can replace the draw functions without touching the model.
- **Drawing quality can only be judged by eye.** → Screenshots with headless Chrome are part of the integration task; the pure model is covered by tests.
- **Visitor figures are decoration.** They do not correspond to individual visitors, so a figure may appear to walk through a stall. → Their orbit stays clear of the stall slots.
- **The layout is not in the recording.** Changing it changes how old recordings look. → Stated; acceptable until the sim has positions.
- **Local time in the HUD.** Players in different time zones see different times. → The day start is an instant, so all see the same moment in their own zone; a fixed zone can be added later.
