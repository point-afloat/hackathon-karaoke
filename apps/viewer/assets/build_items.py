#!/usr/bin/env python3
"""Cuts the icons of the goods that stalls sell out of the sheet in source/ into ui/item_<id>.png.

  python3 build_items.py

The sheet has nine icons on magenta in a 3 by 3 grid, read left to right and top to bottom (the ids are in ITEMS, the same as in
packages/sim/src/goods/goods.ts). Each is scaled so its longer side is SIZE pixels, with hard edges, for the shop rows and the wardrobe.
"""
import os
import sys

from PIL import Image

from build_assets import components, cut, rows

HERE = os.path.dirname(os.path.abspath(__file__))
SHEET = os.path.join(HERE, "source", "Winterliche Pixelart-Ikonen im 3x3-Raster.png")
OUT = os.path.join(HERE, "ui")
SIZE = 48
# two more icons on their own sheet, one row: the wooden horse and the book of stars
MORE = os.path.join(HERE, "source", "Pixelkunst_ Schaukelpferd und Zauberbuch.png")
MORE_ITEMS = ["wooden_horse", "book_of_stars"]
ITEMS = ["mulled_wine", "roasted_almonds", "buche_de_noel", "cheese", "red_scarf", "green_hat", "candle_lantern", "sirius", "polaris"]


def main() -> int:
    img = Image.open(SHEET).convert("RGB")
    mask, boxes = components(img, merge=20, min_area=900)
    grid = [b for band in rows(boxes, gap=150) for b in band]
    if len(grid) != len(ITEMS):
        print(f"expected {len(ITEMS)} icons, found {len(grid)}", file=sys.stderr)
        return 1
    for name, box in zip(ITEMS, grid):
        longer = max(box[2] - box[0], box[3] - box[1])
        icon = cut(img, mask, box, SIZE / longer)
        icon.save(os.path.join(OUT, f"item_{name}.png"), optimize=True)
        print(f"item_{name}.png {icon.size}")
    img = Image.open(MORE).convert("RGB")
    mask, boxes = components(img, merge=20, min_area=900)
    boxes = sorted(boxes, key=lambda b: b[0])
    if len(boxes) != len(MORE_ITEMS):
        print(f"expected {len(MORE_ITEMS)} icons on the second sheet, found {len(boxes)}", file=sys.stderr)
        return 1
    for name, box in zip(MORE_ITEMS, boxes):
        longer = max(box[2] - box[0], box[3] - box[1])
        icon = cut(img, mask, box, SIZE / longer)
        icon.save(os.path.join(OUT, f"item_{name}.png"), optimize=True)
        print(f"item_{name}.png {icon.size}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
