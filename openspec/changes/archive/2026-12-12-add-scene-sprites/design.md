# Design

## Context

The canvas is 960 by 540 and drawn at 3 times a 320 by 180 scene. Generated pixel art is never on a clean grid, so it is scaled to exactly the device resolution once, offline, and drawn 1:1 at run time with smoothing off.

## Decisions

**1. An atlas built offline.** `build_assets.py` keys out the magenta (with an erosion step against the pink fringe), finds the separate sprites on each sheet by connected regions (parts that belong together are merged by growing the mask), scales each group by one factor so relatives keep their sizes, scales colour and coverage separately (no magenta bleed), makes edges hard, reduces all sprites to one 96-color palette without dithering and packs them into rows. The script asserts how many sprites it finds on each sheet, so a bad sheet fails loudly.

**2. One density for everything.** The background is remade at 960 by 540 and drawn into the 320 by 180 scene, so it is 1:1 on the device, like the sprites.

**3. The atlas is data.** `sprites.json` has the scale and, for each name, its rectangle in the atlas (`x`, `y`, `w`, `h` in device pixels) and its size in logical pixels (`dw`, `dh`). `drawSprite(ctx, atlas, name, x, y)` draws it with its bottom centre at `x, y`; a missing name draws nothing. Parsing checks the shape and ignores bad entries.

**4. The scene decides, the atlas only draws.** `SceneState` gets an optional `sprites`. With it, `drawScene` uses sprites for stalls, the tree, visitors and elves; without it the rectangle drawing stays. The same model (`SceneModel`) drives both, so nothing in the sim or the model changes.

**5. Which sprite.** Stalls: look `slot % 4`, open for a stall and closed for an empty slot. Visitors: `index % 8`. Elves: level 1 uses elf 0 or elf 1 by the sum of the id's characters, level 2 elf 2, level 3 elf 3. Baubles: `floor(lights / 4)` up to 12, bauble style `i % 6`, placed on a deterministic spiral inside the tree's outline.

**6. Layout.** A stall is 40 by 37 logical pixels (the sprites are 40 by 38). Slots: (38,54), (38,97), (242,54), (242,97), (94,50), (186,50); work points beside or below them, clear of every stall and the tent. The tree stays at base (160,104). The existing layout tests (inside the ground, no overlaps, visitors out of stalls) are kept and run against the new numbers.

## Risks / Trade-offs

- **Sprites from a generator are slightly uneven** (a barrel pixel may be 1.7 device pixels). Accepted; they look crisp at the scene's size.
- **The drawn tent no longer matches.** It is the one old-style piece left until a tent sprite exists.
- **A stall's look depends on its slot, not on what it sells.** The sim has no product on a stall yet.
