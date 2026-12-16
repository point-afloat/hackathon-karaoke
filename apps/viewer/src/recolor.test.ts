import { describe, expect, it } from "vitest";
import { AVATAR_COLOURS } from "./avatar";
import { lightness, recolor } from "./recolor";

// 4 pixels: a lit and a shaded green hat pixel, a skin pixel outside the regions, and a transparent one.
const pixels = () => new Uint8ClampedArray([
  120, 140, 80, 255, // 0 lit hat
  40, 55, 30, 255, // 1 shaded hat
  240, 170, 130, 255, // 2 skin
  10, 20, 30, 0, // 3 transparent
]);
const masks = () => new Uint8ClampedArray([
  255, 0, 0, 255,
  255, 0, 0, 255,
  0, 0, 0, 0,
  255, 0, 0, 255, // masked but transparent
]);
const GREEN = 1;
const PURPLE = 3;
const avatar = (hat: number) => ({ look: 0, hat, scarf: 0, coat: 0 });
const px = (a: Uint8ClampedArray, i: number) => [a[i * 4]!, a[i * 4 + 1]!, a[i * 4 + 2]!, a[i * 4 + 3]!] as const;

describe("recolor", () => {
  it("changes only the pixels of the regions", () => {
    const before = pixels();
    const out = recolor(before, masks(), avatar(PURPLE));
    expect(px(out, 2)).toEqual(px(before, 2)); // skin
    expect(px(out, 0)).not.toEqual(px(before, 0));
    expect(px(out, 1)).not.toEqual(px(before, 1));
  });

  it("gives the hat the hue of the chosen colour", () => {
    const [r, g, b] = px(recolor(pixels(), masks(), avatar(PURPLE)), 0);
    expect(b).toBeGreaterThan(g); // purple leans blue and red, away from green
    expect(r).toBeGreaterThan(g);
  });

  it("keeps the order of the lightness: lit stays lighter than shaded", () => {
    const before = pixels();
    for (let colour = 0; colour < AVATAR_COLOURS.length; colour++) {
      const out = recolor(before, masks(), avatar(colour));
      const lit = lightness(...(px(out, 0).slice(0, 3) as [number, number, number]));
      const shaded = lightness(...(px(out, 1).slice(0, 3) as [number, number, number]));
      expect(lit).toBeGreaterThan(shaded);
    }
  });

  it("keeps the lightness of each pixel (within rounding)", () => {
    const before = pixels();
    const out = recolor(before, masks(), avatar(GREEN));
    for (const i of [0, 1]) {
      const a = lightness(before[i * 4]!, before[i * 4 + 1]!, before[i * 4 + 2]!);
      const b = lightness(out[i * 4]!, out[i * 4 + 1]!, out[i * 4 + 2]!);
      expect(Math.abs(a - b)).toBeLessThan(0.02);
    }
  });

  it("does not change the size, the transparent pixels or the input", () => {
    const before = pixels();
    const copy = new Uint8ClampedArray(before);
    const out = recolor(before, masks(), avatar(PURPLE));
    expect(out.length).toBe(before.length);
    expect(px(out, 3)).toEqual([10, 20, 30, 0]); // even though it is inside a mask
    expect(Array.from(before)).toEqual(Array.from(copy));
    expect(out).not.toBe(before);
  });

  it("keeps the alpha of every pixel", () => {
    const out = recolor(pixels(), masks(), avatar(PURPLE));
    expect([0, 1, 2, 3].map((i) => out[i * 4 + 3])).toEqual([255, 255, 255, 0]);
  });

  it("recolours the scarf and the coat from their own channels", () => {
    const p = new Uint8ClampedArray([120, 140, 80, 255, 120, 140, 80, 255]);
    const m = new Uint8ClampedArray([0, 255, 0, 255, 0, 0, 255, 255]);
    const out = recolor(p, m, { look: 0, hat: 0, scarf: 2, coat: 0 }); // blue scarf, red coat
    expect(px(out, 0)[2]).toBeGreaterThan(px(out, 0)[0]); // scarf is blue
    expect(px(out, 1)[0]).toBeGreaterThan(px(out, 1)[2]); // coat is red
  });

  it("makes cream nearly colourless but not grey-green", () => {
    const [r, g, b] = px(recolor(pixels(), masks(), avatar(7)), 0);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(60);
    expect(r).toBeGreaterThanOrEqual(g); // warm, not green
  });

  it("refuses masks of another size", () => {
    expect(() => recolor(pixels(), new Uint8ClampedArray(8), avatar(0))).toThrow(RangeError);
  });
});
