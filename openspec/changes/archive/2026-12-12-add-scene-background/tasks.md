# Tasks

Commands from `apps/viewer` and `apps/server`: `npx tsc --noEmit`, `npx vitest run`. The user asked not to be asked between tasks; stop only for a contradiction with the specs, an unexpected failure, or real secrets. Never read `.env` files.

## 1. Layout

- [x] 1.1 Fit `layout.ts` to the picture (stall slots with work points, tree, tent, idle spots, smaller visitor ellipse, pushing visitors out of stalls and the tent). Verify: tests show every slot, the tree, the tent and the idle spots inside the plaza area, no overlaps between stalls, the tent and the tree, and all 60 visitors outside every stall and the tent over a full period.

## 2. Drawing and loading

- [x] 2.1 Add the optional background to `drawScene` and load the image in `viewer.ts`. Verify: tests show the image drawn once with no ground, house, gate, lamp or garland, and the old drawing unchanged without it.

## 3. Serving

- [x] 3.1 Serve `/assets/scene/<name>.png` in the server and in `serve.ts`. Verify: tests show the PNG with `image/png`, 404 for traversal, other extensions and other folders.

## 4. Check

- [x] 4.1 Run `npx tsc --noEmit`, `npx vitest run` and the viewer build in all packages, `openspec validate add-scene-background`, and take a screenshot of a live market with stalls, workers and visitors. Verify: all succeed and the screenshot shows the new ground with the stalls, tree and tent standing on it.
