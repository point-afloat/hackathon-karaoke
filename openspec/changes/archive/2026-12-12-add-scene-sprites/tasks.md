# Tasks

Commands from `apps/viewer` and `apps/server`: `npx tsc --noEmit`, `npx vitest run`. The user asked not to be asked between tasks; stop only for a contradiction with the specs, an unexpected failure, or real secrets. Never read `.env` files.

## 1. The atlas

- [x] 1.1 `assets/build_assets.py` writes `scene/sprites.png`, `scene/sprites.json` and the 960 by 540 `background.png`. Verify: it runs, finds 8 stalls, 8 townsfolk, 4 elves, 9 props, the tree and its 14 decorations, and a preview of the atlas on a dark background shows clean edges with no magenta.

## 2. Loading and drawing sprites

- [x] 2.1 Add `sprites.ts` (`parseAtlas`, `loadAtlas`, `drawSprite`). Verify: tests show parsing of a good and a bad description, anchoring at the bottom centre with the logical size, nothing drawn for an unknown name, and a failed load giving no atlas.
- [x] 2.2 Fit `layout.ts` to the sprite sizes and update its tests. Verify: the ground, no-overlap, work-point and visitor tests pass with the new slots.
- [x] 2.3 Draw stalls, the tree, visitors, elves and the decorations from sprites in `drawScene` when an atlas is given, and load it in `viewer.ts`. Verify: tests show open and closed stall sprites, the stock bar, baubles at 8 and 48 lights, a sprite per visitor and per elf level, the bubble while working, and the old drawing unchanged without an atlas.

## 3. Serving

- [x] 3.1 Serve `.json` under `/assets/scene/` in the server and in `serve.ts`. Verify: tests show the JSON with `application/json` and 404 for the other cases.

## 4. Check

- [x] 4.1 Run `npx tsc --noEmit`, `npx vitest run` and the viewer build in all packages, `openspec validate add-scene-sprites`, and a screenshot of a live market with stalls, elves and visitors. Verify: all succeed and the screenshot shows sprites for everything except the tent.
