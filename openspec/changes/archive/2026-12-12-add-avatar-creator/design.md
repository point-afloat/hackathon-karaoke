# Design

## Decisions

**1. Masks from the sprites, tuned per look.** `build_assets.py` writes `scene/elf_masks.png`, laid out exactly like the elf sprites in the atlas, one channel per item (R hat, G scarf, B coat). A pixel is in a region when it is inside that item's area (a box per look, in fractions of the sprite's size, tuned by looking at the result) and its colour is a garment colour (red or green hue with enough saturation), so skin, hair, belt, boots and the bag are never touched. A script check asserts every look has pixels in all three regions.

**2. Recolour at load, in the viewer.** A pure function `recolor(pixels, mask, colours)` shifts the hue of the pixels of each region to the hue of the chosen colour and keeps their lightness; cream and gold also change saturation. It works on `Uint8ClampedArray`, so it is tested without a browser. `ElfPainter` builds an offscreen canvas for a `(look, hat, scarf, coat)` once and keeps it in a map.

**3. One palette.** `AVATAR_COLOURS` (8 entries, each with a name, a hue and a saturation factor) lives in `packages/shared/src/avatar.ts` and the server validates with it. The viewer is built on its own (nothing outside `src` goes into `dist`), so it keeps a copy of the names and hues, and a viewer test compares the copy with the shared table.

**4. The store.** `AvatarStore` (`node:sqlite`, like the brief store) keeps `user_id`, `login`, `look`, `hat`, `scarf`, `coat`, `updated_at`. `GET /api/avatar` answers the player's own avatar or 404; `POST` validates `look` (0 to 3) and the three colours (0 to 7), same origin and the per-player rate limit as the preferences, and answers 200 with the stored avatar. The login is the key people see.

**5. Public in the players list.** `GET /api/players` gains `avatar: { look, hat, scarf, coat }` per player that has one. It is matched to the worker by the same id as the hook and the preferences (from the login).

**6. Drawing.** `drawWorkerSprite` asks the painter for the player's elf when the worker has an avatar and the atlas has masks, and falls back to `elfSprite` otherwise. The level badge is drawn over the head for level 2 and 3.

**7. The creator.** A panel of the HUD with four look buttons, three rows of eight colour swatches, a preview at 3x and a save button. It opens by itself on the first sign-in (no avatar yet) and from the gear panel later.

## Risks / Trade-offs

- Hue-shifting can look wrong on very dark or very light parts (white fur trim, gold buckles): those are outside the garment hue range and stay unchanged by design.
- A look whose hat and coat touch (the same colour, no outline between them) needs a clean box split; I tune it per look and check it by eye.
- Four players, four combinations: the cache stays tiny.
