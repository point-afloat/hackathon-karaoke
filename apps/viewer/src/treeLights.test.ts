import { describe, expect, it } from "vitest";
import { DEFAULT_TREE_SETTINGS, PREVIEW_STEPS, STAGES, bulbPoint, previewTree, shownStage, slotCount, slotOfBin, stageOf, treeBulbs, treeSettingsOf, treeSlots, wirePath, type TreeSettings, type ViewTree } from "./treeLights";

const S = DEFAULT_TREE_SETTINGS; // 09:00 to 14:00 in hours, 4 players
const bin = (h: number, m = 0) => (h * 60 + m) / 5;

describe("treeSettingsOf", () => {
  it("reads the settings the server sends with the clock", () => {
    expect(treeSettingsOf({ tree: { start: "08:30", end: "15:30", slotMinutes: 30, players: 6 } })).toEqual({ start: 510, end: 930, slotMinutes: 30, players: 6 });
  });
  it("gives the defaults for a clock without them, or with wrong ones", () => {
    expect(treeSettingsOf(undefined)).toEqual(DEFAULT_TREE_SETTINGS);
    expect(treeSettingsOf({})).toEqual(DEFAULT_TREE_SETTINGS);
    expect(treeSettingsOf({ tree: { start: "9am", end: "14:00", slotMinutes: 60, players: 4 } })).toEqual(DEFAULT_TREE_SETTINGS);
    expect(treeSettingsOf({ tree: { start: "14:00", end: "09:00", slotMinutes: 60, players: 4 } })).toEqual(DEFAULT_TREE_SETTINGS);
    expect(treeSettingsOf({ tree: { start: "09:00", end: "14:00", slotMinutes: 0, players: 99 } })).toEqual(DEFAULT_TREE_SETTINGS);
  });
});

describe("slots", () => {
  it("has one slot per hour, or per half hour, between start and end", () => {
    expect(slotCount(S)).toBe(5);
    expect(slotCount({ ...S, slotMinutes: 30 })).toBe(10);
    expect(slotCount({ ...S, end: 15 * 60 + 30 })).toBe(7);
  });

  it("puts a bin in the slot that holds its time, and early or late commits in the first and last", () => {
    expect(slotOfBin(bin(9), S)).toBe(0);
    expect(slotOfBin(bin(9, 55), S)).toBe(0);
    expect(slotOfBin(bin(10), S)).toBe(1);
    expect(slotOfBin(bin(7), S)).toBe(0);
    expect(slotOfBin(bin(14), S)).toBe(4);
    expect(slotOfBin(bin(23, 55), S)).toBe(4);
  });

  it("regroups the same commits when the slot length or the end time changes", () => {
    const bins = { [bin(9, 10)]: 1, [bin(9, 40)]: 2, [bin(13, 5)]: 4 };
    expect(treeSlots(bins, S)).toEqual([3, 0, 0, 0, 4]);
    expect(treeSlots(bins, { ...S, slotMinutes: 30 })).toEqual([1, 2, 0, 0, 0, 0, 0, 0, 4, 0]);
    expect(treeSlots(bins, { ...S, end: 18 * 60 }).reduce((a, b) => a + b, 0)).toBe(7); // nothing is lost
    expect(treeSlots(bins, { ...S, end: 18 * 60 })).toEqual([3, 0, 0, 0, 4, 0, 0, 0, 0]);
  });
});

describe("stages", () => {
  it("goes dim, lit, bright, big, sparkling at 0, 1, 3, 6 and 10 commits", () => {
    expect([0, 1, 2, 3, 5, 6, 9, 10, 99].map(stageOf)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(STAGES).toBe(5);
  });
});

describe("treeBulbs", () => {
  it("has a dim bulb in every slot of every wire when nothing was committed", () => {
    const none = treeBulbs(undefined, S);
    expect(none).toHaveLength(20);
    expect(none.every((b) => b.stage === 0)).toBe(true);
    expect(treeBulbs({ commits: {}, ornaments: [] }, { ...S, slotMinutes: 30 })).toHaveLength(40);
  });

  it("raises only the bulb of the player and slot that committed, players in the order they first committed", () => {
    const tree: ViewTree = { commits: { zed: { [bin(10, 5)]: 3 }, amy: { [bin(9, 5)]: 1 } }, ornaments: [] };
    const bulbs = treeBulbs(tree, S);
    expect(bulbs.filter((b) => b.stage > 0).map((b) => [b.player, b.slot, b.stage])).toEqual([[0, 1, 2], [1, 0, 1]]);
  });

  it("draws only the first `players` players", () => {
    const commits = Object.fromEntries(["a", "b", "c", "d", "e"].map((w) => [w, { [bin(9)]: 1 }]));
    const bulbs = treeBulbs({ commits, ornaments: [] }, S);
    expect(new Set(bulbs.map((b) => b.player))).toEqual(new Set([0, 1, 2, 3]));
    expect(bulbs.filter((b) => b.stage > 0)).toHaveLength(4);
  });
});

describe("places", () => {
  it("never moves a bulb when a commit arrives", () => {
    const [a] = treeBulbs(undefined, S);
    const [b] = treeBulbs({ commits: { w: { [bin(9)]: 12 } }, ornaments: [] }, S);
    expect(bulbPoint(a!, S, 160)).toEqual(bulbPoint(b!, S, 160));
  });

  it("puts each slot higher than the one before, and the players of a slot side by side in order", () => {
    const bulbs = treeBulbs(undefined, S);
    const rowTops = [0, 1, 2, 3, 4].map((slot) => bulbPoint(bulbs.find((b) => b.slot === slot && b.player === 0)!, S, 160).y);
    expect([...rowTops].sort((p, q) => q - p)).toEqual(rowTops);
    const row = bulbs.filter((b) => b.slot === 2).map((b) => bulbPoint(b, S, 160).x);
    expect([...row].sort((p, q) => p - q)).toEqual(row);
  });

  it("spaces the players of a row evenly", () => {
    const xs = treeBulbs(undefined, S).filter((b) => b.slot === 1).map((b) => bulbPoint(b, S, 160).x);
    const gaps = xs.slice(1).map((x, i) => x - xs[i]!);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1e-9);
  });

  it("keeps the bulbs on the wire, which is one plain line per slot with a slight bow and nothing joining the lines", () => {
    const lines = wirePath(S, 160);
    expect(lines).toHaveLength(slotCount(S));
    const all = lines.flat();
    for (const b of treeBulbs(undefined, S)) {
      const at = bulbPoint(b, S, 160);
      expect(all.some((p) => Math.abs(p.x - at.x) <= 1 && Math.abs(p.y - at.y) <= 1)).toBe(true);
    }
    for (const line of lines) {
      // from the left edge to the right edge, going one pixel across at a time
      expect(line.slice(1).every((p, i) => p.x - line[i]!.x === 1)).toBe(true);
      const ends = Math.max(line[0]!.y, line.at(-1)!.y);
      const middle = line[Math.floor(line.length / 2)]!.y;
      expect(line[0]!.y).toBeCloseTo(line.at(-1)!.y, 5); // level at both ends
      expect(middle - ends).toBeGreaterThan(0.5); // bowed down in the middle
      expect(middle - ends).toBeLessThanOrEqual(3);
    }
    expect(Math.max(...all.map((p) => p.y))).toBeGreaterThan(Math.min(...all.map((p) => p.y)) + 30);
  });
});

describe("twinkle", () => {
  const bulb = (stage: number) => ({ player: 0, slot: 0, stage, commits: 0 });
  it("only the sparkling bulb twinkles, and only by the clock", () => {
    expect([0, 1, 2, 3].every((st) => [0, 1, 2, 3, 4, 5].every((t) => shownStage(bulb(st), t) === st))).toBe(true);
    const shown = new Set([0, 0.2, 0.4, 0.6, 0.8, 1, 1.2, 1.4, 1.6].map((t) => shownStage(bulb(4), t)));
    expect(shown).toEqual(new Set([3, 4]));
    expect(shownStage(bulb(4), 2.5)).toBe(shownStage(bulb(4), 2.5));
  });
});

describe("previewTree", () => {
  const settings = (s: Partial<TreeSettings> = {}): TreeSettings => ({ ...S, ...s });
  it("shows every stage in turn", () => {
    PREVIEW_STEPS.slice(0, 5).forEach((_, step) => {
      expect(new Set(treeBulbs(previewTree(step, S), S).map((b) => b.stage))).toEqual(new Set([step]));
    });
  });

  it("has a busy day with several stages and, in the last step, 24 ornaments", () => {
    expect(new Set(treeBulbs(previewTree(5, settings({ slotMinutes: 30 })), settings({ slotMinutes: 30 })).map((b) => b.stage)).size).toBeGreaterThan(2);
    expect(previewTree(5, S).ornaments).toHaveLength(0);
    expect(previewTree(6, S).ornaments).toHaveLength(24);
  });
});
