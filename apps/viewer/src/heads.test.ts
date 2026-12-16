import { describe, expect, it } from "vitest";
import { drawHead, headRect } from "./heads";

describe("headRect", () => {
  it("cuts a square from the top, centred", () => {
    const r = headRect({ w: 100, h: 200 });
    expect(r.sw).toBe(80);
    expect(r).toEqual({ sx: 10, sy: 0, sw: 80, sh: 80 });
  });
  it("starts at the elf's place in the atlas", () => {
    expect(headRect({ w: 100, h: 200 }, { x: 300, y: 50 })).toEqual({ sx: 310, sy: 50, sw: 80, sh: 80 });
  });
  it("stays inside a picture that is wider than tall", () => {
    const r = headRect({ w: 100, h: 40 });
    expect(r.sh).toBe(40);
    expect(r.sy + r.sh).toBeLessThanOrEqual(40);
  });
});

describe("drawHead", () => {
  it("clears and draws the cut scaled to the canvas", () => {
    const calls: unknown[][] = [];
    drawHead({ clearRect: (...a: unknown[]) => calls.push(["clear", ...a]), drawImage: (...a: unknown[]) => calls.push(["draw", ...a.slice(1)]) } as never, {} as never, { sx: 1, sy: 2, sw: 3, sh: 3 }, 40);
    expect(calls).toEqual([["clear", 0, 0, 40, 40], ["draw", 1, 2, 3, 3, 0, 0, 40, 40]]);
  });
});
