# Proposal

## Why

The market is something the team watches all day. Looking at it is nice, but they should also be able to step into it. The fortune-teller tent is the first place to do that: clicking it opens an interior scene (fortune teller, crystal ball, cat, candles, hourglass) with a few things to click, after your concept picture of the tent.

## What Changes

- Clicking the tent on the plaza opens the tent interior for that viewer. A way back to the plaza is always visible (a back button, and the Escape key).
- The interior is drawn on the same canvas with shapes only, in the palette of the plaza.
- Clickable things: the crystal ball shows a fortune in a speech box; the cat purrs (hearts rise); the candles go out and are lit again; the hourglass flips and runs out in a few seconds.
- The pointer changes to a hand over something clickable, in the plaza (the tent) and inside.
- The plaza keeps running while a viewer is inside: the HUD and the message box stay visible, and the live feed continues.

## Capabilities

### New Capabilities
<!-- None. -->

### Modified Capabilities
- `market-scene`: the tent can be entered and has things to click.

## Impact

- Code: `apps/viewer` only (`layout.ts`, new `tent.ts` for hit regions, fortunes and interior state, `draw.ts`/new `drawTent` interior, `viewer.ts`, `index.html`).
- No change to the sim, the server, the frame shape or any file format.
- Recording and replay: nothing enters the sim or a recording. What a viewer does inside the tent is personal to their browser and is not shared, stored or replayed.

## Out of Scope

- Interiors for the normal stalls, and any interaction that changes the shared market (inputs to the sim): that would add an input type to the sim and needs a design of its own.
- Sound, text input, several fortune tellers, and fortunes that depend on the market's state.
- Touch gestures beyond a tap, and keyboard navigation of the clickable things.
