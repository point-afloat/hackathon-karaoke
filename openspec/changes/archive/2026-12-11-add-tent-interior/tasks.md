# Tasks

Commands run from `apps/viewer`. Use `npx tsc --noEmit` and `npx vitest run` (the `test` script is watch mode).

## 1. Interior logic

- [x] 1.1 Add `tent.ts`: regions with `hitTest`, `canvasPoint`, the fortune list, `TentState`, `initialTent()` and pure `click`. Verify: tests show each region hit at a point inside it and nothing outside, two fortune clicks giving different fortunes and the list wrapping, candles toggling out and on, a cat click adding hearts, an hourglass click setting the flip time and a second one restarting it, and `canvasPoint` mapping a scaled box.

## 2. Drawing

- [x] 2.1 Add `drawTentInterior(ctx, state, seconds)` and the back button, drawing the things at the region rectangles. Verify: tests with the stub context show no throw in every state, candle flames only when lit, hearts only while the state has them, the fortune text only when set, and the back button always drawn.

## 3. Wiring

- [x] 3.1 In `viewer.ts`: click on the canvas enters the tent from the plaza, clicks inside call `click` or leave on "back", Escape leaves, the cursor follows `hitTest`, and the HUD is drawn over the interior. Verify: `npx tsc --noEmit`, `npx tsc -p tsconfig.build.json`, viewer tests, and `grep -R "packages/sim" dist` empty.

## 4. Look and check

- [x] 4.1 Screenshot the interior with headless Chrome through the DevTools script (enter by evaluating a click, click the ball and the cat), view the images and fix what looks wrong. Verify: the screenshots show the interior, a fortune and the back button.
- [x] 4.2 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim`, `packages/shared`, `apps/viewer`, `apps/server`, and `openspec validate add-tent-interior`. Verify: all succeed.

## Workflow follow-up

- Archive the change after review.
