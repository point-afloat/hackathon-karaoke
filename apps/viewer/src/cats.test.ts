import { describe, expect, it } from "vitest";
import { CAT_SULK_SECONDS, CAT_TOLERANCE_SECONDS, Cats } from "./cats";
import { CAT_NAMES, CAT_ROUTES, CAT_SPEED, catPosition, isBlocked, isCatName, isOnGround, nextWalkStart, besideCat } from "./layout";

const DAY = 24 * 3600;

describe("catPosition", () => {
  it("moves over time and stops for a while at each stop", () => {
    for (const cat of CAT_NAMES) {
      const moved = new Set<string>();
      for (let t = 0; t < 1200; t += 60) {
        const p = catPosition(cat, t);
        moved.add(`${Math.round(p.x)},${Math.round(p.y)}`);
      }
      expect(moved.size).toBeGreaterThan(4);
      // it sits: two moments a few seconds apart at a stop are the same place
      let sat = 0;
      for (let t = 0; t < 600; t += 1) if (catPosition(cat, t).sitting) sat++;
      expect(sat).toBeGreaterThan(150);
    }
  });

  it("is on the open ground and never in a stall, the tent or the tree, over a day", () => {
    for (const cat of CAT_NAMES) {
      for (let t = 0; t < DAY; t += 7) {
        const p = catPosition(cat, t);
        expect(isBlocked(p.x, p.y)).toBe(false);
        expect(isOnGround(p.x, p.y)).toBe(true);
      }
    }
  });

  it("keeps its waypoints and the straight legs between them clear of the avoided rectangles", () => {
    for (const cat of CAT_NAMES) {
      const route = CAT_ROUTES[cat];
      route.forEach((a, i) => {
        const b = route[(i + 1) % route.length]!;
        for (let f = 0; f <= 1; f += 0.02) expect(isBlocked(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f)).toBe(false);
      });
    }
  });

  it("walks at a stroll, no faster than the cat speed", () => {
    for (const cat of CAT_NAMES) {
      for (let t = 0; t < 3000; t += 1) {
        const a = catPosition(cat, t);
        const b = catPosition(cat, t + 1);
        expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThanOrEqual(CAT_SPEED + 0.5);
      }
    }
  });

  it("depends only on the time", () => {
    expect(catPosition("white", 123.4)).toEqual(catPosition("white", 123.4));
    expect(catPosition("white", 100)).not.toEqual(catPosition("black", 100));
  });

  it("knows its two cats", () => {
    expect(isCatName("white") && isCatName("black")).toBe(true);
    expect(isCatName("tabby")).toBe(false);
  });
});

describe("Cats", () => {
  const sitting = (cat: "white" | "black") => {
    let t = 100;
    while (!catPosition(cat, t).sitting || nextWalkStart(cat, t) - t < CAT_TOLERANCE_SECONDS[cat] + 5) t += 1;
    return t;
  };
  const besideWhite = (t: number) => besideCat(catPosition("white", t));

  it("follows the clock when nobody is near", () => {
    const cats = new Cats();
    const p = catPosition("white", 500);
    expect(cats.update(500).get("white")).toMatchObject({ place: { x: p.x, y: p.y }, sitting: p.sitting, petted: false, facing: p.facing, stop: p.stop });
    expect(cats.update(500, [{ x: 5, y: 5 }]).get("white")!.petted).toBe(false);
  });

  it("is petted, and sits still, while an elf stands beside it", () => {
    const cats = new Cats();
    const t0 = sitting("white");
    const first = cats.update(t0, [besideWhite(t0)]).get("white")!;
    expect(first.petted).toBe(true);
    for (const dt of [1, 5, 10, 15]) {
      const c = cats.update(t0 + dt, [besideCat(first.place)]).get("white")!;
      expect(c).toMatchObject({ petted: true, place: first.place });
    }
  });

  it("has a tolerance: after it, the cat gets up and walks off at once", () => {
    const cats = new Cats();
    const t0 = sitting("white");
    const stood = cats.update(t0, [besideWhite(t0)]).get("white")!.place;
    const elf = besideCat(stood);
    expect(cats.update(t0 + CAT_TOLERANCE_SECONDS.white - 1, [elf]).get("white")!.petted).toBe(true);
    const up = cats.update(t0 + CAT_TOLERANCE_SECONDS.white, [elf]).get("white")!;
    expect(up.petted).toBe(false);
    expect(up.sitting).toBe(false);
    const later = cats.update(t0 + CAT_TOLERANCE_SECONDS.white + 3, [elf]).get("white")!;
    expect(Math.hypot(later.place.x - stood.x, later.place.y - stood.y)).toBeGreaterThan(5);
  });

  it("the touchy cat has less tolerance than the other", () => {
    expect(CAT_TOLERANCE_SECONDS.black).toBeLessThan(CAT_TOLERANCE_SECONDS.white);
  });

  it("will not be petted again straight away, then lets itself be petted once more", () => {
    const cats = new Cats();
    const t0 = sitting("white");
    const stood = cats.update(t0, [besideWhite(t0)]).get("white")!.place;
    const end = t0 + CAT_TOLERANCE_SECONDS.white;
    cats.update(end, [besideCat(stood)]);
    // the elf catches up with the walking cat during the sulk, and is not let touch it
    for (let dt = 1; dt < CAT_SULK_SECONDS; dt += 1) {
      const cat = cats.update(end + dt, []).get("white")!;
      expect(cats.update(end + dt, [besideCat(cat.place)]).get("white")!.petted).toBe(false);
    }
    // after the sulk, at a moment when it sits again, an elf beside it pets it
    let t = end + CAT_SULK_SECONDS + 1;
    while (!catPosition("white", t - ((cats as unknown as { lag: Map<string, number> }).lag.get("white") ?? 0)).sitting) t += 1;
    const cat = cats.update(t, []).get("white")!;
    expect(cats.update(t, [besideCat(cat.place)]).get("white")!.petted).toBe(true);
  });

  it("pets the black cat on its own, apart from the white one", () => {
    const cats = new Cats();
    const t0 = sitting("black");
    const black = cats.update(t0).get("black")!;
    const now = cats.update(t0, [besideCat(black.place)]);
    expect(now.get("black")!.petted).toBe(true);
    expect(now.get("white")!.petted).toBe(false);
  });
});

describe("nextWalkStart", () => {
  it("is the end of the sit for a sitting cat and now for a walking one", () => {
    for (const cat of CAT_NAMES) {
      for (let t = 0.37; t < 1500; t += 3) {
        const start = nextWalkStart(cat, t);
        expect(start).toBeGreaterThanOrEqual(t);
        if (catPosition(cat, t).sitting) expect(catPosition(cat, start).sitting).toBe(false);
        else expect(start).toBe(t);
      }
    }
  });
});
