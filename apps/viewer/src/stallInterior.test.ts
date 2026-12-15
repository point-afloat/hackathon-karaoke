import { describe, expect, it } from "vitest";
import { drawStallInterior, SHELF_SLOTS, STALL_NAMES, STALL_PICTURES } from "./stallInterior.js";
import { STALL_SLOTS, ownerMirrored, stallAt } from "./layout.js";
import { PALETTE } from "./palette.js";

function stubCtx() {
  const calls: { op: string; args: unknown[]; fill: string }[] = [];
  let fillStyle = "";
  const ctx = new Proxy(
    {},
    {
      get: (_t, op: string) => (op === "calls" ? calls : (...args: unknown[]) => calls.push({ op, args, fill: fillStyle })),
      set: (_t, prop: string, value: unknown) => {
        if (prop === "fillStyle") fillStyle = String(value);
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D & { calls: typeof calls };
  return ctx;
}

const goods = (ctx: ReturnType<typeof stubCtx>, color: string) => ctx.calls.filter((c) => c.op === "fillRect" && c.fill === color && c.args[2] === 14 && c.args[3] === 14).length;

describe("entering a stall", () => {
  it("steps into an open stall by clicking its picture, and not into a closed one or the open ground", () => {
    const r = STALL_SLOTS[0]!.rect;
    const mid = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    expect(stallAt(mid, [0, 1])).toBe(0);
    expect(stallAt(mid, [1, 2])).toBeUndefined();
    expect(stallAt({ x: 160, y: 120 }, [0, 1, 2, 3, 4, 5])).toBeUndefined();
  });

  it("lets you into a back stall only when a stall is open there", () => {
    const r = STALL_SLOTS[4]!.rect;
    const mid = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    expect(stallAt(mid, [0, 1, 2, 3])).toBeUndefined();
    expect(stallAt(mid, [0, 1, 2, 3, 4])).toBe(4);
  });

  it("names every stall", () => {
    expect(STALL_NAMES.length).toBe(STALL_SLOTS.length);
  });
});

describe("owners", () => {
  it("are mirrored on the right of the plaza, so they look towards the middle", () => {
    expect([0, 1, 2, 3, 4, 5].map(ownerMirrored)).toEqual([false, false, true, true, false, true]);
  });
});

describe("drawStallInterior", () => {
  it("shows the name of the stall and a Back button", () => {
    const ctx = stubCtx();
    drawStallInterior(ctx, { slot: 2, fraction: 1, boosted: false }, 1);
    const texts = ctx.calls.filter((c) => c.op === "fillText").map((c) => c.args[0]);
    expect(texts).toContain("Bakery");
    expect(texts).toContain("< Back");
  });

  it("fills as many boxes as the stock fills of eight", () => {
    for (const [fraction, boxes] of [[1, SHELF_SLOTS * 2], [0.5, SHELF_SLOTS], [0, 0]] as const) {
      const ctx = stubCtx();
      drawStallInterior(ctx, { slot: 0, fraction, boosted: false }, 0);
      expect(goods(ctx, PALETTE.gold)).toBe(boxes);
    }
  });
});

describe("a stall with a picture of its inside", () => {
  const picture = { name: "inside" } as unknown as CanvasImageSource;
  it("draws the picture over the whole canvas, then the stock bar, and no placeholder shelves", () => {
    const ctx = stubCtx();
    drawStallInterior(ctx, { slot: 0, fraction: 0.5, boosted: false }, 1, undefined, picture);
    const draws = ctx.calls.filter((c) => c.op === "drawImage");
    expect(draws).toHaveLength(1);
    expect(draws[0]!.args.slice(1)).toEqual([0, 0, 320, 180]);
    expect(goods(ctx, PALETTE.gold)).toBe(0);
    expect(ctx.calls.some((c) => c.op === "fillText" && String(c.args[0]).includes("placeholder"))).toBe(false);
  });
  it("shows the stock in the bar: half full is half of the inner height, from the bottom, boosted is brighter", () => {
    const fillOf = (fraction: number, boosted: boolean) => {
      const ctx = stubCtx();
      drawStallInterior(ctx, { slot: 0, fraction, boosted }, 1, undefined, picture);
      return ctx.calls.find((c) => c.op === "fillRect" && c.fill === (boosted ? PALETTE.goldGlow : PALETTE.gold));
    };
    expect(fillOf(0.5, false)!.args[3]).toBe(39);
    expect(fillOf(0.5, false)!.args[1]).toBe(44 + 1 + 78 - 39);
    expect(fillOf(0, false)!.args[3]).toBe(0);
    expect(fillOf(1.5, false)!.args[3]).toBe(78);
    expect(fillOf(1, true)).toBeDefined();
  });
  it("is used only by stalls that have a picture", () => {
    expect(STALL_PICTURES.has(0)).toBe(true);
    expect(STALL_PICTURES.has(2)).toBe(true); // the bakery
    expect(STALL_PICTURES.has(5)).toBe(true); // the cheese stall
    expect(STALL_PICTURES.has(4)).toBe(true); // stars & books
    expect(STALL_PICTURES.has(1)).toBe(true); // gifts & stars
    expect(STALL_PICTURES.has(3)).toBe(true); // wood & toys
    expect(STALL_PICTURES.has(6)).toBe(false); // a seventh stall would still get the placeholder
  });
});
