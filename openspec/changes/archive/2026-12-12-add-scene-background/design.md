# Design

## Context

The scene is 320 by 180 logical pixels drawn at 3 times. The generated plate is 1672 by 941, so about 5.2 pixels per logical pixel, close to the 5 pixels per logical pixel of the concept art. Walls, lamps and the gate are part of the picture; the stalls, tent, tree and people are not.

## Decisions

**1. Process the image once, offline.** `BOX` resampling to 320 by 180, then median-cut to 48 colors without dithering. The result is a committed PNG; the source stays in `assets/source/`. A second density (the image at 960 by 540) would clash with the sprites, which are on the 320 by 180 grid.

**2. Draw it when it is ready.** `drawScene` takes an optional `background` (a `CanvasImageSource`). With it, the image is drawn at 0,0 and the old background, houses, gate, lamps and garlands are skipped; without it nothing changes. The viewer passes it once the image has loaded and has a width. Tests of the fallback and of the image path use the stub context.

**3. The layout follows the picture.** The open plaza is about x 30 to 290 and y 56 to 132. Stall slots (44 by 30): (36,56), (36,100), (240,56), (240,100) at the sides with a 14-pixel walkway between each pair, and (92,54), (184,54) below the bunting on each side of the tree. Work points are placed in the free spots beside or in front of each stall. The tree base is at (160,104), in front of the gate; the tent is at (84,98) on the left; idle spots fill the area in front of the gate.

**4. Visitors avoid stalls by being pushed out.** The ellipse around the tree is smaller, and `visitorPosition` ends with a step that moves a point inside a stall or the tent to just outside its nearest edge. It stays a pure function of index and time, so visitors still need no state, and they gather at the fronts of the stalls.

**5. Serving images.** `GET /assets/scene/<name>.png` with `<name>` matching `[a-z0-9_-]+`, from `staticDir/assets/scene/`, content type `image/png`. Anything else stays 404, so no path from the request reaches the disk.

## Risks / Trade-offs

- **The old drawn stalls look rough on the new ground.** They are replaced by generated art in the next assets; the layout reserves their footprints.
- **The tent and the tree overlap the baked-in lamp posts at places.** The lamp posts are part of the image; stalls are drawn over them. Accepted for now.
