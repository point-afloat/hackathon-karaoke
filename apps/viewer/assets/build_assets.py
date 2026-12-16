#!/usr/bin/env python3
"""Turns the generated sheets in source/ into the game's images in scene/.

  python3 build_assets.py

Sprites are cut out of their magenta (#FF00FF) background, scaled to exactly 5 device
pixels per logical pixel of the 320x180 scene (the canvas is drawn at 5x, 1600x900), reduced to
one palette without dithering, and packed into scene/sprites.png with scene/sprites.json.
The square itself becomes scene/background.png (1600x900).
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage

from build_masks import classify

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "source")
OUT = os.path.join(HERE, "scene")
SCALE = 5  # device pixels per logical pixel: the scene is drawn at 1600 by 900, like the concept art
PALETTE_COLORS = 96
OWN_COLOURS = ("bulb_",)  # keep their own colours: a shared palette turns the blue and green bulbs grey and orange

SHEETS = {
    "square": "Background_Market.png",  # the plaza without the lanterns at the bottom, so nothing overlaps the stalls
    "stalls": "Winterlicher Pixelmarkt mit acht Ständen.png",  # angled, facing right
    "stalls_front": "Verschneite Wintermarktstände im Pixelstil.png",  # straight, for the back row
    "stalls_more": "More_Stalls.png",  # eight more straight stalls: soup, scarves, mulled wine, potions, bread, cheese, books, wreaths
    "tree": "Verschneite Weihnachtsbaum-Pixelkunst-Sprite-Sammlung.png",  # only its baubles and presents are used now
    "tree_bare": "christmastree.png",  # the undecorated tree with the star, strung with lights by the viewer
    "bulbs": "lights1.png",  # 4 colours (rows) by 5 stages (columns): dim, lit, bright, big, sparkling
    "folk": "All_Townies.png",  # all 41 townsfolk in one style: 7 by 6, the last two are Howl and Sophie
    "elves": "Fröhliche Pixel-Elfen auf Pink.png",
    "props": "Winterliches Pixelkunst-Sprite-Set.png",
    "tent": "Magisches Winterzelt mit Kristallkugel.png",
    "snow": "snow.png",  # snowflakes: 6 big, 6 medium, 8 small, in rows, built from square blocks
}

# the rows of the choir sheet, top to bottom (the side poses face right, except the last, which faces left)
BEFANA_POSES = ("front", "back", "right", "left", "call")  # one row, left to right; the side poses face their own way
STALL_INSIDE_FILES = {0: "mulled_wine_stall_inside4.png", 1: "Zauberhafter Geschenke- und Sternenstand.png", 2: "baker3.png", 3: "Holzspielzeug im Sternenladen.png", 4: "magicshop_interior.png", 5: "cheeselady.png"}  # slot -> picture of the inside of that stall
BEFANA_FILE = "Pixelart-Spritebogen der grimmigen Befana.png"
CHOIR_POSES = ("front_sing", "front_smile", "back", "right_sing", "right_smile", "left_sing")

# one cat per sheet (magenta background, facing right; the viewer mirrors them), height in logical pixels
CAT_SHEETS = {
    "prop_cat_white_walk": ("Pixel-Katze mit flauschigem Schwanz.png", 9),
    "prop_cat_white_sit": ("Pixel-Katze mit eingerolltem Schweif.png", 10),
    "prop_cat_black_walk": ("Violetter Kater mit Rosenschal.png", 9),
    "prop_cat_black_lie": ("Niedliche Pixelkatze mit Schal.png", 7),
}


def keyed(image):
    """True where the pixel belongs to a sprite (not the magenta background)."""
    a = np.asarray(image.convert("RGB")).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    background = (r > 170) & (b > 170) & (g < 110) & (abs(r - b) < 90)
    mask = ~background
    mask = ndimage.binary_opening(mask, iterations=1)  # specks
    mask = ndimage.binary_erosion(mask, iterations=1)  # the pink fringe
    return mask


def components(image, merge=14, min_area=900):
    """Bounding boxes of the separate things on a sheet, with the sprite mask."""
    mask = keyed(image)
    grown = ndimage.binary_dilation(mask, iterations=merge)
    labels, n = ndimage.label(grown)
    boxes = []
    for i, sl in enumerate(ndimage.find_objects(labels), start=1):
        part = mask[sl] & (labels[sl] == i)
        if part.sum() < min_area:
            continue
        ys, xs = np.nonzero(part)
        box = (sl[1].start + xs.min(), sl[0].start + ys.min(), sl[1].start + xs.max() + 1, sl[0].start + ys.max() + 1)
        boxes.append(box)
    return mask, boxes


def cut(image, mask, box, factor):
    """One sprite as RGBA at `factor` of its size. Edges are hard: no half-transparent pixels."""
    x0, y0, x1, y1 = box
    rgb = np.asarray(image.convert("RGB"))[y0:y1, x0:x1].astype(float)
    alpha = mask[y0:y1, x0:x1].astype(float)
    w = max(1, round((x1 - x0) * factor))
    h = max(1, round((y1 - y0) * factor))
    # scale colour and coverage separately so the magenta never bleeds in
    a_img = Image.fromarray((alpha * 255).astype(np.uint8)).resize((w, h), Image.BOX)
    channels = []
    for c in range(3):
        premult = Image.fromarray((rgb[..., c] * alpha).astype(np.float32), mode="F").resize((w, h), Image.BOX)
        channels.append(np.asarray(premult))
    cover = np.asarray(a_img).astype(float) / 255.0
    out = np.zeros((h, w, 4), dtype=np.uint8)
    with np.errstate(divide="ignore", invalid="ignore"):
        for c in range(3):
            out[..., c] = np.clip(np.where(cover > 0, channels[c] / np.maximum(cover, 1e-6), 0), 0, 255)
    out[..., 3] = np.where(cover >= 0.5, 255, 0)
    return Image.fromarray(out, "RGBA")


def rows(boxes, gap=60):
    """Boxes ordered row by row, left to right inside a row."""
    ordered = sorted(boxes, key=lambda b: (b[1] + b[3]) / 2)
    bands, current = [], [ordered[0]]
    for b in ordered[1:]:
        if (b[1] + b[3]) / 2 - np.mean([(c[1] + c[3]) / 2 for c in current]) > gap:
            bands.append(current)
            current = [b]
        else:
            current.append(b)
    bands.append(current)
    return [sorted(band, key=lambda b: b[0]) for band in bands]


# The gate: x 128 to 192, y 119 to 164 of the scene. Its picture is cut out of the background, same
# pixels, so drawn in place it changes nothing; the opening stays empty so that figures walking
# through it are seen. Everything else (garland, snow, posts, lanterns) can then hide a figure
# that stands behind it.
GATE_BOX = (128 * SCALE, 119 * SCALE, 192 * SCALE, 164 * SCALE)


def gate_overlay(bg):
    x0, y0, x1, y1 = GATE_BOX
    yy, xx = np.mgrid[y0:y1, x0:x1]
    ARCH_CX = 794  # device pixels: the arch's centre, its outer garland and the opening inside it
    outer = ((xx - ARCH_CX) / 112.0) ** 2 + ((yy - 705) / 110.0) ** 2 <= 1
    outer |= (yy >= 705) & (xx >= 682) & (xx <= 906)
    outer |= (yy >= 131 * SCALE) & (xx >= x0) & (xx < x1)  # the posts and lanterns either side
    opening = ((xx - 795) / 71.0) ** 2 + ((yy - 710) / 50.0) ** 2 <= 1
    opening |= (yy >= 710) & (xx >= 724) & (xx <= 866)
    keep = outer & ~opening
    rgba = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
    rgba[..., :3] = np.asarray(bg)[y0:y1, x0:x1]
    rgba[..., 3] = keep * 255
    return Image.fromarray(rgba, "RGBA")


def main():
    os.makedirs(OUT, exist_ok=True)
    sheets = {k: Image.open(os.path.join(SRC, v)).convert("RGB") for k, v in SHEETS.items()}
    sprites = {}  # name -> RGBA image at device resolution

    # stalls: eight in a grid, drawn at an angle facing right; the right side of the square
    # uses the mirrored copies (name + "_m"), so they face the tree. One scale for all.
    img = sheets["stalls"]
    mask, boxes = components(img)
    grid = [b for band in rows(boxes) for b in band]
    assert len(grid) == 8, f"expected 8 stalls, found {len(grid)}"
    median_w = float(np.median([b[2] - b[0] for b in grid]))
    f = 44 * SCALE / median_w  # a stall is 44 logical pixels wide
    for i, b in enumerate(grid):
        name = f"stall_open_{i}" if i < 4 else f"stall_closed_{i - 4}"
        sprites[name] = cut(img, mask, b, f)
        sprites[name + "_m"] = ImageOps.mirror(sprites[name])

    # the toy stall: the leftmost stall of the top row of its own sheet, at the same width as the others (stall_toys, and stall_toys_m for the
    # right side of the square, where stalls face the tree); it is the Wood & Toys stall in the viewer
    img = Image.open(os.path.join(SRC, "toystall.png")).convert("RGB")
    mask, boxes = components(img)
    grid = [b for band in rows(boxes) for b in band]
    assert len(grid) == 8, f"expected 8 stalls on the toy stall sheet, found {len(grid)}"
    sprites["stall_toys"] = cut(img, mask, grid[0], 44 * SCALE / float(grid[0][2] - grid[0][0]))
    sprites["stall_toys_m"] = ImageOps.mirror(sprites["stall_toys"])

    # the straight stalls, for the two at the back of the square (they close the circle)
    img = sheets["stalls_front"]
    mask, boxes = components(img)
    grid = [b for band in rows(boxes) for b in band]
    assert len(grid) == 8, f"expected 8 straight stalls, found {len(grid)}"
    f = 42 * SCALE / float(np.median([b[2] - b[0] for b in grid]))
    for i, b in enumerate(grid):
        sprites[f"stallf_open_{i}" if i < 4 else f"stallf_closed_{i - 4}"] = cut(img, mask, b, f)

    # more straight stalls, in the same size: stallx_0 .. stallx_7 (the cheese stall is stallx_5)
    img = sheets["stalls_more"]
    mask, boxes = components(img)
    grid = [b for band in rows(boxes) for b in band]
    assert len(grid) == 8, f"expected 8 more stalls, found {len(grid)}"
    f = 42 * SCALE / float(np.median([b[2] - b[0] for b in grid]))
    for i, b in enumerate(grid):
        sprites[f"stallx_{i}"] = cut(img, mask, b, f)

    # townsfolk: one sheet of 41 in the same style, seven to a row, 15 logical pixels tall (about 75 of the concept
    # art's 900 pixels). The last two are Howl and Sophie, who the viewer shows once each.
    img = sheets["folk"]
    mask, boxes = components(img, merge=3)
    grid = [b for band in rows(boxes) for b in band]
    assert len(grid) == 41, f"expected 41 townsfolk, found {len(grid)}"
    f = 15 * SCALE / float(np.median([b[3] - b[1] for b in grid]))
    names = [f"folk_{i}" for i in range(39)] + ["folk_howl", "folk_sophie"]
    for name, b in zip(names, grid):
        sprites[name] = cut(img, mask, b, f)
    print(f"{len(names)} townsfolk")

    # the man in the striped hat: one more named townie, taller than the others (20 logical pixels): he is slim, so at their height he looks small.
    # The viewer shows him once, like Howl and Sophie.
    img = Image.open(os.path.join(SRC, "Waldo.png")).convert("RGB")
    mask, boxes = components(img, merge=3)
    assert len(boxes) == 1, f"expected one figure in Waldo.png, found {len(boxes)}"
    sprites["folk_stripes"] = cut(img, mask, boxes[0], 20 * SCALE / float(boxes[0][3] - boxes[0][1]))

    # elves: four in a row, one scale so the crowned one is taller
    img = sheets["elves"]
    mask, boxes = components(img)
    row = sorted(boxes, key=lambda b: b[0])
    assert len(row) == 4, f"expected 4 elves, found {len(row)}"
    f = 17 * SCALE / float(np.median([b[3] - b[1] for b in row]))
    # which pixels are the hat, the scarf and the coat, cut exactly like the elves themselves
    regions = Image.fromarray(classify(img, [tuple(int(v) for v in b) for b in row], mask))
    elf_masks = {}
    for i, b in enumerate(row):
        sprites[f"elf_{i}"] = cut(img, mask, b, f)
        elf_masks[f"elf_{i}"] = cut(regions, mask, b, f)

    # La Befana's tent: one sprite, 46 logical pixels wide
    img = sheets["tent"]
    mask, boxes = components(img, merge=20)
    assert len(boxes) == 1, f"expected 1 tent, found {len(boxes)}"
    sprites["tent"] = cut(img, mask, boxes[0], 46 * SCALE / (boxes[0][2] - boxes[0][0]))

    # props: named by position, each with its own height in logical pixels
    img = sheets["props"]
    mask, boxes = components(img, merge=10)
    grid = [b for band in rows(boxes, gap=120) for b in band]
    names = ["lantern", "barrel", "crates", "bush", "bare_tree", "cat_white", "cat_black", "pigeon", "bubble"]
    heights = {"lantern": 28, "barrel": 10, "crates": 10, "bush": 9, "bare_tree": 30, "cat_white": 6, "cat_black": 9, "pigeon": 5, "bubble": 7}
    assert len(grid) == len(names), f"expected {len(names)} props, found {len(grid)}"
    for name, b in zip(names, grid):
        sprites[f"prop_{name}"] = cut(img, mask, b, heights[name] * SCALE / (b[3] - b[1]))

    # what an elf wears, cut from the sheet of goods (the same nine icons as ui/item_*.png): the hat, the scarf and the lantern, each at its own
    # height in logical pixels; the stars are drawn in code (a point of light with spikes), as a telescope shows them
    img = Image.open(os.path.join(SRC, "Winterliche Pixelart-Ikonen im 3x3-Raster.png")).convert("RGB")
    mask, boxes = components(img, merge=20, min_area=900)
    grid = [b for band in rows(boxes, gap=150) for b in band]
    worn = {4: ("red_scarf", 6), 5: ("green_hat", 6), 6: ("candle_lantern", 6)}  # index on the sheet -> id, height
    for index, (name, height) in worn.items():
        sprites[f"worn_{name}"] = cut(img, mask, grid[index], height * SCALE / (grid[index][3] - grid[index][1]))

    # the carried horse and book: one row of two tiny sprites on their own sheet (left to right: horse, book), each at its own height
    img = Image.open(os.path.join(SRC, "Pixel-Art Schaukelpferd und Buch.png")).convert("RGB")
    mask, boxes = components(img, merge=20, min_area=900)
    boxes = sorted(boxes, key=lambda b: b[0])
    assert len(boxes) == 2, f"expected 2 carried sprites, found {len(boxes)}"
    for (name, height), b in zip((("wooden_horse", 7), ("book_of_stars", 6)), boxes):
        sprites[f"worn_{name}"] = cut(img, mask, b, height * SCALE / (b[3] - b[1]))

    # tree and decorations
    img = sheets["tree"]
    mask, boxes = components(img, merge=10, min_area=600)
    tree = max(boxes, key=lambda b: (b[2] - b[0]) * (b[3] - b[1]))
    rest = [b for b in boxes if b != tree]
    # the old tree (57 high) is replaced by the bare one below
    bands = rows(rest, gap=70)
    assert [len(b) for b in bands] == [6, 2, 4, 2], f"unexpected decoration layout: {[len(b) for b in bands]}"
    for i, b in enumerate(bands[0]):
        sprites[f"bauble_{i}"] = cut(img, mask, b, 6 * SCALE / (b[3] - b[1]))
    sprites["garland"] = cut(img, mask, bands[1][0], 30 * SCALE / (bands[1][0][2] - bands[1][0][0]))
    sprites["lights"] = cut(img, mask, bands[1][1], 30 * SCALE / (bands[1][1][2] - bands[1][1][0]))
    # the presents under the tree come from their own picture (the four wrapped boxes of its third row)
    pimg = Image.open(os.path.join(SRC, "presents.png")).convert("RGB")
    pmask, pboxes = components(pimg, merge=6, min_area=600)
    prow = [r for r in rows(pboxes, gap=70) if len(r) == 4]
    assert len(prow) == 1, f"unexpected presents layout: {[len(r) for r in rows(pboxes, gap=70)]}"
    for i, b in enumerate(sorted(prow[0], key=lambda b: b[0])):
        sprites[f"present_{i}"] = cut(pimg, pmask, b, 7 * SCALE / (b[3] - b[1]))
    sprites["fence"] = cut(img, mask, bands[3][0], 26 * SCALE / (bands[3][0][2] - bands[3][0][0]))
    sprites["bench"] = cut(img, mask, bands[3][1], 20 * SCALE / (bands[3][1][2] - bands[3][1][0]))

    # the bare tree, 67 logical pixels tall with its star
    img = sheets["tree_bare"]
    mask, boxes = components(img, merge=10, min_area=600)
    tree = max(boxes, key=lambda b: (b[2] - b[0]) * (b[3] - b[1]))
    sprites["tree"] = cut(img, mask, tree, 67 * SCALE / (tree[3] - tree[1]))

    # the string-light bulbs: bulb_<colour>_<stage>, all at one scale (the lit bulb is 3.5 logical pixels tall: small, so they read as lights and not as baubles)
    img = sheets["bulbs"]
    mask = keyed(img)
    col_edges = [0, 315, 570, 830, 1135, img.width]
    row_edges = [0, 255, 505, 745, img.height]
    def cell_box(r, c):
        part = mask[row_edges[r] : row_edges[r + 1], col_edges[c] : col_edges[c + 1]]
        ys, xs = np.nonzero(part)
        return (col_edges[c] + xs.min(), row_edges[r] + ys.min(), col_edges[c] + xs.max() + 1, row_edges[r] + ys.max() + 1)
    lit = cell_box(0, 1)
    bulb_factor = 3.5 * SCALE / (lit[3] - lit[1])
    for r in range(4):
        for c in range(5):
            sprites[f"bulb_{r}_{c}"] = cut(img, mask, cell_box(r, c), bulb_factor)

    # the cats' walking, sitting and lying pictures: one sprite per sheet
    for name, (file, height) in CAT_SHEETS.items():
        img = Image.open(os.path.join(SRC, file)).convert("RGB")
        mask, boxes = components(img, merge=10)
        b = max(boxes, key=lambda b: (b[2] - b[0]) * (b[3] - b[1]))
        sprites[name] = cut(img, mask, b, height * SCALE / (b[3] - b[1]))

    # one palette for every sprite, no dithering, alpha kept as it is
    all_pixels = np.concatenate([np.asarray(s)[np.asarray(s)[..., 3] > 0][:, :3] for n, s in sprites.items() if not n.startswith(OWN_COLOURS)])
    swatch = Image.fromarray(all_pixels.reshape(1, -1, 3).astype(np.uint8)).quantize(colors=PALETTE_COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    for name, s in sprites.items():
        if name.startswith(OWN_COLOURS):
            continue
        arr = np.asarray(s).copy()
        q = np.asarray(s.convert("RGB").quantize(palette=swatch, dither=Image.Dither.NONE).convert("RGB"))
        arr[..., :3] = q
        sprites[name] = Image.fromarray(arr, "RGBA")

    # the gate's frame stands on its own so it can be drawn over the figures behind it
    bg = sheets["square"].resize((320 * SCALE, 180 * SCALE), Image.BOX)  # 1600 by 900: nearly the size it was made at
    bg = bg.quantize(colors=64, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    sprites["gate"] = gate_overlay(bg)

    # snowflakes, in their own colours (the shared palette would turn the pale lavender into a grey):
    # every flake is made of square blocks, drawn here 3 device pixels to a block
    img = sheets["snow"]
    mask, boxes = components(img, merge=14, min_area=100)
    tiers = rows(boxes, gap=100)
    assert [len(t) for t in tiers] == [6, 6, 8], f"unexpected snow layout: {[len(t) for t in tiers]}"
    block = float(min(min(b[2] - b[0], b[3] - b[1]) for b in tiers[2]))  # the smallest flake is one block
    for tier, name in zip(tiers, ("big", "mid", "small")):
        for i, b in enumerate(tier):
            sprites[f"snow_{name}_{i}"] = cut(img, mask, b, 3 / block)

    # the six stall owners, 17 logical pixels tall (a tiny bit taller than the townsfolk), each with four idle frames (a wave: one
    # row per owner). owner_<slot> is the first frame, owner_<slot>_<1-3> the others; one scale for all, so the bob survives.
    img = Image.open(os.path.join(SRC, "stall_owner_idle.png")).convert("RGB")
    mask, boxes = components(img, merge=3)
    grid = [sorted(band, key=lambda b: b[0]) for band in rows(boxes, gap=60)]
    assert len(grid) == 6 and all(len(r) == 4 for r in grid), "expected 6 stall owners with 4 idle frames each"
    f = 17 * SCALE / float(np.median([r[0][3] - r[0][1] for r in grid]))
    for i, band in enumerate(grid):
        # every frame of an owner is cut around the same point (the middle of the snow patch under the feet) and to the same
        # size, so the body stays put while an arm swings out
        feet = []
        for b in band:
            strip = mask[b[3] - max(4, (b[3] - b[1]) // 14):b[3], b[0]:b[2]]
            cols = np.where(strip.any(axis=0))[0]
            feet.append(b[0] + (cols.min() + cols.max()) // 2)
        half = max(max(cx - b[0], b[2] - cx) for cx, b in zip(feet, band))
        top, bottom = min(b[1] for b in band), max(b[3] for b in band)
        for k, (cx, b) in enumerate(zip(feet, band)):
            sprites[f"owner_{i}" if k == 0 else f"owner_{i}_{k}"] = cut(img, mask, (cx - half, top, cx + half, bottom), f)

    # the baker (slot 2) is redrawn on a sheet of her own (one row of the same four frames) to look like the one inside her stall
    img = Image.open(os.path.join(SRC, "baker_sprite.png")).convert("RGB")
    mask, boxes = components(img, merge=20, min_area=3000)
    band = sorted(boxes, key=lambda b: b[0])
    assert len(band) == 4, f"expected 4 baker frames, got {len(band)}"
    f = 17 * SCALE / float(band[0][3] - band[0][1])
    feet = []
    for b in band:
        strip = mask[b[3] - max(4, (b[3] - b[1]) // 14):b[3], b[0]:b[2]]
        cols = np.where(strip.any(axis=0))[0]
        feet.append(b[0] + (cols.min() + cols.max()) // 2)
    half = max(max(cx - b[0], b[2] - cx) for cx, b in zip(feet, band))
    top, bottom = min(b[1] for b in band), max(b[3] for b in band)
    for k, (cx, b) in enumerate(zip(feet, band)):
        sprites["owner_2" if k == 0 else f"owner_2_{k}"] = cut(img, mask, (cx - half, top, cx + half, bottom), f)

    # the choir: four singers (columns) in six poses (rows), 14 logical pixels tall like the townsfolk
    img = Image.open(os.path.join(SRC, "choir.png")).convert("RGB")
    mask, boxes = components(img, merge=3)
    tiers = rows(boxes, gap=60)
    assert [len(t) for t in tiers] == [4] * 6, f"unexpected choir layout: {[len(t) for t in tiers]}"
    f = 14 * SCALE / float(np.median([b[3] - b[1] for t in tiers for b in t]))
    for pose, tier in zip(CHOIR_POSES, tiers):
        for singer, b in enumerate(sorted(tier, key=lambda b: b[0])):
            sprites[f"choir_{singer}_{pose}"] = cut(img, mask, b, f)

    # the street musician: five frames of him strumming his lute (one row, left to right), 16 logical pixels tall; he faces right and the
    # viewer mirrors him. musician_<0-4>
    img = Image.open(os.path.join(SRC, "street_musician.png")).convert("RGB")
    mask, boxes = components(img, merge=3)
    boxes = sorted(boxes, key=lambda b: b[0])
    assert len(boxes) == 5, f"unexpected musician layout: {len(boxes)} figures"
    f = 16 * SCALE / float(np.median([b[3] - b[1] for b in boxes]))
    for i, b in enumerate(boxes):
        sprites[f"musician_{i}"] = cut(img, mask, b, f)

    # his back view, for when he walks away from us up the plaza
    img = Image.open(os.path.join(SRC, "musician_back.png")).convert("RGB")
    mask, boxes = components(img, merge=3)
    assert len(boxes) == 1, f"unexpected musician back layout: {len(boxes)} figures"
    sprites["musician_back"] = cut(img, mask, boxes[0], 16 * SCALE / (boxes[0][3] - boxes[0][1]))

    # La Befana: five poses in one row, a little taller than the townsfolk (hat and broom), 16 logical pixels
    img = Image.open(os.path.join(SRC, BEFANA_FILE)).convert("RGB")
    mask, boxes = components(img, merge=3)
    boxes = sorted(boxes, key=lambda b: b[0])
    assert len(boxes) == len(BEFANA_POSES), f"unexpected Befana layout: {len(boxes)} figures"
    f = 16 * SCALE / float(np.median([b[3] - b[1] for b in boxes]))
    for pose, b in zip(BEFANA_POSES, boxes):
        sprites[f"befana_{pose}"] = cut(img, mask, b, f)

    # music notes for the choir, in their own colours like the snowflakes: 6 big, 6 medium, 8 small, one block = 9 device pixels
    img = Image.open(os.path.join(SRC, "musical_notes.png")).convert("RGB")
    mask, boxes = components(img, merge=14, min_area=100)
    tiers = rows(boxes, gap=80)
    assert [len(t) for t in tiers] == [6, 6, 8], f"unexpected notes layout: {[len(t) for t in tiers]}"
    block = float(min(min(b[2] - b[0], b[3] - b[1]) for b in tiers[2]))
    for tier, name in zip(tiers, ("big", "mid", "small")):
        for i, b in enumerate(tier):
            sprites[f"note_{name}_{i}"] = cut(img, mask, b, 9 / block)

    # the Back button of the fortune teller's tent: the arrow pill on the extra UI sheet, 15 logical pixels tall
    ui_sheet = Image.open(os.path.join(HERE, "ui", "More_UI_Elements.png")).convert("RGB")
    mask, boxes = components(ui_sheet, merge=1, min_area=300)
    back = [b for b in boxes if b[0] < 934 < b[2] and b[1] < 559 < b[3]]  # the pill with its laurels, on the arrow row
    assert len(back) == 1, f"expected the Back button on the UI sheet, found {len(back)}"
    sprites["ui_back"] = cut(ui_sheet, mask, back[0], 15 * SCALE / (back[0][3] - back[0][1]))

    # decorations for the plaza (a snowman, a sled and a snow cat), kept in their own colours; heights in logical pixels
    img = Image.open(os.path.join(HERE, "source", "deco_items.png")).convert("RGB")
    mask, boxes = components(img, merge=14, min_area=900)
    assert len(boxes) == 3, f"expected 3 decorations, found {len(boxes)}"
    for name, height, b in zip(("deco_snowman", "deco_sled", "deco_snowcat"), (15, 8, 12), sorted(boxes, key=lambda b: b[0])):
        sprites[name] = cut(img, mask, b, height * SCALE / (b[3] - b[1]))

    # pack: shelves, widest first inside a row
    ATLAS_W = 2048
    placed, x, y, row_h = {}, 0, 0, 0
    for name, s in sorted(sprites.items(), key=lambda kv: -kv[1].height):
        w, h = s.size
        if x + w + 2 > ATLAS_W:
            x, y, row_h = 0, y + row_h + 2, 0
        placed[name] = (x, y, w, h)
        x += w + 2
        row_h = max(row_h, h)
    bg.save(os.path.join(OUT, "background.png"), optimize=True)

    # the inside of the fortune teller's tent: one 16:9 picture, scaled to the canvas (the click spots in tent.ts are
    # measured on this picture)
    inside = Image.open(os.path.join(SRC, "fortune_teller2.png")).convert("RGB")
    inside.resize((1600, 900), Image.LANCZOS).save(os.path.join(OUT, "tent_inside.png"), optimize=True)
    # the inside of a stall: one 16:9 picture per stall slot that has one (the slots in STALL_PICTURES in src/stallInterior.ts)
    for slot, file in STALL_INSIDE_FILES.items():
        Image.open(os.path.join(SRC, file)).convert("RGB").resize((1600, 900), Image.LANCZOS).save(os.path.join(OUT, f"stall_inside_{slot}.png"), optimize=True)
    atlas = Image.new("RGBA", (ATLAS_W, y + row_h), (0, 0, 0, 0))
    for name, (px, py, w, h) in placed.items():
        atlas.paste(sprites[name], (px, py))
    atlas.save(os.path.join(OUT, "sprites.png"), optimize=True)
    # the elf masks, in the atlas's layout: an elf's masks sit exactly where the elf is. A pixel is in
    # a region when more than half of the source pixels it covers were.
    masks_atlas = np.zeros((atlas.height, atlas.width, 4), dtype=np.uint8)
    for name, m in elf_masks.items():
        px, py, w, h = placed[name]
        a = np.asarray(m)
        inside = (a[..., :3] >= 128) & (a[..., 3:4] > 0)
        masks_atlas[py : py + h, px : px + w, :3] = np.where(inside, 255, 0)
        masks_atlas[py : py + h, px : px + w, 3] = np.where(inside.any(axis=2), 255, 0)
    Image.fromarray(masks_atlas, "RGBA").save(os.path.join(OUT, "elf_masks.png"), optimize=True)
    frames = {n: {"x": px, "y": py, "w": w, "h": h, "dw": round(w / SCALE, 2), "dh": round(h / SCALE, 2)} for n, (px, py, w, h) in sorted(placed.items())}
    with open(os.path.join(OUT, "sprites.json"), "w") as fh:
        json.dump({"scale": SCALE, "frames": frames}, fh, indent=1)

    # the square at device resolution, one palette

    print(f"{len(sprites)} sprites, atlas {atlas.size}, background {bg.size}")
    for n, f in frames.items():
        print(f"  {n:16} {f['dw']:>6} x {f['dh']:<6} logical")


if __name__ == "__main__":
    sys.exit(main())
