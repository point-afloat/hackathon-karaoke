"""Which pixels of an elf are the hat, the scarf and the coat.

Used by build_assets.py, which cuts the elves out of the sheet and writes scene/elf_masks.png next
to scene/sprites.png, laid out exactly like the elf sprites (R = hat, G = scarf, B = coat, 255 = in)
so the viewer can recolour those parts and nothing else.

A region is an area of the elf (a box in fractions of its size, tuned by eye per look) AND a kind
of colour, so skin, hair, belt, boots and bag, which have other colours, are never marked even where
they lie inside a box. The colours are read from the sheet itself, before the sprites are reduced
to the shared palette.
"""
import numpy as np
from scipy import ndimage

LOOKS = 4
MIN_PIXELS = 200  # per region and look, in the sheet's pixels


def green(h, s, v):
    return 0.12 <= h <= 0.45 and 0.08 <= s <= 0.70 and 0.10 <= v <= 0.65


def red(h, s, v):
    return (h <= 0.02 or h >= 0.93) and s >= 0.40 and v >= 0.20


def fur(h, s, v):
    return s <= 0.30 and v >= 0.75


def other(h, s, v):
    """Skin, hair, leather, gold trim and cream: never part of a garment."""
    return (0.03 <= h <= 0.14 and s >= 0.30) or (v >= 0.80 and s < 0.35)


def skin_only(h, s, v):
    return 0.03 <= h <= 0.14 and s >= 0.30


GROW = 22  # source pixels (about three sprite pixels): a garment's shaded parts lie this close to its lit ones
GROW_COAT = 40  # a coat has larger shaded areas


def _disk(r):
    y, x = np.ogrid[-r : r + 1, -r : r + 1]
    return x * x + y * y <= r * r


# per look: region -> (box as fractions x0, y0, x1, y1 of the elf's box, kind of colour)
REGIONS = {
    0: {"hat": ((0.0, 0.0, 1.0, 0.28), green), "scarf": ((0.12, 0.35, 0.88, 0.46), red), "coat": ((0.0, 0.47, 1.0, 0.73), green)},
    1: {"hat": ((0.0, 0.0, 1.0, 0.23), red), "scarf": ((0.25, 0.36, 0.85, 0.48), green), "coat": ((0.47, 0.48, 1.0, 0.76), red)},
    2: {"hat": ((0.0, 0.0, 1.0, 0.31), green), "scarf": ((0.25, 0.40, 0.75, 0.52), fur), "coat": ((0.0, 0.52, 1.0, 0.86), green)},
    3: {"hat": ((0.0, 0.0, 1.0, 0.31), green), "scarf": ((0.25, 0.40, 0.75, 0.52), fur), "coat": ((0.36, 0.52, 1.0, 0.74), red)},
}
CHANNEL = {"hat": 0, "scarf": 1, "coat": 2}


def classify(sheet, boxes, alpha, check=True):
    """An RGB array as large as the sheet: the regions of every elf, one channel per region.
    `alpha` says where the elves are (True) and where the sheet is background."""
    rgb = np.asarray(sheet.convert("RGB"))
    out = np.zeros(rgb.shape, dtype=np.uint8)
    hsv = np.asarray(sheet.convert("RGB").convert("HSV")).astype(float) / 255.0
    for look, (x0, y0, x1, y1) in enumerate(boxes):
        w, h = x1 - x0, y1 - y0
        for region, ((fx0, fy0, fx1, fy1), kind) in REGIONS[look].items():
            ya, yb, xa, xb = int(y0 + fy0 * h), int(y0 + fy1 * h), int(x0 + fx0 * w), int(x0 + fx1 * w)
            part = hsv[ya:yb, xa:xb]
            seed = np.zeros(part.shape[:2], dtype=bool)
            for y in range(part.shape[0]):
                for x in range(part.shape[1]):
                    seed[y, x] = kind(*part[y, x])
            grow = GROW_COAT if region == "coat" else GROW
            region_mask = ndimage.binary_dilation(np.pad(seed, grow), structure=_disk(grow))[grow:-grow, grow:-grow]
            region_mask &= part[..., 2] <= 0.70 # not the bright trim and highlights
            excluded = np.zeros_like(region_mask)
            test = skin_only if kind is fur else other
            for y in range(part.shape[0]):
                for x in range(part.shape[1]):
                    excluded[y, x] = test(*part[y, x])
            region_mask &= ~excluded
            region_mask &= alpha[ya:yb, xa:xb]
            out[ya:yb, xa:xb, CHANNEL[region]] = np.where(region_mask, 255, 0)
            n = int(region_mask.sum())
            assert not check or n >= MIN_PIXELS, f"look {look} has only {n} pixels in the {region} region"
    return out
