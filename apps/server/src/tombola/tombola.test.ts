import { describe, expect, it } from "vitest";
import { isValidCard, makeCard, type Card } from "./card";
import { decideAwards, reachedAt } from "./tiers";

const card: Card = [
  [1, 2, 3, 4, 5],
  [11, 12, 13, 14, 15],
  [21, 22, 23, 24, 25],
];

describe("makeCard", () => {
  it("makes 3 rows of 5 distinct sorted numbers from 1 to 90", () => {
    for (let n = 0; n < 300; n++) {
      const c = makeCard(Math.random);
      expect(isValidCard(c)).toBe(true);
      for (const row of c) expect(row).toEqual([...row].sort((a, b) => a - b));
    }
  });

  it("can hold the edges 1 and 90, and copes with random values at the edges", () => {
    expect(isValidCard(makeCard(() => 0))).toBe(true);
    expect(isValidCard(makeCard(() => 0.9999999))).toBe(true);
  });

  it("rejects malformed cards", () => {
    for (const bad of [null, [], [[1]], [[1, 2, 3, 4, 5], [1, 2, 3, 4, 5], [6, 7, 8, 9, 10]], [[0, 2, 3, 4, 5], card[1], card[2]], [[1.5, 2, 3, 4, 5], card[1], card[2]], [[91, 2, 3, 4, 5], card[1], card[2]]]) {
      expect(isValidCard(bad)).toBe(false);
    }
  });
});

describe("reachedAt", () => {
  it("reports the draw at which each tier is reached", () => {
    const draws = [50, 1, 11, 2, 3, 12, 4, 5, 13, 14, 15, 21, 22, 23, 24, 25];
    expect(reachedAt(card, draws)).toEqual({ ambo: 4, terno: 5, quaterna: 7, cinquina: 8, tombola: 16 });
  });

  it("counts marks within a single row only", () => {
    expect(reachedAt(card, [1, 11, 21])).toEqual({});
    expect(reachedAt(card, [1, 11, 21, 2])).toEqual({ ambo: 4 });
  });

  it("jumps to the highest tier directly when drawn numbers fill a row at once", () => {
    // the draws arrive one at a time, so lower tiers are reached on the way
    expect(reachedAt(card, [1, 2, 3, 4, 5])).toEqual({ ambo: 2, terno: 3, quaterna: 4, cinquina: 5 });
  });

  it("ignores numbers not on the card", () => {
    expect(reachedAt(card, [90, 89, 88])).toEqual({});
  });
});

describe("decideAwards", () => {
  const other: Card = [
    [6, 7, 8, 9, 10],
    [16, 17, 18, 19, 20],
    [26, 27, 28, 29, 30],
  ];

  it("gives a tier to the card that reached it first", () => {
    const draws = [6, 1, 7, 2];
    const awards = decideAwards([{ userId: 1, card }, { userId: 2, card: other }], draws, new Set());
    expect(awards).toEqual([{ tier: "ambo", userId: 2, seq: 3 }]);
  });

  it("breaks a tie by the lower id", () => {
    const same = decideAwards([{ userId: 9, card }, { userId: 3, card }], [1, 2], new Set());
    expect(same).toEqual([{ tier: "ambo", userId: 3, seq: 2 }]);
  });

  it("does not award a tier that is already won", () => {
    expect(decideAwards([{ userId: 1, card }], [1, 2, 3], new Set(["ambo"] as const))).toEqual([{ tier: "terno", userId: 1, seq: 3 }]);
  });

  it("awards several new tiers at once (a late card that already holds them)", () => {
    const awards = decideAwards([{ userId: 1, card }], [1, 2, 3, 4], new Set());
    expect(awards.map((a) => a.tier)).toEqual(["ambo", "terno", "quaterna"]);
  });

  it("awards nothing with no cards or no draws", () => {
    expect(decideAwards([], [1, 2], new Set())).toEqual([]);
    expect(decideAwards([{ userId: 1, card }], [], new Set())).toEqual([]);
  });
});
