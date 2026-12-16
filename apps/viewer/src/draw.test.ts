import { DEFAULT_TREE_SETTINGS, type TreeSettings } from "./treeLights";
import { describe, expect, it } from "vitest";
import {
  DISTINCT_FOLK,
  STRIPES_INDEX,
  drawBackground,
  drawGate,
  drawGarlands,
  drawHouses,
  drawLamps,
  drawScene,
  ownerSprite,
  drawOwnerGlow,
  PETTING_HEARTS,
  pettingHeartSpots,
  drawSparkles,
  drawStall,
  drawTent,
  drawWorkerSprite,
  elfSprite,
  folkSprite,
  drawTree,
  drawWorker,
  drawStar,
  drawStallSprite,
  TOYS_SLOT,
  drawWorn,
  STAR_LOOKS,
  treeLightCount,
  type SceneState,
} from "./draw";
import { STALL_SLOTS } from "./layout";
import { PALETTE } from "./palette";
import type { ViewRecording, ViewState } from "./recording";
import { catPosition } from "./layout";
import { buildScene, type SceneStall } from "./sceneModel";
import { DECOS, GATE_DEPTH, TENT, stallDepth } from "./layout";
import type { ElfPainter } from "./painter";
import type { SceneWorker } from "./sceneModel";
import { stubCtx } from "./stubCtx";
import { tickView } from "./view";

const id = (n: number) => `${String(n).padStart(4, "0")}0000-0000-4000-8000-000000000000`;

function sceneOf(state: Partial<ViewState>, tick = 0) {
  const base: ViewState = { visitors: 0, Stalls: [], Workers: [], SimTasks: [], ...state };
  const recording: ViewRecording = {
    schemaVersion: 1,
    seed: 1,
    initialState: base,
    frames: tick > 0 ? [{ tick, state: base, events: [] }] : [],
  };
  return buildScene(tickView(recording, tick > 0 ? 1 : 0));
}

const state = (overrides: Partial<SceneState> = {}): SceneState => ({
  seconds: 12.3,
  workerPlaces: new Map(),
  ...overrides,
});

const stallOf = (fraction: number): SceneStall => ({
  slot: 0,
  id: "x",
  shortId: "x",
  fraction,
  low: fraction <= 0.2,
  boosted: false,
});

const goodsDrawn = (fraction: number) => {
  const ctx = stubCtx();
  drawStall(ctx, STALL_SLOTS[0]!.rect, stallOf(fraction), 1);
  return ctx.calls.filter((c) => c.op === "fillRect" && (PALETTE.goods as readonly string[]).includes(c.style as string)).length;
};
const usesColor = (ctx: ReturnType<typeof stubCtx>, color: string) => ctx.calls.some((c) => c.style === color);

describe("the plaza", () => {
  it.each([
    ["background", (c: ReturnType<typeof stubCtx>) => drawBackground(c, 3)],
    ["houses", (c: ReturnType<typeof stubCtx>) => drawHouses(c, 3)],
    ["tent", (c: ReturnType<typeof stubCtx>) => drawTent(c, 3)],
    ["gate", (c: ReturnType<typeof stubCtx>) => drawGate(c, 3)],
    ["lamps", (c: ReturnType<typeof stubCtx>) => drawLamps(c, 3)],
    ["garlands", (c: ReturnType<typeof stubCtx>) => drawGarlands(c, 3)],
    ["tree", (c: ReturnType<typeof stubCtx>) => drawTree(c, 100, 3)],
  ])("draws the %s without throwing", (_name, draw) => {
    const ctx = stubCtx();
    expect(() => draw(ctx)).not.toThrow();
    expect(ctx.calls.filter((c) => c.op === "fillRect").length).toBeGreaterThan(5);
  });

  it("gives the tree one light per 20 ticks up to 48", () => {
    expect(treeLightCount(0)).toBe(0);
    expect(treeLightCount(19)).toBe(0);
    expect(treeLightCount(20)).toBe(1);
    expect(treeLightCount(400)).toBe(20);
    expect(treeLightCount(100_000)).toBe(48);
  });

  it("draws more tree as the day goes on", () => {
    const early = stubCtx();
    const late = stubCtx();
    drawTree(early, 0, 1);
    drawTree(late, 2000, 1);
    expect(late.calls.length).toBeGreaterThan(early.calls.length);
  });
});

describe("stalls", () => {
  it("draws more goods for a full stall than a nearly empty one", () => {
    expect(goodsDrawn(1)).toBe(8);
    expect(goodsDrawn(0.5)).toBe(4);
    expect(goodsDrawn(0.1)).toBeLessThan(goodsDrawn(1));
    expect(goodsDrawn(0)).toBe(0);
  });

  it("shows the low-stock sign at or below 20% and not above", () => {
    const low = stubCtx();
    drawStall(low, STALL_SLOTS[0]!.rect, stallOf(0.2), 1);
    const fine = stubCtx();
    drawStall(fine, STALL_SLOTS[0]!.rect, stallOf(0.21), 1);
    expect(usesColor(low, PALETTE.alert)).toBe(true);
    expect(usesColor(fine, PALETTE.alert)).toBe(false);
  });

  it("draws a closed stall with shutters and no goods or sign", () => {
    const ctx = stubCtx();
    drawStall(ctx, STALL_SLOTS[1]!.rect, undefined, 1);
    expect(usesColor(ctx, PALETTE.shutter)).toBe(true);
    expect(usesColor(ctx, PALETTE.alert)).toBe(false);
    expect((PALETTE.goods as readonly string[]).some((g) => usesColor(ctx, g))).toBe(false);
  });
});

describe("workers", () => {
  const worker = (status: "busy" | "idle" | "releasing") => ({
    id: "w",
    shortId: "w",
    status,
    target: { x: 100, y: 100 },
    treated: false,
    level: 1,
  });

  it.each(["busy", "idle", "releasing"] as const)("draws a %s worker", (status) => {
    const ctx = stubCtx();
    expect(() => drawWorker(ctx, worker(status), { x: 90, y: 100 }, 2)).not.toThrow();
    expect(ctx.calls.length).toBeGreaterThan(3);
  });

  it("marks only a releasing worker", () => {
    const marked = stubCtx();
    drawWorker(marked, worker("releasing"), { x: 100, y: 100 }, 2);
    const plain = stubCtx();
    drawWorker(plain, worker("busy"), { x: 100, y: 100 }, 2);
    expect(usesColor(marked, PALETTE.releasing)).toBe(true);
    expect(usesColor(plain, PALETTE.releasing)).toBe(false);
  });
});

describe("what an elf wears", () => {
  const elf = (extra: Partial<SceneWorker> = {}): SceneWorker => ({ id: "w", shortId: "w", status: "idle", target: { x: 100, y: 100 }, treated: false, level: 1, ...extra });
  const colors = (w: SceneWorker, seconds = 2) => {
    const ctx = stubCtx();
    drawWorker(ctx, w, { x: 100, y: 100 }, seconds);
    return ctx;
  };

  it("draws each cosmetic in its colour, and nothing for an elf that wears none", () => {
    expect(usesColor(colors(elf()), PALETTE.scarfRed)).toBe(false);
    expect(usesColor(colors(elf({ wears: ["red_scarf"] })), PALETTE.scarfRed)).toBe(true);
    expect(usesColor(colors(elf({ wears: ["green_hat"] })), PALETTE.hatGreen)).toBe(true);
    expect(usesColor(colors(elf({ wears: ["candle_lantern"] })), PALETTE.lanternWood)).toBe(true);
  });

  it("draws nothing for a cosmetic it does not know, so a newer day still plays", () => {
    const plain = colors(elf());
    const odd = colors(elf({ wears: ["golden_crown"] }));
    expect(odd.calls.length).toBe(plain.calls.length);
  });

  it("shows the sleepy z only while sluggish, and only from the seconds and the flag", () => {
    expect(colors(elf({ sluggish: true })).calls.length).toBeGreaterThan(colors(elf()).calls.length);
    expect(colors(elf({ sluggish: true }), 3).calls).toEqual(colors(elf({ sluggish: true }), 3).calls);
  });
});

describe("drawScene with a background picture", () => {
  const picture = {} as CanvasImageSource;
  it("draws the picture once at the top left and none of the drawn ground", () => {
    const ctx = stubCtx();
    drawScene(ctx, sceneOf({}, 5), state({ background: picture }));
    const images = ctx.calls.filter((c) => c.op === "drawImage");
    expect(images).toHaveLength(1);
    expect(images[0]!.args).toEqual([picture, 0, 0, 320, 180]);
    // the first thing drawn is the picture: no ground fill comes before it
    expect(ctx.calls.findIndex((c) => c.op === "fillRect")).toBeGreaterThan(ctx.calls.findIndex((c) => c.op === "drawImage"));
  });
  it("draws more than the picture alone, and less ground than without it", () => {
    const withPicture = stubCtx();
    const without = stubCtx();
    drawScene(withPicture, sceneOf({}, 5), state({ background: picture }));
    drawScene(without, sceneOf({}, 5), state());
    expect(without.calls.some((c) => c.op === "drawImage")).toBe(false);
    expect(withPicture.calls.filter((c) => c.op === "fillRect").length).toBeLessThan(without.calls.filter((c) => c.op === "fillRect").length);
  });
});

describe("drawScene", () => {
  const texts = (ctx: ReturnType<typeof stubCtx>) =>
    ctx.calls.filter((c) => c.op === "fillText").map((c) => c.args[0] as string);

  it("writes no text: the HUD is a layer of the page, not part of the scene", () => {
    const ctx = stubCtx();
    drawScene(ctx, sceneOf({ visitors: 12, Workers: [{ id: id(1) }, { id: id(2) }] }), state());
    expect(texts(ctx)).toEqual([]);
  });

  it.each([
    ["no stalls", {}],
    ["one stall", { Stalls: [{ id: id(1), type: "t", stock: 5, maxStock: 100 }] }],
    ["eight stalls", { Stalls: Array.from({ length: 8 }, (_, i) => ({ id: id(i + 1), type: "t", stock: 50, maxStock: 100 })) }],
    ["200 visitors", { visitors: 200 }],
    ["30 workers", { Workers: Array.from({ length: 30 }, (_, i) => ({ id: id(i + 1), releasing: i % 3 === 0 })) }],
  ])("draws a scene with %s without throwing", (_name, overrides) => {
    const ctx = stubCtx();
    expect(() => drawScene(ctx, sceneOf(overrides as Partial<ViewState>, 300), state())).not.toThrow();
    expect(ctx.calls.length).toBeGreaterThan(100);
  });
});

describe("cozy visuals", () => {
  it("draws sparkles above a boosted stall in a scene, and none for a plain one", () => {
    const stalls = (boosted: boolean) => ({ Stalls: [{ id: id(1), type: "t", stock: 50, maxStock: 100, modifiers: boosted ? [{ factor: 2, expiresAtTick: 99 }] : [] }] });
    const top = STALL_SLOTS[0]!.rect.y;
    const above = (ctx: ReturnType<typeof stubCtx>) =>
      ctx.calls.filter((c) => c.op === "fillRect" && (c.args[1] as number) < top - 2 && (c.args[1] as number) > top - 14 && (c.args[0] as number) < 60).length;
    const boosted = stubCtx();
    drawScene(boosted, sceneOf(stalls(true), 5), state());
    const plain = stubCtx();
    drawScene(plain, sceneOf(stalls(false), 5), state());
    expect(above(boosted)).toBeGreaterThan(above(plain));
  });

  it("drawSparkles draws above the given area", () => {
    const ctx = stubCtx();
    drawSparkles(ctx, STALL_SLOTS[0]!.rect, 1);
    expect(ctx.calls.length).toBeGreaterThan(4);
    expect(ctx.calls.every((c) => (c.args[1] as number) < STALL_SLOTS[0]!.rect.y)).toBe(true);
  });

  it("draws a glow behind a treated elf only", () => {
    const w = { id: "w", shortId: "w", status: "busy" as const, target: { x: 100, y: 100 }, level: 1 };
    const treated = stubCtx();
    drawWorker(treated, { ...w, treated: true }, { x: 100, y: 100 }, 2);
    const plain = stubCtx();
    drawWorker(plain, { ...w, treated: false }, { x: 100, y: 100 }, 2);
    expect(usesColor(treated, PALETTE.treatGlow)).toBe(true);
    expect(usesColor(plain, PALETTE.treatGlow)).toBe(false);
  });
});

describe("level badges", () => {
  const worker = (level: number) => ({ id: "w", shortId: "w", status: "busy" as const, target: { x: 100, y: 100 }, treated: false, level });
  const draw = (level: number) => {
    const ctx = stubCtx();
    drawWorker(ctx, worker(level), { x: 100, y: 100 }, 2);
    return ctx;
  };

  it("draws no badge at level 1, a silver one at 2 and a gold one at 3", () => {
    expect(usesColor(draw(1), PALETTE.badgeSilver)).toBe(false);
    expect(usesColor(draw(1), PALETTE.badgeGold)).toBe(false);
    expect(usesColor(draw(2), PALETTE.badgeSilver)).toBe(true);
    expect(usesColor(draw(2), PALETTE.badgeGold)).toBe(false);
    expect(usesColor(draw(3), PALETTE.badgeGold)).toBe(true);
    expect(usesColor(draw(3), PALETTE.badgeSilver)).toBe(false);
  });

  it("draws the level 3 badge with a sparkle, so it takes more drawing than level 2", () => {
    expect(draw(3).calls.length).toBeGreaterThan(draw(2).calls.length);
  });
});

describe("the cheer meter is gone", () => {
  it("draws no stars in the HUD, whatever the service", () => {
    for (const service of [undefined, 0, 0.5, 1]) {
      const ctx = stubCtx();
      drawScene(ctx, { ...sceneOf({}, 3), service }, state());
      expect(usesColor(ctx, "#4a3a78")).toBe(false);
    }
  });
});

describe("the looks of visitors", () => {
  const looks = (count: number) => Array.from({ length: count }, (_, i) => folkSprite(i));

  it("gives the first figures all different looks, Howl, Sophie and the man in the striped hat among them", () => {
    const first = looks(DISTINCT_FOLK);
    expect(new Set(first).size).toBe(DISTINCT_FOLK);
    expect(first).toContain("folk_howl");
    expect(first).toContain("folk_sophie");
    expect(first).toContain("folk_stripes");
    for (let i = 0; i < 39; i++) expect(first).toContain(`folk_${i}`);
  });

  it("shows Howl and Sophie once and never again, however many figures there are", () => {
    const many = looks(500);
    expect(many.filter((n) => n === "folk_howl")).toHaveLength(1);
    expect(many.filter((n) => n === "folk_sophie")).toHaveLength(1);
  });

  it("never shows two men in striped hats: one figure at one place, once, however many figures there are", () => {
    for (const count of [10, 25, 60, 500]) expect(looks(count).filter((n) => n === "folk_stripes").length).toBe(count > STRIPES_INDEX ? 1 : 0);
  });

  it("repeats looks only after every look has been used, and then only the ordinary ones", () => {
    const seen = new Set<string>();
    looks(80).forEach((n, i) => {
      if (i < DISTINCT_FOLK) expect(seen.has(n), `figure ${i} repeats ${n}`).toBe(false);
      else expect(n).toMatch(/^folk_\d+$/);
      seen.add(n);
    });
  });
});

describe("drawScene with a sprite atlas", () => {
  const frame = { x: 0, y: 0, w: 30, h: 30, dw: 10, dh: 10 };
  const names = [
    ...[0, 1, 2, 3].flatMap((i) => [`stall_open_${i}`, `stall_closed_${i}`, `stall_open_${i}_m`, `stall_closed_${i}_m`, `stallf_open_${i}`, `stallf_closed_${i}`]),
    "tree", "prop_bubble", "prop_cat_white", "prop_cat_black", "prop_pigeon", "prop_cat_white_walk", "prop_cat_white_sit", "prop_cat_black_walk", "prop_cat_black_lie",
    ...Array.from({ length: 6 }, (_, i) => `bauble_${i}`),
    ...Array.from({ length: 4 }, (_, i) => `present_${i}`),
    ...Array.from({ length: 4 }, (_, c) => Array.from({ length: 5 }, (_, st) => `bulb_${c}_${st}`)).flat(),
    ...Array.from({ length: 39 }, (_, i) => `folk_${i}`),
    "folk_howl", "folk_sophie",
    "deco_snowman", "deco_sled", "deco_snowcat", "stallx_5", "stallx_6", "stall_toys", "stall_toys_m",
    "snow_small_0", "snow_small_1", "snow_small_2", "snow_small_3", "snow_small_4", "snow_small_5", "snow_small_6", "snow_small_7",
    "snow_mid_0", "snow_mid_1", "snow_mid_2", "snow_mid_3", "snow_mid_4", "snow_mid_5",
    "snow_big_0", "snow_big_1", "snow_big_2", "snow_big_3", "snow_big_4", "snow_big_5",
    ...Array.from({ length: 4 }, (_, i) => `elf_${i}`),
    "gate",
  ];
  const image = { name: "atlas" } as unknown as CanvasImageSource;
  const atlas = { image, scale: 3, frames: new Map(names.map((n) => [n, { ...frame, x: names.indexOf(n), ...(n === "gate" ? { dw: 64, dh: 45 } : {}) }])) };
  const drawn = (ctx: ReturnType<typeof stubCtx>) => ctx.calls.filter((c) => c.op === "drawImage").map((c) => names[(c.args[1] as number)]);

  describe("the man in the striped hat", () => {
    const withHim = [...names, "folk_stripes"];
    const sheet = { ...atlas, frames: new Map(withHim.map((n) => [n, { ...frame, x: withHim.indexOf(n), ...(n === "gate" ? { dw: 64, dh: 45 } : {}) }])) };
    const stripesDrawn = (found: boolean, figure?: { place: { x: number; y: number }; hop: number; t: number; effect: boolean; facing: 1 | -1 }) => {
      const ctx = stubCtx();
      const model = { ...sceneOf({ visitors: 40 }, 5), ...(found ? { stripes: { foundBy: "elf", tick: 4 } } : {}) };
      drawScene(ctx, model, state({ sprites: sheet, snow: 0, ...(figure ? { stripesFound: figure } : {}) }));
      return { count: ctx.calls.filter((c) => c.op === "drawImage" && withHim[c.args[1] as number] === "folk_stripes").length, ctx };
    };
    it("is one figure in the crowd until he is found, and gone from it afterwards", () => {
      expect(stripesDrawn(false).count).toBe(1);
      expect(stripesDrawn(true).count).toBe(0);
    });
    it("is drawn once, with his circle and sparkles, while he is being found, and never twice", () => {
      const figure = { place: { x: 100, y: 110 }, hop: 0, t: 0.5, effect: true, facing: 1 as const };
      const { count, ctx } = stripesDrawn(true, figure);
      expect(count).toBe(1);
      expect(ctx.calls.some((c) => c.op === "fillRect" && c.style === "#e0362f")).toBe(true);
      expect(ctx.calls.some((c) => c.op === "fillRect" && c.style === PALETTE.goldGlow)).toBe(true); // the sparkles
      const walking = stripesDrawn(true, { ...figure, effect: false, t: 5 });
      expect(walking.count).toBe(1);
      expect(walking.ctx.calls.some((c) => c.op === "fillRect" && c.style === "#e0362f")).toBe(false);
    });
  });

  describe("the stall owners", () => {
    it("stand at a stall only once it exists: none in a closed market, every one of the open stalls after that", () => {
      const withOwners = [...names, ...Array.from({ length: 6 }, (_, i) => [`owner_${i}`, `owner_${i}_1`, `owner_${i}_2`, `owner_${i}_3`]).flat()];
      const sheet = { ...atlas, frames: new Map(withOwners.map((n) => [n, { ...frame, x: withOwners.indexOf(n), ...(n === "gate" ? { dw: 64, dh: 45 } : {}) }])) };
      const owners = (count: number) => {
        const ctx = stubCtx();
        const stalls = Array.from({ length: count }, (_, i) => ({ id: id(i + 1), type: "t", stock: 50, maxStock: 100 }));
        drawScene(ctx, sceneOf({ Stalls: stalls } as unknown as Partial<ViewState>, 5), state({ sprites: sheet, snow: 0 }));
        return ctx.calls.filter((c) => c.op === "drawImage").map((c) => withOwners[c.args[1] as number]!).filter((n) => n.startsWith("owner_")).map((n) => n.slice(0, 7));
      };
      expect(owners(0)).toEqual([]);
      expect(owners(1)).toEqual(["owner_0"]);
      expect(owners(6).sort()).toEqual(["owner_0", "owner_1", "owner_2", "owner_3", "owner_4", "owner_5"]);
    });
  });

  describe("the two fixed back stalls", () => {
    const withStalls = (count: number) => {
      const ctx = stubCtx();
      const stalls = Array.from({ length: count }, (_, i) => ({ id: id(i + 1), type: "t", stock: 50, maxStock: 100 }));
      drawScene(ctx, sceneOf({ Stalls: stalls } as unknown as Partial<ViewState>, 5), state({ sprites: atlas, snow: 0 }));
      return drawn(ctx);
    };

    it("are drawn closed, as plain straight stalls, while no stall is in their slot", () => {
      for (const count of [0, 1, 4]) {
        const list = withStalls(count);
        expect(list.filter((n) => n === "stallx_5" || n === "stallx_6")).toHaveLength(0);
        expect(list.filter((n) => n?.startsWith("stallf_closed"))).toHaveLength(2);
      }
    });

    it("show their own look once a stall is in their slot: the stargazer's at the back left, the cheese stall at the back right", () => {
      const five = withStalls(5);
      expect(five.filter((n) => n === "stallx_6")).toHaveLength(1);
      expect(five.filter((n) => n === "stallx_5")).toHaveLength(0);
      expect(five.filter((n) => n?.startsWith("stallf_closed"))).toHaveLength(1);
      const six = withStalls(6);
      expect(six.filter((n) => n === "stallx_5")).toHaveLength(1);
      expect(six.filter((n) => n === "stallx_6")).toHaveLength(1);
      expect(six.filter((n) => n?.startsWith("stallf_"))).toHaveLength(0);
    });

    it("falls back to the plain straight stall without the cheese sprite", () => {
      const bare = { ...atlas, frames: new Map([...atlas.frames].filter(([n]) => n !== "stallx_5" && n !== "stallx_6")) };
      const ctx = stubCtx();
      drawScene(ctx, sceneOf({} as Partial<ViewState>, 5), state({ sprites: bare, snow: 0 }));
      expect(drawn(ctx).filter((n) => n?.startsWith("stallf_"))).toHaveLength(2);
    });
  });

  describe("decorations", () => {
    it("draws the snowman, the sled and the snow cat at their places, sorted by their feet", () => {
      const ctx = stubCtx();
      drawScene(ctx, sceneOf({} as Partial<ViewState>, 5), state({ sprites: atlas, snow: 0 }));
      const list = drawn(ctx);
      for (const d of DECOS) expect(list).toContain(d.sprite);
      expect(DECOS.map((d) => d.sprite)).toEqual(["deco_snowman", "deco_sled", "deco_snowcat"]);
    });
  });

  describe("La Befana", () => {
    const withNames = (extra: string[]) => {
      const all = [...names, ...extra];
      return { all, atlas: { ...atlas, frames: new Map(all.map((n) => [n, { ...frame, x: all.indexOf(n), ...(n === "gate" ? { dw: 64, dh: 45 } : {}) }])) } };
    };
    const figure = { place: { x: 160, y: 118 }, pose: "call" as const, calling: true, line: "Hoo hoo!", handingOut: false };
    const draw = (extra: string[], befana?: typeof figure) => {
      const { all, atlas: a } = withNames(extra);
      const ctx = stubCtx();
      drawScene(ctx, sceneOf({}, 5), state({ sprites: a, snow: 0, ...(befana ? { befana } : {}) }));
      return ctx.calls.filter((c) => c.op === "drawImage").map((c) => all[c.args[1] as number]!);
    };

    it("is drawn with her own sprite when the atlas has it", () => {
      const list = draw(["befana_call", "befana_front", "folk_12"], figure);
      expect(list.filter((n) => n.startsWith("befana_"))).toEqual(["befana_call"]);
    });
    it("is drawn as a townsfolk figure until she has sprites", () => {
      const list = draw(["folk_12"], figure);
      expect(list.filter((n) => n === "folk_12")).toHaveLength(1);
    });
    it("is not drawn when she is not there", () => {
      expect(draw(["befana_call", "folk_12"]).filter((n) => n === "befana_call" || n === "folk_12")).toHaveLength(0);
    });
  });

  describe("the choir", () => {
    const poses = ["front_sing", "front_smile", "back", "right_sing", "right_smile", "left_sing"];
    const extra = [
      ...[0, 1, 2, 3].flatMap((i) => poses.map((p) => `choir_${i}_${p}`)),
      "note_big_0", "note_big_1", "note_big_2", "note_big_4", "note_big_5", "note_mid_0",
    ];
    const all = [...names, ...extra];
    const withChoir = { ...atlas, frames: new Map(all.map((n) => [n, { ...frame, x: all.indexOf(n), ...(n === "gate" ? { dw: 64, dh: 45 } : {}) }])) };
    const drawnAll = (ctx: ReturnType<typeof stubCtx>) => ctx.calls.filter((c) => c.op === "drawImage").map((c) => all[c.args[1] as number]!);
    const row = (pose: string, singing: boolean, ys = [114, 117, 117, 114]) =>
      [0, 1, 2, 3].map((index) => ({ index, place: { x: 140 + index * 14, y: ys[index]! }, pose: pose as "front_sing", singing }));
    const scene = (choir: ReturnType<typeof row> | undefined, sprites = withChoir) => {
      const ctx = stubCtx();
      drawScene(ctx, sceneOf({}, 5), state({ sprites, snow: 0, ...(choir ? { choir } : {}) }));
      return drawnAll(ctx);
    };

    it("draws four figures in the row, with notes while they sing", () => {
      const list = scene(row("front_sing", true));
      for (const i of [0, 1, 2, 3]) expect(list).toContain(`choir_${i}_front_sing`);
      expect(list.filter((n) => n.startsWith("choir_"))).toHaveLength(4);
      expect(list.filter((n) => n.startsWith("note_")).length).toBeGreaterThan(0);
    });

    it("draws the side and back poses while walking, and no notes", () => {
      for (const pose of ["right_sing", "left_sing", "back"]) {
        const list = scene(row(pose, false));
        expect(list.filter((n) => n.endsWith(`_${pose}`))).toHaveLength(4);
        expect(list.filter((n) => n.startsWith("note_"))).toHaveLength(0);
      }
    });

    it("draws nothing without a choir or without the sprites", () => {
      expect(scene(undefined).filter((n) => n.startsWith("choir_") || n.startsWith("note_"))).toHaveLength(0);
      expect(scene(row("front_sing", true), atlas).filter((n) => n.startsWith("choir_") || n.startsWith("note_"))).toHaveLength(0);
    });

    it("puts a singer behind the tree when the feet are above its base and in front when below", () => {
      const list = scene(row("front_sing", true, [100, 150, 150, 100]));
      const tree = list.indexOf("tree");
      expect(tree).toBeGreaterThan(-1);
      expect(list.indexOf("choir_0_front_sing")).toBeLessThan(tree);
      expect(list.indexOf("choir_1_front_sing")).toBeGreaterThan(tree);
    });
  });

  describe("snow", () => {
    const names_ = (snow?: number, sprites = atlas) => {
      const ctx = stubCtx();
      const w = { id: id(1) };
      drawScene(ctx, sceneOf({ Workers: [w] } as unknown as Partial<ViewState>, 5), state({ sprites, workerPlaces: new Map([[w.id, { x: 50, y: 120 }]]), ...(snow === undefined ? {} : { snow }) }));
      return drawn(ctx);
    };
    const isFlake = (n: string | undefined) => n?.startsWith("snow_") === true;

    it("falls in three layers: the small far flakes behind the figures, the others over them", () => {
      const list = names_();
      const elf = list.findIndex((n) => n?.startsWith("elf_"));
      const flakes = list.map((n, i) => (isFlake(n) ? i : -1)).filter((i) => i >= 0);
      expect(flakes.length).toBe(70 + 26 + 9);
      expect(flakes.some((i) => i < elf)).toBe(true);
      expect(flakes.some((i) => i > elf)).toBe(true);
      expect(list.filter((n) => n?.startsWith("snow_small_"))).toHaveLength(70);
      // the far ones all come before the elf, the middle and near ones after it
      expect(list.slice(0, elf).every((n) => !n?.startsWith("snow_mid_") && !n?.startsWith("snow_big_"))).toBe(true);
      expect(list.slice(elf).some((n) => n?.startsWith("snow_small_"))).toBe(false);
    });

    it("snows less with a lower strength, and not at all at 0", () => {
      expect(names_(0.5).filter(isFlake).length).toBeLessThan(names_(1).filter(isFlake).length);
      expect(names_(0).filter(isFlake)).toHaveLength(0);
    });

    it("draws no snow when the atlas has no flakes", () => {
      const bare = { ...atlas, frames: new Map([...atlas.frames].filter(([n]) => !n.startsWith("snow_"))) };
      expect(names_(undefined, bare).filter(isFlake)).toHaveLength(0);
    });
  });

  describe("figures turn to the way they walk", () => {
    const mirroredCalls = (facing: SceneState["facing"], withWorker = true) => {
      const ctx = stubCtx();
      const w = { id: id(1) };
      drawScene(
        ctx,
        sceneOf({ ...(withWorker ? { Workers: [w] } : {}), visitors: 1 } as unknown as Partial<ViewState>, 5),
        state({ sprites: atlas, workerPlaces: new Map([[w.id, { x: 50, y: 120 }]]), visitorPlaces: [{ x: 200, y: 110 }], ...(facing ? { facing } : {}) }),
      );
      return ctx.calls.filter((c) => c.op === "scale" && c.args[0] === -1).length;
    };

    it("draws a figure facing left mirrored and one facing right as it is", () => {
      // the cats may be mirrored too, so count against the same scene with nobody facing left
      const base = mirroredCalls(undefined);
      expect(mirroredCalls(new Map([[id(1), 1 as const], ["v0", 1 as const]]))).toBe(base);
      expect(mirroredCalls(new Map([[id(1), -1 as const]]))).toBe(base + 1); // the elf
      expect(mirroredCalls(new Map([["v0", -1 as const]]))).toBe(base + 1); // the visitor
      expect(mirroredCalls(new Map([[id(1), -1 as const], ["v0", -1 as const]]))).toBe(base + 2);
    });
  });

  describe("the cats", () => {
    const drawnCats = (cats?: SceneState["cats"], seconds = 12.3) => {
      const ctx = stubCtx();
      drawScene(ctx, sceneOf({}), state({ sprites: atlas, seconds, ...(cats ? { cats } : {}) }));
      return ctx;
    };
    it("are drawn where their route puts them at the clock", () => {
      const ctx = drawnCats(undefined, 300);
      const white = catPosition("white", 300);
      expect(ctx.calls.some((c) => c.op === "drawImage" && c.args[5] !== undefined && Math.abs((c.args[5] as number) - white.x) < 40)).toBe(true);
    });
    it("show a walking cat walking, a cat at rest sitting up or lying, and a petted one lying", () => {
      const cat = (sitting: boolean, petted: boolean, stop: number, facing: 1 | -1 = 1) => ({ place: { x: 200, y: 110 }, sitting, petted, facing, stop });
      const names = (white: ReturnType<typeof cat>) => drawn(drawnCats(new Map([["white", white], ["black", cat(false, false, 0)]])));
      expect(names(cat(false, false, 0))).toContain("prop_cat_white_walk");
      expect(names(cat(true, false, 0))).toContain("prop_cat_white_sit");
      expect(names(cat(true, false, 1))).toContain("prop_cat_white");
      expect(names(cat(true, true, 0))).toContain("prop_cat_white");
      expect(names(cat(false, false, 0))).toContain("prop_cat_black_walk");
    });
    it("mirror a cat that walks to the left, and only then", () => {
      const mirrored = (facing: 1 | -1) =>
        drawnCats(new Map([["white", { place: { x: 200, y: 110 }, sitting: false, petted: false, facing, stop: 0 }], ["black", { place: { x: 100, y: 125 }, sitting: false, petted: false, facing: 1 as const, stop: 0 }]])).calls.some((c) => c.op === "scale" && c.args[0] === -1);
      expect(mirrored(-1)).toBe(true);
      expect(mirrored(1)).toBe(false);
    });
    it("spawn several hearts around a petted cat, in new places as time goes on", () => {
      const a = pettingHeartSpots(200, 110, 5);
      expect(a).toHaveLength(PETTING_HEARTS);
      expect(new Set(a.map((p) => `${p.x},${p.y}`)).size).toBeGreaterThan(2);
      const b = pettingHeartSpots(200, 110, 6.7);
      expect(b.map((p) => `${p.x},${p.y}`)).not.toEqual(a.map((p) => `${p.x},${p.y}`));
      for (let t = 0; t < 60; t += 0.37) for (const p of pettingHeartSpots(200, 110, t)) expect(Math.abs(p.x - 200)).toBeLessThanOrEqual(10);
    });
    it("show a heart above a petted cat and none above the others", () => {
      const hearts = (petted: boolean) =>
        drawnCats(new Map([["white", { place: { x: 200, y: 110 }, sitting: true, petted, facing: 1 as const, stop: 0 }], ["black", { place: { x: 100, y: 125 }, sitting: false, petted: false, facing: -1 as const, stop: 0 }]])).calls.filter((c) => c.style === PALETTE.rose).length;
      expect(hearts(true)).toBeGreaterThan(hearts(false)); // the rest of the scene uses rose too
    });
  });

  describe("an elf with an avatar", () => {
    const painted = { name: "painted" } as unknown as HTMLCanvasElement;
    const painter = { paint: () => painted } as unknown as ElfPainter;
    const avatar = { look: 1, hat: 3, scarf: 0, coat: 5 };
    const draw = (level: number, withAvatar: boolean) => {
      const ctx = stubCtx();
      const w = { id: id(1), level };
      const model = sceneOf({ Workers: [w] } as unknown as Partial<ViewState>, 5);
      const extra = withAvatar ? { avatars: new Map([[w.id, avatar]]), painter } : {};
      drawScene(ctx, model, state({ sprites: atlas, ...extra }));
      return ctx;
    };
    const imagesDrawn = (ctx: ReturnType<typeof stubCtx>) => ctx.calls.filter((c) => c.op === "drawImage").map((c) => c.args[0]);
    const badge = (ctx: ReturnType<typeof stubCtx>, color: string) => ctx.calls.some((c) => c.op === "fillRect" && c.style === color);

    it("is drawn from the painter's picture, with its look", () => {
      expect(imagesDrawn(draw(1, true))).toContain(painted);
    });

    it("keeps its look at higher levels instead of the crowned one", () => {
      const ctx = draw(3, true);
      expect(imagesDrawn(ctx)).toContain(painted);
      expect(drawn(ctx).includes("elf_3")).toBe(false);
    });

    it("is drawn by the old rule without an avatar", () => {
      const ctx = draw(2, false);
      expect(imagesDrawn(ctx)).not.toContain(painted);
      expect(drawn(ctx)).toContain("elf_2");
    });

    it("is drawn by the old rule when the painter makes no picture", () => {
      const ctx = stubCtx();
      const w = { id: id(1), level: 1 };
      const none = { paint: () => undefined } as unknown as ElfPainter;
      drawScene(ctx, sceneOf({ Workers: [w] } as unknown as Partial<ViewState>, 5), state({ sprites: atlas, avatars: new Map([[w.id, avatar]]), painter: none }));
      expect(drawn(ctx).some((n) => n?.startsWith("elf_"))).toBe(true);
    });

    it("is drawn mirrored when it walks left", () => {
      const w = { id: id(1), level: 2 };
      const common = { sprites: atlas, avatars: new Map([[w.id, avatar]]), painter, workerPlaces: new Map([[w.id, { x: 50, y: 120 }]]) };
      const flat = (facing?: SceneState["facing"]) => {
        const c = stubCtx();
        drawScene(c, sceneOf({ Workers: [w] } as unknown as Partial<ViewState>, 5), state({ ...common, ...(facing ? { facing } : {}) }));
        return c;
      };
      const mirroredPaint = (c: ReturnType<typeof stubCtx>) => {
        const i = c.calls.findIndex((x) => x.op === "drawImage" && x.args[0] === painted);
        return c.calls[i - 1]?.op === "scale" && c.calls[i - 1]?.args[0] === -1; // right before the picture
      };
      expect(mirroredPaint(flat())).toBe(false);
      expect(mirroredPaint(flat(new Map([[w.id, -1 as const]])))).toBe(true);
    });

    it("shows a silver badge at level 2, a gold one at level 3 and none at level 1", () => {
      expect(badge(draw(1, true), PALETTE.badgeSilver) || badge(draw(1, true), PALETTE.badgeGold)).toBe(false);
      expect(badge(draw(2, true), PALETTE.badgeSilver)).toBe(true);
      expect(badge(draw(2, true), PALETTE.badgeGold)).toBe(false);
      expect(badge(draw(3, true), PALETTE.badgeGold)).toBe(true);
    });
  });

  describe("depth", () => {
    // slot 1 is an angled stall on the left whose feet are at y 132
    const order = (y: number) => {
      const ctx = stubCtx();
      const w = { id: id(1) };
      drawScene(ctx, sceneOf({ Workers: [w] } as unknown as Partial<ViewState>, 5), state({ sprites: atlas, workerPlaces: new Map([[w.id, { x: 50, y }]]) }));
      const list = drawn(ctx);
      return { elf: list.findIndex((n) => n?.startsWith("elf_")), stall: list.indexOf("stall_closed_1") };
    };

    it("stands an elf behind a stall when its feet are above the stall's feet", () => {
      const { elf, stall } = order(stallDepth(1) - 6);
      expect(elf).toBeGreaterThanOrEqual(0);
      expect(elf).toBeLessThan(stall);
    });

    it("stands an elf in front of a stall when its feet are below the stall's feet", () => {
      const { elf, stall } = order(stallDepth(1) + 6);
      expect(elf).toBeGreaterThan(stall);
    });

    it("sorts the stalls among themselves, the back ones first", () => {
      const ctx = stubCtx();
      drawScene(ctx, sceneOf({}, 5), state({ sprites: atlas }));
      const list = drawn(ctx);
      expect(list.indexOf("stallx_6")).toBeLessThan(list.indexOf("stall_closed_1"));
      expect(list.indexOf("stallx_5")).toBeLessThan(list.indexOf("stall_closed_1"));
    });
  });

  describe("the gate", () => {
    // the frame of the gate is its own layer, sorted by its feet like the stalls
    const backdrop = { name: "background" } as unknown as CanvasImageSource;
    const order = (y: number, withBackground = true) => {
      const ctx = stubCtx();
      const w = { id: id(1) };
      drawScene(ctx, sceneOf({ Workers: [w] } as unknown as Partial<ViewState>, 5), state({ sprites: atlas, ...(withBackground ? { background: backdrop } : {}), workerPlaces: new Map([[w.id, { x: 160, y }]]) }));
      const calls = ctx.calls.filter((c) => c.op === "drawImage" && c.args[0] === image);
      const list = calls.map((c) => names[c.args[1] as number]);
      return { elf: list.findIndex((n) => n?.startsWith("elf_")), gate: list.indexOf("gate"), call: calls[list.indexOf("gate")] };
    };

    it("is drawn exactly over its place in the background", () => {
      const { call } = order(100);
      expect(call!.args.slice(5)).toEqual([128, 119, 64, 45]);
    });

    it("hides an elf standing behind it", () => {
      const { elf, gate } = order(GATE_DEPTH - 8);
      expect(elf).toBeGreaterThanOrEqual(0);
      expect(elf).toBeLessThan(gate);
    });

    it("stands an elf at the entry, or in front of it, over the frame", () => {
      for (const y of [GATE_DEPTH, GATE_DEPTH + 6]) {
        const { elf, gate } = order(y);
        expect(elf).toBeGreaterThan(gate);
      }
    });

    it("is not drawn twice over when there is no background picture", () => {
      expect(order(100, false).gate).toBe(-1);
    });
  });

  it("draws an open stall in the slot with a stall and closed ones elsewhere", () => {
    const ctx = stubCtx();
    const stalls = { Stalls: [{ id: id(1), type: "t", stock: 50, maxStock: 100 }] } as unknown as Partial<ViewState>;
    drawScene(ctx, sceneOf(stalls, 5), state({ sprites: atlas }));
    const names = drawn(ctx);
    expect(names.filter((n) => n?.startsWith("stall_open"))).toEqual(["stall_open_0"]);
    expect(names.filter((n) => n?.startsWith("stall_closed"))).toHaveLength(3); // angled slots 1 to 3
    expect(names.filter((n) => n?.startsWith("stallf_closed"))).toHaveLength(2); // the two at the back are closed too, with no stall in their slot
    expect(names.filter((n) => /^stall_open/.test(String(n)))).toHaveLength(1); // one open stall, in the first slot
  });

  it("shows no stock bar: a healthy stall is only its sprite, a nearly empty one also gets the sign", () => {
    const healthy = stubCtx();
    const full = { Stalls: [{ id: id(1), type: "t", stock: 90, maxStock: 100 }] } as unknown as Partial<ViewState>;
    drawScene(healthy, sceneOf(full, 5), state({ sprites: atlas, background: image }));
    expect(healthy.calls.some((c) => c.op === "fillRect" && (c.style === PALETTE.green || c.style === PALETTE.alert))).toBe(false);
    const low = stubCtx();
    const nearlyEmpty = { Stalls: [{ id: id(1), type: "t", stock: 5, maxStock: 100 }] } as unknown as Partial<ViewState>;
    drawScene(low, sceneOf(nearlyEmpty, 5), state({ sprites: atlas, background: image }));
    expect(low.calls.some((c) => c.op === "fillRect" && c.style === PALETTE.alert)).toBe(true);
  });

  it("faces the stalls on the left of the square one way and mirrors the ones on the right", () => {
    const ctx = stubCtx();
    drawScene(ctx, sceneOf({}, 5), state({ sprites: atlas }));
    const stalls = ctx.calls.filter((c) => c.op === "drawImage" && String(names[c.args[1] as number]).startsWith("stall_"));
    expect(stalls).toHaveLength(4); // the two at the back are straight on
    expect(ctx.calls.filter((c) => c.op === "drawImage" && String(names[c.args[1] as number]).startsWith("stallf_closed"))).toHaveLength(2); // the back ones are closed, straight on
    for (const c of stalls) {
      const centre = (c.args[5] as number) + (c.args[7] as number) / 2;
      expect(String(names[c.args[1] as number]).endsWith("_m")).toBe(centre > 160);
    }
  });

  it("hangs nothing on the tree when it has no record of one (an old day): a bare tree", () => {
    for (const tick of [0, 160, 100000]) {
      const ctx = stubCtx();
      drawScene(ctx, sceneOf({}, tick), state({ sprites: atlas }));
      expect(drawn(ctx).filter((n) => n?.startsWith("bauble_") || n?.startsWith("bulb_"))).toHaveLength(0);
    }
  });

  describe("the tree's lights", () => {
    const treeOf = (tree: unknown) => sceneOf({ tree } as Partial<ViewState>, 100000);
    const bulbs = (tree: unknown, settings?: TreeSettings) => {
      const ctx = stubCtx();
      drawScene(ctx, treeOf(tree), state({ sprites: atlas, ...(settings ? { treeSettings: settings } : {}) }));
      return drawn(ctx).filter((n) => n?.startsWith("bulb_"));
    };
    const at = (h: number) => (h * 60) / 5;

    it("draws a dim bulb for every slot of every wire on a tree with no commits, and no old baubles", () => {
      const ctx = stubCtx();
      drawScene(ctx, treeOf({ commits: {}, ornaments: [] }), state({ sprites: atlas }));
      const names = drawn(ctx);
      expect(names.filter((n) => n?.startsWith("bulb_") && n.endsWith("_0"))).toHaveLength(20);
      expect(names.filter((n) => n?.startsWith("bauble_"))).toHaveLength(0);
    });

    it("draws one bulb for every half hour with a half-hour setting", () => {
      expect(bulbs({ commits: {}, ornaments: [] }, { ...DEFAULT_TREE_SETTINGS, slotMinutes: 30 })).toHaveLength(40);
    });

    it("draws the stage of the commits in a slot, in the colour of the player's wire", () => {
      const list = bulbs({ commits: { a: { [at(9)]: 1, [at(10)]: 3, [at(11)]: 6 } }, ornaments: [] });
      expect(list.filter((n) => n?.startsWith("bulb_0_")).sort()).toEqual(["bulb_0_0", "bulb_0_0", "bulb_0_1", "bulb_0_2", "bulb_0_3"]);
    });

    it("never hangs an ornament, however many the state holds: they would clash with the lights", () => {
      const ctx = stubCtx();
      drawScene(ctx, treeOf({ commits: {}, ornaments: ["a", "b", "c", "d", "e"] }), state({ sprites: atlas }));
      expect(drawn(ctx).filter((n) => n?.startsWith("bauble_"))).toHaveLength(0);
    });

    it("draws the bulbs the same way at the same time, and only the sparkling one changes with the clock", () => {
      const tree = { commits: { a: { [at(9)]: 20 } }, ornaments: [] };
      const frameAt = (seconds: number) => {
        const ctx = stubCtx();
        drawScene(ctx, treeOf(tree), state({ sprites: atlas, seconds }));
        return drawn(ctx).filter((n) => n?.startsWith("bulb_"));
      };
      expect(frameAt(1)).toEqual(frameAt(1));
      expect(new Set([0, 0.3, 0.6, 0.9, 1.2].map(frameAt).map((l) => l.filter((n) => n !== "bulb_0_3" && n !== "bulb_0_4").join()))).toEqual(new Set([frameAt(0).filter((n) => n !== "bulb_0_3" && n !== "bulb_0_4").join()]));
    });
  });

  it("draws the tree, the presents and the animals", () => {
    const ctx = stubCtx();
    drawScene(ctx, sceneOf({}, 5), state({ sprites: atlas }));
    const names = drawn(ctx);
    expect(names).toContain("tree");
    expect(names.filter((n) => n?.startsWith("present_"))).toHaveLength(4);
    expect(names.filter((n) => n?.startsWith("prop_cat_white"))).toHaveLength(1); // one picture for each cat, in its pose
    expect(names.filter((n) => n?.startsWith("prop_cat_black"))).toHaveLength(1);
    expect(names).toContain("prop_pigeon");
  });

  it("draws a townsfolk sprite for every visitor figure", () => {
    const ctx = stubCtx();
    drawScene(ctx, sceneOf({ visitors: 10 }, 5), state({ sprites: atlas }));
    expect(drawn(ctx).filter((n) => n?.startsWith("folk_"))).toHaveLength(10);
  });

  it("uses the elf for the level and a bubble while working", () => {
    expect(elfSprite(2, "x")).toBe("elf_2");
    expect(elfSprite(3, "x")).toBe("elf_3");
    expect(["elf_0", "elf_1"]).toContain(elfSprite(1, "x"));
    expect(elfSprite(1, "ab")).toBe(elfSprite(1, "ab")); // stable for an id
    const ctx = stubCtx();
    const worker = { id: "w", shortId: "w", status: "busy", target: { x: 100, y: 100 }, treated: false, level: 3 } as const;
    drawWorkerSprite(ctx, atlas, worker, { x: 100, y: 100 }, 1);
    const names = drawn(ctx);
    expect(names).toEqual(["elf_3", "prop_bubble"]);
    const ctx2 = stubCtx();
    drawWorkerSprite(ctx2, atlas, { ...worker, status: "idle" }, { x: 100, y: 100 }, 1);
    expect(drawn(ctx2)).toEqual(["elf_3"]);
  });

  it("draws La Befana's tent as a sprite when the atlas has one, and the old tent when it does not", () => {
    const withTent = { ...atlas, frames: new Map([...atlas.frames, ["tent", { ...frame, x: 999 }]]) };
    const ctx = stubCtx();
    drawScene(ctx, sceneOf({}, 5), state({ sprites: withTent, background: image }));
    const tent = ctx.calls.find((c) => c.op === "drawImage" && c.args[1] === 999)!;
    expect(tent.args.slice(5)).toEqual([TENT.x + TENT.w / 2 - 5, TENT.y + TENT.h - 10, 10, 10]); // bottom centre of the tent area
    const old = stubCtx();
    drawScene(old, sceneOf({}, 5), state({ sprites: atlas, background: image }));
    expect(old.calls.some((c) => c.op === "drawImage" && c.args[1] === 999)).toBe(false);
    expect(old.calls.some((c) => c.style === PALETTE.roof)).toBe(true); // the drawn tent is there
  });

  it("draws no boxes around figures: no shadow, no glow rectangle behind an elf", () => {
    const ctx = stubCtx();
    const worker = { id: "w", shortId: "w", status: "busy", target: { x: 100, y: 100 }, treated: true, level: 1 } as const;
    drawWorkerSprite(ctx, atlas, worker, { x: 100, y: 100 }, 1);
    drawScene(ctx, sceneOf({ visitors: 5 }, 5), state({ sprites: atlas, background: image }));
    expect(ctx.calls.some((c) => c.op === "fillRect" && (c.style === PALETTE.shadow || c.style === PALETTE.treatGlow))).toBe(false);
    // a treated elf gets a star over the head instead
    const treated = stubCtx();
    drawWorkerSprite(treated, atlas, worker, { x: 100, y: 100 }, 1);
    expect(treated.calls.some((c) => c.op === "fillRect" && (c.style === PALETTE.gold || c.style === PALETTE.goldGlow))).toBe(true);
  });

  it("draws no rectangle stalls and no old tree with sprites, and does not throw without them", () => {
    const ctx = stubCtx();
    drawScene(ctx, sceneOf({}, 5), state({ sprites: atlas, background: image }));
    expect(ctx.calls.some((c) => c.op === "fillRect" && c.style === PALETTE.shutter)).toBe(false); // no drawn shutters
    expect(ctx.calls.some((c) => c.op === "fillRect" && c.style === PALETTE.greenDark)).toBe(false); // no drawn tree
    expect(() => drawScene(stubCtx(), sceneOf({}, 5), state())).not.toThrow();
  });
});

describe("stall owners", () => {
  it("stand still most of the time, then raise a hand, wave and lower it again", () => {
    expect(ownerSprite(0, 0)).toBe("owner_0");
    expect(ownerSprite(0, 4.5)).toBe("owner_0");
    expect([4.7, 5.2, 5.7].map((t) => ownerSprite(0, t))).toEqual(["owner_0_1", "owner_0_2", "owner_0_3"]);
    expect(ownerSprite(0, 6.1)).toBe("owner_0");
  });

  it("wave at different moments", () => {
    const waving = (slot: number) => [...Array(60).keys()].map((i) => ownerSprite(slot, i / 10)).findIndex((n) => n !== `owner_${slot}`);
    expect(waving(0)).not.toBe(waving(1));
  });

  it("is a pure function of the clock", () => {
    expect(ownerSprite(3, 12.34)).toBe(ownerSprite(3, 12.34));
  });
});

describe("the owners' glow", () => {
  it("is warm, faint and stays around the owner's feet", () => {
    const fills: { style: string; x: number; y: number; w: number; h: number }[] = [];
    let style = "";
    const ctx = {
      set fillStyle(v: string) { style = v; },
      fillRect: (x: number, y: number, w: number, h: number) => fills.push({ style, x, y, w, h }),
    } as unknown as CanvasRenderingContext2D;
    drawOwnerGlow(ctx, 100, 90, 3, 0);
    expect(fills.length).toBeGreaterThan(1);
    for (const f of fills) {
      expect(f.style).toMatch(/^rgba\(255, 205, 120, 0\.\d+\)$/);
      expect(Number(f.style.split(",").pop()!.replace(")", ""))).toBeLessThanOrEqual(0.2);
      expect(Math.abs(f.x + f.w / 2 - 100)).toBeLessThanOrEqual(1);
      expect(f.y).toBeGreaterThanOrEqual(90 - 29);
      expect(f.y + f.h).toBeLessThanOrEqual(90 + 3);
    }
  });
});

describe("the stars an elf can wear", () => {
  const draw = (which: "sirius" | "polaris", seconds: number) => {
    const ctx = stubCtx();
    drawStar(ctx, which, 50, 30, seconds);
    return ctx;
  };
  const rects = (ctx: ReturnType<typeof stubCtx>) => ctx.calls.filter((c) => c.op === "fillRect").map((c) => c.args as number[]);

  it("draws a point of light with four spikes and a glow, centred on the star, in the star's own colours", () => {
    for (const which of ["sirius", "polaris"] as const) {
      const ctx = draw(which, 1);
      const styles = new Set(ctx.calls.filter((c) => c.op === "fillRect").map((c) => c.style));
      expect(styles.has(STAR_LOOKS[which].core)).toBe(true);
      expect(styles.has(STAR_LOOKS[which].spike)).toBe(true);
      expect(styles.has(STAR_LOOKS[which].glow)).toBe(true);
      const spikes = ctx.calls.filter((c) => c.op === "fillRect" && c.style === STAR_LOOKS[which].spike).map((c) => c.args as number[]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(spikes.some(([x, y]) => x === 50 + dx! && y === 30 + dy!)).toBe(true);
      for (const [x, y] of rects(ctx)) expect(Math.hypot(x! - 50, y! - 30)).toBeLessThan(8); // nothing strays from the star
    }
  });

  it("makes Sirius blue-white and Polaris yellow-white, Sirius with the longer spikes and a companion", () => {
    const channel = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
    expect(channel(STAR_LOOKS.sirius.glow, 2)).toBeGreaterThan(channel(STAR_LOOKS.sirius.glow, 0)); // more blue than red
    expect(channel(STAR_LOOKS.polaris.glow, 0)).toBeGreaterThan(channel(STAR_LOOKS.polaris.glow, 2)); // more red than blue
    const reach = (ctx: ReturnType<typeof stubCtx>, spike: string) => Math.max(...ctx.calls.filter((c) => c.op === "fillRect" && c.style === spike).map((c) => (c.args as number[])[0]! - 50));
    expect(reach(draw("sirius", 1), STAR_LOOKS.sirius.spike)).toBeGreaterThan(reach(draw("polaris", 1), STAR_LOOKS.polaris.spike));
    expect(rects(draw("sirius", 1)).length).toBeGreaterThan(rects(draw("polaris", 1)).length - 1);
  });

  it("scintillates for Sirius (its brightness changes quickly) and pulses slowly for Polaris, and restores the transparency", () => {
    // the dimmest glow value seen over a moment: it moves a lot for Sirius and little for Polaris
    const swing = (which: "sirius" | "polaris") => {
      const levels = Array.from({ length: 40 }, (_, i) => Math.min(...draw(which, i * 0.05).alphaLog.filter((a) => a > 0 && a < 0.5)));
      return Math.max(...levels) - Math.min(...levels);
    };
    expect(swing("sirius")).toBeGreaterThan(swing("polaris"));
    const ctx = stubCtx();
    ctx.globalAlpha = 0.5;
    drawStar(ctx, "polaris", 10, 10, 3);
    expect(ctx.globalAlpha).toBe(0.5);
  });

  it("is drawn by drawWorn for the stars an elf wears, and draws nothing for a star this viewer does not know", () => {
    const ctx = stubCtx();
    drawWorn(ctx, { wears: ["sirius"] }, 50, 80, 16, 1, 1);
    expect(ctx.calls.some((c) => c.op === "fillRect" && c.style === STAR_LOOKS.sirius.core)).toBe(true);
    const none = stubCtx();
    drawWorn(none, { wears: ["a_star_of_a_newer_game"] }, 50, 80, 16, 1, 1);
    expect(none.calls.filter((c) => c.op === "fillRect")).toEqual([]);
  });
});

describe("the goods an elf wears, from the sheet", () => {
  const frame = { x: 0, y: 0, w: 30, h: 30, dw: 6, dh: 6 };
  const atlas = (names: string[]) => ({ image: {} as CanvasImageSource, frames: new Map(names.map((n) => [n, frame])) }) as unknown as Parameters<typeof drawWorn>[7];

  it("draws the hat, the scarf and the lantern as pictures when the atlas has them, and the stars always from code", () => {
    const ctx = stubCtx();
    drawWorn(ctx, { wears: ["green_hat", "red_scarf", "candle_lantern", "sirius"] }, 50, 80, 16, 1, 1, atlas(["worn_green_hat", "worn_red_scarf", "worn_candle_lantern"]));
    expect(ctx.calls.filter((c) => c.op === "drawImage")).toHaveLength(3);
    expect(ctx.calls.some((c) => c.op === "fillRect" && c.style === STAR_LOOKS.sirius.core)).toBe(true);
  });

  it("falls back to the rectangles for what the atlas does not have", () => {
    const ctx = stubCtx();
    drawWorn(ctx, { wears: ["green_hat"] }, 50, 80, 16, 1, 1, atlas([]));
    expect(ctx.calls.filter((c) => c.op === "drawImage")).toHaveLength(0);
    expect(ctx.calls.some((c) => c.op === "fillRect")).toBe(true);
  });

  it("mirrors a picture for an elf facing left", () => {
    const ctx = stubCtx();
    drawWorn(ctx, { wears: ["green_hat"] }, 50, 80, 16, 1, -1, atlas(["worn_green_hat"]));
    expect(ctx.calls.some((c) => c.op === "scale")).toBe(true);
  });
});

describe("the toy stall", () => {
  it("uses its own sprite for the Wood & Toys stall when it is open, mirrored on the right side, and the plain closed stall when it is not", () => {
    const names = ["stall_toys", "stall_toys_m", "stall_open_3_m", "stall_closed_3_m"];
    const frame = { x: 0, y: 0, w: 10, h: 10, dw: 10, dh: 10 };
    const atlas = { image: {} as CanvasImageSource, scale: 3, frames: new Map(names.map((n, i) => [n, { ...frame, x: i }])) } as unknown as Parameters<typeof drawStallSprite>[1];
    const used = (stall: SceneStall | undefined): string[] => {
      const ctx = stubCtx();
      drawStallSprite(ctx, atlas, TOYS_SLOT, { x: 238, y: 92, w: 44, h: 42 }, stall);
      return ctx.calls.filter((c) => c.op === "drawImage").map((c) => names[c.args[1] as number]!);
    };
    expect(used(stallOf(0.5))).toEqual(["stall_toys_m"]); // slot 3 is on the right: mirrored, facing the tree
    expect(used(undefined)).toEqual(["stall_closed_3_m"]);
  });
});

describe("the wooden horse and the book of stars", () => {
  it("are drawn from rectangles on an elf, on the side it faces, and nothing is drawn for them without being worn", () => {
    for (const id of ["wooden_horse", "book_of_stars"]) {
      const worn = stubCtx();
      drawWorn(worn, { wears: [id] }, 50, 80, 16, 1, 1);
      expect(worn.calls.filter((c) => c.op === "fillRect").length).toBeGreaterThan(3);
      const left = stubCtx();
      drawWorn(left, { wears: [id] }, 50, 80, 16, 1, -1);
      const xs = (c: ReturnType<typeof stubCtx>) => c.calls.filter((k) => k.op === "fillRect").map((k) => k.args[0] as number);
      expect(Math.min(...xs(left))).not.toBe(Math.min(...xs(worn))); // it moves to the other side when the elf turns
      const none = stubCtx();
      drawWorn(none, { wears: [] }, 50, 80, 16, 1, 1);
      expect(none.calls.filter((c) => c.op === "fillRect")).toEqual([]);
    }
  });
});
