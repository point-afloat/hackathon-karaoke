import { describe, expect, it } from "vitest";
import { loadPool } from "./pool";
import { drawPair, seededRandom, shuffled, type Held } from "./seed";

const pool = loadPool();
const none: Held = { briefIds: new Set(), constraints: new Set() };

describe("seededRandom and shuffled", () => {
  it("give the same numbers for the same text and other numbers for another", () => {
    const a = seededRandom("x");
    const b = seededRandom("x");
    const seq = (r: () => number) => Array.from({ length: 5 }, r);
    expect(seq(a)).toEqual(seq(b));
    expect(seq(seededRandom("y"))).not.toEqual(seq(seededRandom("x")));
    for (const v of seq(seededRandom("z"))) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThan(1);
  });
  it("shuffles to a permutation, the same one for the same seed, and leaves the input alone", () => {
    const list = [1, 2, 3, 4, 5, 6, 7, 8];
    const s = shuffled(list, seededRandom("s"));
    expect([...s].sort()).toEqual(list);
    expect(shuffled(list, seededRandom("s"))).toEqual(s);
    expect(list).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe("drawPair", () => {
  it("gives a fixed result for a fixed seed", () => {
    const a = drawPair(pool, none, "day-1", 11, 0);
    const b = drawPair(pool, none, "day-1", 11, 0);
    expect(a).toEqual(b);
    expect(pool.briefs).toContainEqual(a.brief);
    expect(pool.constraints).toContain(a.constraint);
    expect(drawPair(pool, none, "day-2", 11, 0)).not.toEqual(a);
  });

  it("gives eight players eight different briefs and eight different constraints", () => {
    const held = { briefIds: new Set<string>(), constraints: new Set<string>() };
    for (let user = 1; user <= 8; user++) {
      const { brief, constraint } = drawPair(pool, held, "day-1", user, 0);
      expect(held.briefIds.has(brief.id)).toBe(false);
      expect(held.constraints.has(constraint)).toBe(false);
      held.briefIds.add(brief.id);
      held.constraints.add(constraint);
    }
    expect(held.briefIds.size).toBe(8);
    expect(held.constraints.size).toBe(8);
  });

  it("uses the first entry of the shuffle when everything is held", () => {
    const all: Held = { briefIds: new Set(pool.briefs.map((b) => b.id)), constraints: new Set(pool.constraints) };
    const pair = drawPair(pool, all, "day-1", 5, 0);
    expect(pair).toEqual(drawPair(pool, none, "day-1", 5, 0)); // the first of the same shuffle
  });

  it("never gives back the pair a player gives up on a re-roll, and a new roll gives a new shuffle", () => {
    const first = drawPair(pool, none, "day-1", 7, 0);
    for (let roll = 1; roll <= 20; roll++) {
      const next = drawPair(pool, none, "day-1", 7, roll, { briefId: first.brief.id, constraint: first.constraint });
      expect(next.brief.id).not.toBe(first.brief.id);
      expect(next.constraint).not.toBe(first.constraint);
    }
  });

  it("copes with a pool of one entry", () => {
    const tiny = { briefs: [pool.briefs[0]!], constraints: ["only one"] };
    expect(drawPair(tiny, none, "s", 1, 0, { briefId: tiny.briefs[0]!.id, constraint: "only one" })).toEqual({ brief: tiny.briefs[0], constraint: "only one" });
  });
});
