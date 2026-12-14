# Design

## Context

The viewer draws a 320x180 canvas shown at 3x, from a pure scene model, in `requestAnimationFrame`. `layout.ts` holds the places (`TENT` is a rect on the plaza). There is no input handling on the canvas yet. See proposal.md for scope.

## Goals / Non-Goals

**Goals:** a first interior that feels like the concept picture; pure logic that is testable without a browser.
**Non-Goals:** shared effects, other stalls (see proposal.md).

## Decisions

**1. Interior state is a small pure model in `tent.ts`.**
`TentState = { fortune?: string, fortuneCount, candlesLit, hearts: {x, bornAt}[], hourglassFlippedAt?: number }` and pure functions `click(state, region, nowSeconds) -> TentState`, `hitTest(point) -> Region | undefined`. Time is passed in, so tests need no clock. Fortunes are a fixed list; the n-th click gives item `n % list.length`, so they are different until the list is used up and need no randomness.

**2. Regions are rectangles in canvas coordinates.**
`hitTest` returns `"ball" | "cat" | "candles" | "hourglass" | "back"` for the first rectangle containing the point. The same rectangles are used for drawing the things and for hit-testing, so they cannot drift apart. The back button is a drawn region too (the canvas fills the page's scene, so there is no HTML overlay to keep in step).

**3. Screen to canvas coordinates.**
`canvasPoint(event, rect)` maps a pointer position to 0..320 by 0..180 from the element's bounding box, so it also works if the browser scales the canvas.

**4. A mode in the viewer, not in the scene model.**
`viewer.ts` keeps `mode: "plaza" | "tent"` and the `TentState`. `drawScene` stays as it is; in tent mode the loop calls `drawTentInterior` and then the same `drawHud`. Mode and state live in the browser only.

**5. Pointer feedback.**
On `pointermove` the viewer sets the cursor to `pointer` when `hitTest` (inside) or the tent rect (plaza) contains the point.

**6. The picture is made of shapes.**
Curtains with gold fringe, two lanterns, hanging stars, a table with a cloth, the crystal ball with a moon, candles, an hourglass, a cat, a book stack, and the fortune teller drawn as a figure in a purple shawl. It will not match the concept picture's detail; a pass by eye with a screenshot decides when it is good enough.

## Risks / Trade-offs

- **Looks:** shapes cannot reach the concept art. → Checked by screenshot; a later change can swap in sprites.
- **Time while inside:** the hourglass and hearts use animation time, which keeps running. → Intended.
