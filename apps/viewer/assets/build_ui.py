#!/usr/bin/env python3
"""Cuts the UI sheet in source/ into the frames and icons of the HUD in ui/.

  python3 build_ui.py

The sheet has 12 things on magenta: two plates, the message box, a round and a square frame,
and seven square tiles with an icon. The title plate comes with a laurel on each side, which is
cut off into two pictures of their own. Every picture is scaled by FACTOR with hard edges and
written to ui/<name>.png; ui/ui.json lists each one's size, for the page's CSS (border-image).
"""
import json
import os
import sys

import numpy as np
from PIL import Image

from build_assets import cut, components

HERE = os.path.dirname(os.path.abspath(__file__))
SHEET = os.path.join(HERE, "source", "Pixel-Art UI-Asset-Sheet in Pfirsich und Pflaume.png")
POSTER = os.path.join(HERE, "source", "Hackathon Karaoke Poster.png")
POSTER_WIDTH = 800
OUT = os.path.join(HERE, "ui")
FACTOR = 0.5  # the sheet is about twice as large as the frames are drawn on the page

TILES = ["snowflake", "briefcase", "star", "gear", "coin", "star_lit", "star_dim"]
ICON_TILES = {"snowflake", "briefcase", "star", "gear", "coin"}


def band(box):
    """Which row of the sheet a thing is in: 0 plates, 1 boxes, 2 tiles."""
    return 0 if box[1] < 260 else 1 if box[1] < 570 else 2


def longest_run(row):
    """(start, end) of the longest run of True in a row, or None."""
    best, run_start = None, None
    for x, on in enumerate(list(row) + [False]):
        if on and run_start is None:
            run_start = x
        if not on and run_start is not None:
            if best is None or x - run_start > best[1] - best[0]:
                best = (run_start, x)
            run_start = None
    return best


def split_title(mask, box):
    """The title plate and its two laurels. The plate's straight sides are the same on most rows
    (a laurel's stem touches it on a few), so its edges are the most common run ends."""
    x0, y0, x1, y1 = box
    runs = {}
    for y in range(y0 + 20, y1 - 20):
        run = longest_run(mask[y, x0:x1])
        if run and run[1] - run[0] > 600:
            runs[run] = runs.get(run, 0) + 1
    assert runs, "could not find the title plate"
    (start, end), _ = max(runs.items(), key=lambda item: item[1])
    left, right = x0 + start, x0 + end
    return (left, y0, right, y1), (x0, y0, left, y1), (right, y0, x1, y1)


def main():
    os.makedirs(OUT, exist_ok=True)
    img = Image.open(SHEET).convert("RGB")
    mask, boxes = components(img, merge=3)
    assert len(boxes) == 12, f"expected 12 things on the UI sheet, found {len(boxes)}"
    ordered = sorted(boxes, key=lambda b: (band(b), b[0]))
    top = [b for b in ordered if band(b) == 0]
    mid = [b for b in ordered if band(b) == 1]
    tiles = [b for b in ordered if band(b) == 2]
    assert (len(top), len(mid), len(tiles)) == (2, 3, 7), f"unexpected layout {(len(top), len(mid), len(tiles))}"

    things = {"clock_plate": top[0]}
    title, laurel_l, laurel_r = split_title(mask, top[1])
    things.update({"title_plate": title, "laurel_left": laurel_l, "laurel_right": laurel_r})
    things.update({"message_box": mid[0], "frame_round": mid[1], "frame_square": mid[2]})
    things.update({f"tile_{n}": b for n, b in zip(TILES, tiles)})

    # the icons without their frame, for the plates: the inside of each tile, which has the same
    # plum as the plates, so it sits in them without a seam
    ICON_INSET = 14
    icons = {f"icon_{n}": b for n, b in zip(TILES, tiles) if n in ICON_TILES}

    sizes = {}
    for name, box in icons.items():
        x0, y0, x1, y1 = (int(v) for v in box)
        inner = cut(img, mask, (x0, y0, x1, y1), FACTOR).crop((ICON_INSET, ICON_INSET, round((x1 - x0) * FACTOR) - ICON_INSET, round((y1 - y0) * FACTOR) - ICON_INSET))
        inner.save(os.path.join(OUT, f"{name}.png"), optimize=True)
        sizes[name] = {"w": inner.width, "h": inner.height}
    for name, box in things.items():
        # the title plate's mask also holds the laurels: cut only the box, and clear the rest
        picture = cut(img, mask, tuple(int(v) for v in box), FACTOR)
        picture.save(os.path.join(OUT, f"{name}.png"), optimize=True)
        sizes[name] = {"w": picture.width, "h": picture.height}
    # the sign-in page: the poster, scaled down to a page-sized picture (3:4, 800 px wide)
    if os.path.exists(POSTER):
        poster = Image.open(POSTER).convert("RGB")
        poster = poster.resize((POSTER_WIDTH, round(poster.height * POSTER_WIDTH / poster.width)), Image.LANCZOS)
        poster.save(os.path.join(OUT, "signin.png"), optimize=True)
        sizes["signin"] = {"w": poster.width, "h": poster.height}
    with open(os.path.join(OUT, "ui.json"), "w") as fh:
        json.dump({"factor": FACTOR, "images": sizes}, fh, indent=1)
    print(f"{len(sizes)} UI pictures in {OUT}")
    for n, s in sizes.items():
        print(f"  {n:15} {s['w']:>4} x {s['h']}")


if __name__ == "__main__":
    sys.exit(main())
