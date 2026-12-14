import { describe, expect, it } from "vitest";
import { drawTentInterior } from "./drawTentInterior";
import { PALETTE } from "./palette";
import { stubCtx } from "./stubCtx";
import { FORTUNES, TENT_REGIONS, click, initialTent } from "./tent";

const used = (ctx: ReturnType<typeof stubCtx>, color: string) => ctx.calls.some((c) => c.style === color);
const texts = (ctx: ReturnType<typeof stubCtx>) => ctx.calls.filter((c) => c.op === "fillText").map((c) => c.args[0]);
// a flame is the 2x4 gold rectangle above a candle
const flames = (ctx: ReturnType<typeof stubCtx>) =>
  ctx.calls.filter((c) => c.op === "fillRect" && c.style === PALETTE.gold && c.args[2] === 2 && c.args[3] === 4).length;

describe("drawTentInterior", () => {
  it("draws the initial state without throwing", () => {
    const ctx = stubCtx();
    expect(() => drawTentInterior(ctx, initialTent(), 3)).not.toThrow();
    expect(ctx.calls.length).toBeGreaterThan(100);
  });

  it("always draws the back button", () => {
    const ctx = stubCtx();
    drawTentInterior(ctx, initialTent(), 3);
    expect(texts(ctx)).toContain("< Back");
    const back = TENT_REGIONS.back;
    expect(ctx.calls.some((c) => c.op === "fillRect" && c.args[0] === back.x && c.args[1] === back.y)).toBe(true);
  });

  it("draws the Back button from the atlas, over its region, when there is one", () => {
    const image = {} as CanvasImageSource;
    const frame = { x: 7, y: 8, w: 172, h: 75, dw: 34.4, dh: 15 };
    const sprites = { image, scale: 5, frames: new Map([["ui_back", frame]]) };
    const ctx = stubCtx();
    drawTentInterior(ctx, initialTent(), 3, sprites);
    const back = TENT_REGIONS.back;
    const picture = ctx.calls.find((c) => c.op === "drawImage" && c.args[1] === 7);
    expect(picture).toBeDefined();
    // the picture covers the region the clicks are tested against
    const [dx, dy, dw, dh] = picture!.args.slice(5) as number[];
    expect(dx! <= back.x + 1 && dx! + dw! >= back.x + back.w - 1).toBe(true);
    expect(dy! <= back.y + 1 && dy! + dh! >= back.y + back.h - 1).toBe(true);
    expect(texts(ctx)).not.toContain("< Back");
  });

  describe("with the picture of the inside", () => {
    const picture = {} as CanvasImageSource;
    const images = (ctx: ReturnType<typeof stubCtx>) => ctx.calls.filter((c) => c.op === "drawImage");

    it("draws the picture over the whole canvas and none of the rectangles of the old drawing", () => {
      const ctx = stubCtx();
      drawTentInterior(ctx, initialTent(), 3, undefined, picture);
      const first = images(ctx)[0]!;
      expect(first.args[0]).toBe(picture);
      expect(first.args.slice(1)).toEqual([0, 0, 320, 180]);
      expect(ctx.calls.filter((c) => c.op === "fillRect").length).toBeLessThan(5); // the plain Back box at most
      expect(flames(ctx)).toBe(0);
    });

    it("dims the lights when the candles are out, and not otherwise", () => {
      const lit = stubCtx();
      drawTentInterior(lit, initialTent(), 3, undefined, picture);
      const out = stubCtx();
      drawTentInterior(out, click(initialTent(), "candles", 0), 3, undefined, picture);
      const veil = (ctx: ReturnType<typeof stubCtx>) => ctx.calls.some((c) => c.op === "fillRect" && c.args[2] === 320 && c.args[3] === 180);
      expect(veil(lit)).toBe(false);
      expect(veil(out)).toBe(true);
    });

    it("still shows the fortune, the hearts and the back button", () => {
      const ctx = stubCtx();
      let state = click(initialTent(), "ball", 1);
      state = click(state, "cat", 1);
      drawTentInterior(ctx, state, 1.4, undefined, picture);
      expect(texts(ctx)).toContain(FORTUNES[0]);
      expect(texts(ctx)).toContain("< Back");
      expect(used(ctx, PALETTE.rose)).toBe(true);
    });

    it("keeps its click spots inside the picture and apart from each other", () => {
      const spots = ["ball", "cat", "candles", "hourglass"] as const;
      for (const a of spots) {
        const r = TENT_REGIONS[a];
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.y).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(320);
        expect(r.y + r.h).toBeLessThanOrEqual(180);
      }
      for (const [i, a] of spots.entries()) {
        for (const b of spots.slice(i + 1)) {
          const p = TENT_REGIONS[a];
          const q = TENT_REGIONS[b];
          expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h, `${a} and ${b} overlap`).toBe(false);
        }
      }
    });
  });

  it("draws candle flames only while the candles are lit", () => {
    const lit = stubCtx();
    drawTentInterior(lit, initialTent(), 3);
    const out = stubCtx();
    drawTentInterior(out, click(initialTent(), "candles", 0), 3);
    expect(flames(lit)).toBe(3);
    expect(flames(out)).toBe(0);
  });

  it("draws hearts only while the state has live ones", () => {
    const none = stubCtx();
    drawTentInterior(none, initialTent(), 10);
    const some = stubCtx();
    const s = click(initialTent(), "cat", 10);
    drawTentInterior(some, s, 10.3);
    const expired = stubCtx();
    drawTentInterior(expired, s, 30);
    expect(used(none, PALETTE.rose)).toBe(false);
    expect(used(some, PALETTE.rose)).toBe(true);
    expect(used(expired, PALETTE.rose)).toBe(false);
  });

  it("writes the fortune only when there is one", () => {
    const without = stubCtx();
    drawTentInterior(without, initialTent(), 1);
    const withIt = stubCtx();
    drawTentInterior(withIt, click(initialTent(), "ball", 1), 1);
    expect(texts(without)).not.toContain(FORTUNES[0]);
    expect(texts(withIt)).toContain(FORTUNES[0]);
  });

  it("draws every state of the hourglass without throwing", () => {
    const s = click(initialTent(), "hourglass", 5);
    for (const t of [5, 6, 8, 9, 20]) expect(() => drawTentInterior(stubCtx(), s, t)).not.toThrow();
  });
});
