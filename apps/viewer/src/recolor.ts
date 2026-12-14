import { AVATAR_COLOURS, type Avatar } from "./avatar.js";

// Recolouring an elf: the pixels of the hat, scarf and coat (told by the masks) get the hue of the
// chosen colour and keep their lightness, so the light and shadow of the drawing stay. Everything
// else, and every pixel's transparency, is left alone. Pure: it works on pixel arrays (RGBA, as
// canvas image data) and gives a new one.

// the saturation of a recoloured pixel: at least this much of the colour, so grey-green shading
// does not stay grey, scaled by the colour's own factor (cream is nearly colourless)
const MIN_SATURATION = 0.4;

function toHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  return [0, s, l]; // the hue is replaced, so it is not computed
}

function fromHsl(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

// The lightness the recolouring keeps (HSL), for tests and for anyone comparing pixels.
export const lightness = (r: number, g: number, b: number): number => toHsl(r, g, b)[2];

const REGION_CHANNEL = { hat: 0, scarf: 1, coat: 2 } as const;
const REGIONS = ["hat", "scarf", "coat"] as const;

export function recolor(pixels: Uint8ClampedArray, masks: Uint8ClampedArray, avatar: Avatar): Uint8ClampedArray {
  if (masks.length !== pixels.length) throw new RangeError("the masks must be as large as the picture");
  const out = new Uint8ClampedArray(pixels);
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] === 0) continue; // transparent stays as it is
    // hat before scarf before coat where two regions overlap
    const region = REGIONS.find((name) => masks[i + REGION_CHANNEL[name]]! >= 128);
    if (!region) continue;
    const colour = AVATAR_COLOURS[avatar[region]];
    if (!colour) continue;
    const [, s, l] = toHsl(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!);
    const [r, g, b] = fromHsl(colour.hue, Math.min(1, Math.max(s, MIN_SATURATION) * colour.sat), l);
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
  }
  return out;
}
