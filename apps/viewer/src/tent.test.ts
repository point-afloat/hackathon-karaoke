import { describe, expect, it } from "vitest";
import {
  FORTUNES,
  HOURGLASS_SECONDS,
  TENT_REGIONS,
  canvasPoint,
  click,
  hitTest,
  initialTent,
  inRect,
  liveHearts,
  sandLeft,
  type Region,
} from "./tent";

const centre = (r: Region) => {
  const { x, y, w, h } = TENT_REGIONS[r];
  return { x: x + w / 2, y: y + h / 2 };
};

describe("hitTest", () => {
  it.each(["ball", "cat", "candles", "hourglass", "back"] as const)("finds the %s at its centre", (region) => {
    expect(hitTest(centre(region))).toBe(region);
  });

  it("finds nothing outside every region", () => {
    expect(hitTest({ x: 300, y: 10 })).toBeUndefined();
    expect(hitTest({ x: 0, y: 0 })).toBeUndefined();
  });

  it("treats the right and bottom edges as outside", () => {
    const r = TENT_REGIONS.ball;
    expect(inRect({ x: r.x + r.w, y: r.y }, r)).toBe(false);
    expect(inRect({ x: r.x, y: r.y + r.h }, r)).toBe(false);
    expect(inRect({ x: r.x, y: r.y }, r)).toBe(true);
  });
});

describe("canvasPoint", () => {
  it("maps a pointer on a 3x scaled canvas and on an offset one", () => {
    expect(canvasPoint({ x: 30 + 480, y: 10 + 270 }, { left: 30, top: 10, width: 960, height: 540 })).toEqual({ x: 160, y: 90 });
    expect(canvasPoint({ x: 100, y: 50 }, { left: 0, top: 0, width: 320, height: 180 })).toEqual({ x: 100, y: 50 });
  });
});

describe("click", () => {
  it("gives a different fortune on each click and wraps when the list is used", () => {
    let s = initialTent();
    const seen: string[] = [];
    for (let i = 0; i < FORTUNES.length; i++) {
      s = click(s, "ball", i);
      seen.push(s.fortune!);
    }
    expect(new Set(seen).size).toBe(FORTUNES.length);
    s = click(s, "ball", 99);
    expect(s.fortune).toBe(FORTUNES[0]);
  });

  it("puts the candles out and lights them again", () => {
    const out = click(initialTent(), "candles", 0);
    expect(out.candlesLit).toBe(false);
    expect(click(out, "candles", 1).candlesLit).toBe(true);
  });

  it("adds a heart for each cat click, and hearts fade after their time", () => {
    let s = initialTent();
    s = click(s, "cat", 10);
    s = click(s, "cat", 10.5);
    expect(liveHearts(s, 10.6)).toHaveLength(2);
    expect(liveHearts(s, 11.7)).toHaveLength(1);
    expect(liveHearts(s, 20)).toHaveLength(0);
  });

  it("flips the hourglass, and flipping again restarts it", () => {
    let s = click(initialTent(), "hourglass", 5);
    expect(s.hourglassFlippedAt).toBe(5);
    expect(sandLeft(s, 5)).toBe(1);
    expect(sandLeft(s, 5 + HOURGLASS_SECONDS / 2)).toBeCloseTo(0.5);
    expect(sandLeft(s, 5 + HOURGLASS_SECONDS + 1)).toBe(0);
    s = click(s, "hourglass", 12);
    expect(sandLeft(s, 12)).toBe(1);
  });

  it("changes nothing for back, and does not change the old state", () => {
    const s = initialTent();
    expect(click(s, "back", 0)).toBe(s);
    click(s, "ball", 0);
    expect(s.fortune).toBeUndefined();
  });
});
