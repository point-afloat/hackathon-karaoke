# Proposal

## Why

The ground now looks right, but the stalls, tree, visitors and elves are still rectangles. The generated sheets (stalls open and closed, tree with baubles and presents, townsfolk, elves, props) match the concept art. This change cuts them into one sprite atlas and draws the scene with them.

## What Changes

- `apps/viewer/assets/build_assets.py` (kept in the repo) cuts the sheets in `assets/source/` out of their magenta background and writes `assets/scene/sprites.png` (an atlas of 44 sprites at exactly 3 device pixels per logical pixel, one 96-color palette, hard edges) and `assets/scene/sprites.json` (each sprite's place in the atlas and its size in logical pixels). It also remakes `background.png` at 960 by 540, so the ground, the sprites and the HUD share one pixel density.
- The viewer loads the atlas and, once it is ready, draws:
  - stalls: an open stall sprite (one of four looks, by slot) for a stall in a slot, a closed one (same look) for an empty slot, with a thin stock bar under open stalls, the low-stock sign and the sparkles kept;
  - the tree as a sprite with baubles hung on it as the tree lights count grows (one bauble for every four lights, at most 12), the twinkling lights kept, and four presents at its foot;
  - visitors as one of eight townsfolk sprites (by figure index) with a small bob;
  - elves as the elf sprite for their level (level 1: a plain or a red-hat elf by id, level 2: the elf with the silver pin and clipboard, level 3: the crowned elf with the staff), keeping the treated glow and the releasing halo, and a speech bubble with three dots over an elf that is working;
  - two cats and a pigeon in the plaza as decoration.
  Until the atlas has loaded, or if it fails, the figures and stalls are drawn from rectangles as before.
- The layout fits the sprite sizes: stall footprint 40 by 37, new slots and work points, the tent and tree kept clear.
- The servers serve `.json` as well as `.png` under `/assets/scene/`.

## Capabilities

### Modified Capabilities
- `market-scene`: sprites for stalls, tree, visitors and elves, with the rectangle drawing as fallback.
- `market-server`: the scene folder also serves `.json`.

## Impact

- Code: `apps/viewer/src/sprites.ts` (new), `draw.ts`, `layout.ts`, `viewer.ts`, `serve.ts`; `apps/server/src/server.ts`; assets and `build_assets.py`.
- No change to the sim, what is recorded per tick, the day file or replay: the sprites depend only on what the frames already contain (stall slot, level, status, tick).

## Out of Scope

- The HUD frames and icons (a later change, using the UI sheet), the tent sprite (none was made; the drawn tent stays), the lantern and the fence and bench props, animated walking frames, sounds.
- Recolouring sprites or drawing the owner's name on a stall.
