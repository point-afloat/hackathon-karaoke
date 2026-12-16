import { describe, expect, it } from "vitest";
import {
  Crowd,
  OWNERS,
  OWNER_SPACE,
  Facings,
  GATE_ENTRY,
  VISITOR_SPEED,
  isSolid,
  type Point,
  TENT,
  TREE,
  TREE_BASE_Y,
  HEIGHT,
  IDLE_SPOTS,
  MAX_VISITOR_FIGURES,
  STALL_SLOTS,
  WIDTH,
  catPose,
  catPosition,
  catSprite,
  Walkers,
  stepToward,
  visitorPosition,
} from "./layout";

const inside = (x: number, y: number) => x >= 0 && x <= WIDTH && y >= 0 && y <= HEIGHT;

describe("layout", () => {
  it("has six stall slots, all with their rectangle and work point inside the canvas", () => {
    expect(STALL_SLOTS).toHaveLength(6);
    for (const s of STALL_SLOTS) {
      expect(inside(s.rect.x, s.rect.y)).toBe(true);
      expect(inside(s.rect.x + s.rect.w, s.rect.y + s.rect.h)).toBe(true);
      expect(inside(s.work.x, s.work.y)).toBe(true);
    }
  });

  it("puts every stall, the tent and the tree on the open ground of the background", () => {
    const ground = { x: 30, y: 36, w: 262, h: 102 }; // x 30 to 292, y 36 to 138
    const within = (r: { x: number; y: number; w: number; h: number }) =>
      r.x >= ground.x && r.y >= ground.y && r.x + r.w <= ground.x + ground.w && r.y + r.h <= ground.y + ground.h;
    for (const s of STALL_SLOTS) expect(within(s.rect)).toBe(true);
    expect(within(TENT)).toBe(true);
    expect(TREE_BASE_Y).toBeGreaterThan(ground.y);
    expect(TREE_BASE_Y).toBeLessThanOrEqual(ground.y + ground.h);
  });

  it("overlaps stalls only in depth, never sideways, and keeps them off the tent", () => {
    const overlap = (a: any, b: any) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const rects = STALL_SLOTS.map((s) => s.rect);
    rects.forEach((a, i) =>
      rects.slice(i + 1).forEach((b) => {
        if (overlap(a, b)) {
          expect(a.x).toBe(b.x); // stacked in one column
          expect(Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)).toBeLessThanOrEqual(10); // by a few pixels
        }
      }),
    );
    for (const r of rects) expect(overlap(r, TENT)).toBe(false);
  });

  it("puts each work point inside the canvas, outside the tent and outside its own stall", () => {
    for (const s of STALL_SLOTS) {
      const inRect = (r: { x: number; y: number; w: number; h: number }) =>
        s.work.x > r.x && s.work.x < r.x + r.w && s.work.y > r.y && s.work.y < r.y + r.h;
      expect(inRect(TENT), `work point ${s.work.x},${s.work.y} is in the tent`).toBe(false);
      expect(inRect(s.rect), `work point ${s.work.x},${s.work.y} is in its own stall`).toBe(false);
    }
  });

  it("keeps the idle spots and the gate entry inside the canvas", () => {
    for (const p of [...IDLE_SPOTS, GATE_ENTRY]) expect(inside(p.x, p.y)).toBe(true);
  });
});

describe("visitorPosition", () => {
  it("keeps all 60 figures out of every stall slot and the tent over a full period", () => {
    for (let i = 0; i < MAX_VISITOR_FIGURES; i++) {
      for (let t = 0; t < 400; t += 2) {
        const p = visitorPosition(i, t);
        expect(inside(p.x, p.y)).toBe(true);
        // on the open ground, not up on the wall or among the trees
        expect(p.y, `figure ${i} at t=${t} is above the ground`).toBeGreaterThanOrEqual(55);
        for (const rect of [...STALL_SLOTS.map((s) => s.rect), TENT, { x: TREE.x - 22, y: TREE_BASE_Y - 8, w: 44, h: 14 }]) {
          const hit = p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h;
          expect(hit, `figure ${i} at t=${t} is in a stall`).toBe(false);
        }
      }
    }
  });

  it("spreads the figures over the whole market, not around the tree", () => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < MAX_VISITOR_FIGURES; i++) {
      for (let t = 0; t < 600; t += 10) {
        const p = visitorPosition(i, t);
        xs.push(p.x);
        ys.push(p.y);
      }
    }
    const share = (values: number[], from: number, to: number) => values.filter((v) => v >= from && v < to).length / values.length;
    // each third of the plaza's width gets a fair share of the crowd
    expect(share(xs, 0, 110)).toBeGreaterThan(0.15);
    expect(share(xs, 110, 215)).toBeGreaterThan(0.15);
    expect(share(xs, 215, 320)).toBeGreaterThan(0.15);
    // and the crowd reaches both the top and the bottom of the open ground
    expect(Math.min(...ys)).toBeLessThan(70);
    expect(Math.max(...ys)).toBeGreaterThan(125);
    expect(Math.min(...xs)).toBeLessThan(60);
    expect(Math.max(...xs)).toBeGreaterThan(270);
  });

  it("moves over time and is the same for the same input", () => {
    expect(visitorPosition(3, 10)).toEqual(visitorPosition(3, 10));
    expect(visitorPosition(3, 10)).not.toEqual(visitorPosition(3, 20));
  });

  it("gives different figures different places", () => {
    expect(visitorPosition(1, 5)).not.toEqual(visitorPosition(2, 5));
  });
});

describe("stepToward", () => {
  it("moves by speed times dt toward the target", () => {
    const p = stepToward({ x: 0, y: 0 }, { x: 100, y: 0 }, 30, 0.5);
    expect(p).toEqual({ x: 15, y: 0 });
  });

  it("never goes past the target", () => {
    expect(stepToward({ x: 0, y: 0 }, { x: 3, y: 4 }, 30, 1)).toEqual({ x: 3, y: 4 });
  });

  it("stays when already there", () => {
    expect(stepToward({ x: 5, y: 5 }, { x: 5, y: 5 }, 30, 1)).toEqual({ x: 5, y: 5 });
  });
});

describe("Walkers", () => {
  it("starts a newcomer at the gate and walks toward the target", () => {
    const walkers = new Walkers(10);
    const target = { x: GATE_ENTRY.x, y: GATE_ENTRY.y - 27 };
    const first = walkers.update(new Map([["a", target]]), 1);
    expect(first.get("a")).toEqual({ x: GATE_ENTRY.x, y: GATE_ENTRY.y - 10 });
    const second = walkers.update(new Map([["a", target]]), 1);
    expect(second.get("a")!.y).toBeCloseTo(GATE_ENTRY.y - 20);
  });

  it("changes direction when the target changes, without jumping", () => {
    const walkers = new Walkers(10);
    walkers.update(new Map([["a", { x: 200, y: 120 }]]), 1);
    const before = walkers.update(new Map([["a", { x: 200, y: 120 }]]), 0).get("a")!;
    const after = walkers.update(new Map([["a", { x: 150, y: 120 }]]), 1).get("a")!;
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeCloseTo(10);
  });

  it("forgets a worker that left", () => {
    const walkers = new Walkers(10);
    walkers.update(new Map([["a", { x: 160, y: 120 }], ["b", { x: 160, y: 120 }]]), 1);
    const places = walkers.update(new Map([["b", { x: 160, y: 120 }]]), 1);
    expect([...places.keys()]).toEqual(["b"]);
  });

  // walks `walker` to each place in turn; every step is checked to be on free ground
  const walkVia = (places: Point[], speed = 18) => {
    const walkers = new Walkers(speed);
    const seen: Point[] = [];
    for (const place of places) {
      let at = seen.at(-1) ?? GATE_ENTRY;
      for (let t = 0; t < 4000 && Math.hypot(at.x - place.x, at.y - place.y) > 0.01; t++) {
        const next = walkers.update(new Map([["a", place]]), 0.1).get("a")!;
        expect(Math.hypot(next.x - at.x, next.y - at.y)).toBeLessThanOrEqual(speed * 0.1 + 1e-6);
        seen.push(next);
        at = next;
      }
      expect(at).toEqual(place);
    }
    return seen;
  };

  it("walks to every stall's work point without ever standing in a stall, the tent or the tree", () => {
    const seen = walkVia(STALL_SLOTS.map((s) => s.work));
    expect(seen.length).toBeGreaterThan(100);
    for (const p of seen) expect(isSolid(p.x, p.y), `walked through ${p.x},${p.y}`).toBe(false);
  });

  it("keeps a little room around each stall owner, and leaves every work point and the ground just beyond it free", () => {
    for (const o of OWNERS) {
      expect(isSolid(o.x, o.y)).toBe(true);
      expect(isSolid(o.x, o.y - OWNER_SPACE.above + 1)).toBe(true);
      expect(isSolid(o.x + OWNER_SPACE.halfWidth - 1, o.y)).toBe(true);
      const towardsMiddle = o.x < WIDTH / 2 ? 1 : -1; // the other side is the stall itself
      if (o.y < TENT.y) expect(isSolid(o.x + towardsMiddle * (OWNER_SPACE.halfWidth + 3), o.y), `${o.x},${o.y}`).toBe(false); // (the tent stands beside the lower left one)
    }
    for (const s of STALL_SLOTS) expect(isSolid(s.work.x, s.work.y)).toBe(false);
  });

  it("goes round a stall to reach the other side of it", () => {
    // from the work point under the left top stall to the one on the far side of the plaza
    const seen = walkVia([STALL_SLOTS[0]!.work, STALL_SLOTS[2]!.work, STALL_SLOTS[4]!.work, STALL_SLOTS[1]!.work]);
    for (const p of seen) expect(isSolid(p.x, p.y)).toBe(false);
  });

  it("leaves by the gate: a worker below the plaza only crosses the wall at the opening", () => {
    const seen = walkVia([{ x: 160, y: 120 }, GATE_ENTRY]);
    for (const p of seen.filter((q) => q.y > 140)) expect(p.x).toBeGreaterThanOrEqual(144);
    for (const p of seen.filter((q) => q.y > 140)) expect(p.x).toBeLessThanOrEqual(176);
  });

  it("never aims for a spot inside a stall", () => {
    const walkers = new Walkers(18);
    const inside = { x: STALL_SLOTS[0]!.rect.x + 20, y: STALL_SLOTS[0]!.rect.y + 20 };
    let at = GATE_ENTRY;
    for (let t = 0; t < 2000; t++) at = walkers.update(new Map([["a", inside]]), 0.1).get("a")!;
    expect(isSolid(at.x, at.y)).toBe(false);
  });

  it("keeps every idle spot free", () => {
    expect(IDLE_SPOTS).toHaveLength(24);
    for (const p of IDLE_SPOTS) expect(isSolid(p.x, p.y), `${p.x},${p.y}`).toBe(false);
  });
});

describe("Facings", () => {
  const at = (x: number) => new Map([["a", { x, y: 100 }]]);

  it("starts facing right, turns left after walking left, and back again", () => {
    const f = new Facings();
    expect(f.update(at(100)).get("a")).toBe(1);
    expect(f.update(at(101)).get("a")).toBe(1);
    expect(f.update(at(99)).get("a")).toBe(-1);
    expect(f.update(at(98)).get("a")).toBe(-1);
    expect(f.update(at(98.3)).get("a")).toBe(-1); // under half a pixel back: no turn yet
    expect(f.update(at(104)).get("a")).toBe(1);
  });

  it("keeps the facing of a figure that stands still or only moves up and down", () => {
    const f = new Facings();
    f.update(at(100));
    f.update(at(90));
    expect(f.update(at(90)).get("a")).toBe(-1);
    expect(f.update(new Map([["a", { x: 90, y: 50 }]])).get("a")).toBe(-1);
  });

  it("forgets a figure that left", () => {
    const f = new Facings();
    f.update(new Map([["a", { x: 0, y: 0 }], ["b", { x: 0, y: 0 }]]));
    expect([...f.update(new Map([["b", { x: 0, y: 0 }]])).keys()]).toEqual(["b"]);
  });
});

describe("Crowd", () => {
  it("keeps every visitor out of the stalls, the tent and the tree, and moves them smoothly", () => {
    const crowd = new Crowd();
    let before = crowd.update(60, 0, 0.1);
    for (let step = 1; step <= 2500; step++) {
      const now = crowd.update(60, step * 0.1, 0.1);
      now.forEach((p, i) => {
        expect(isSolid(p.x, p.y), `visitor ${i} at ${p.x},${p.y}`).toBe(false);
        expect(Math.hypot(p.x - before[i]!.x, p.y - before[i]!.y)).toBeLessThanOrEqual(VISITOR_SPEED * 0.1 + 1e-6);
      });
      before = now;
    }
  }, 30_000);

  it("starts each visitor where its loop is, and gives one place per figure", () => {
    const places = new Crowd().update(5, 123, 0.1);
    expect(places).toHaveLength(5);
    places.forEach((p, i) => expect(p).toEqual(visitorPosition(i, 123)));
  });
});

describe("cat poses", () => {
  it("name an existing sprite for every cat and pose", async () => {
    const { frames } = JSON.parse((await import("node:fs")).readFileSync(new URL("../assets/scene/sprites.json", import.meta.url), "utf8")) as { frames: Record<string, unknown> };
    for (const cat of ["white", "black"] as const) for (const pose of ["walk", "sit", "lie"] as const) expect(frames[catSprite(cat, pose)]).toBeDefined();
  });

  it("walk when walking, lie when petted, and sit up and lie by turns at rests", () => {
    expect(catPose({ sitting: false, petted: false, stop: 0 })).toBe("walk");
    expect(catPose({ sitting: true, petted: true, stop: 0 })).toBe("lie");
    expect(catPose({ sitting: true, petted: false, stop: 0 })).toBe("sit");
    expect(catPose({ sitting: true, petted: false, stop: 1 })).toBe("lie");
  });

  it("gives every cat all three poses over a long time, and faces both ways", () => {
    for (const cat of ["white", "black"] as const) {
      const poses = new Set<string>();
      const faces = new Set<number>();
      for (let t = 0; t < 3000; t += 2) {
        const c = catPosition(cat, t);
        poses.add(catPose({ ...c, petted: false }));
        faces.add(c.facing);
      }
      expect([...poses].sort()).toEqual(["lie", "sit", "walk"]);
      expect([...faces].sort()).toEqual([-1, 1]);
    }
  });
});

describe("walkers keep clear of given zones", () => {
  it("do not stand in a zone and do not walk through it", () => {
    const zone = { x: 140, y: 100, w: 30, h: 20 };
    const w = new Walkers(40, (t) => ({ ...t }));
    w.setZones([zone]);
    const targets = new Map([["a", { x: 150, y: 110 }]]);
    let p = { x: 0, y: 0 };
    for (let i = 0; i < 200; i++) p = w.update(targets, 0.1).get("a")!;
    expect(p.x >= zone.x && p.x <= zone.x + zone.w && p.y >= zone.y && p.y <= zone.y + zone.h).toBe(false);
  });
});
