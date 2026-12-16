# Proposal

## Why

The scene is drawn from rectangles and looks flat next to the concept art. The first generated asset, the snowy market square at night (houses, trees with fairy lights, wall, arched gate, lanterns, bunting, cobblestones with warm light pools), matches the target. It becomes the ground of the scene; the stalls, the tent, the tree, the people and the HUD are still drawn by code on top of it.

## What Changes

- `apps/viewer/assets/scene/background.png`, 320 by 180 pixels, made from the generated 1672 by 941 image (kept in `assets/source/`): scaled to the scene grid with a box filter and reduced to 48 colors without dithering.
- The viewer loads it once and, when it is ready, draws it as the first layer instead of the drawn ground, houses, gate, lamps and garlands. Until it has loaded (or if it fails to load) the old drawn background is used, so nothing breaks.
- The layout is fitted to the picture: new stall slots in the open plaza (two columns of two on the sides and one on each side of the tree at the top), the tree and the tent moved, the idle spots moved inside the plaza. The visitors still walk around the tree, but are kept out of the stalls and the tent.
- The server and the local viewer server serve the images under `/assets/scene/<name>.png` (only that pattern, nothing else on disk).

## Capabilities

### Modified Capabilities
- `market-scene`: the scene has a background image layer and a layout that fits it.
- `market-server`: the scene images are served.

## Impact

- Code: `apps/viewer/src/layout.ts`, `draw.ts`, `viewer.ts`, `serve.ts`; `apps/server/src/server.ts`; new asset files.
- No change to the sim, what is recorded per tick, the day file or replay. The layout is the viewer's own and is not part of a recording.

## Out of Scope

- New art for stalls, the tree, the tent, people, props and the HUD (later assets), the HUD redesign and the pop-up panels.
- Animated lamp glow and snowfall over the image.
- Putting the image data in the recording: the day is still replayed by drawing the frames.
