import { describe, expect, it } from "vitest";
import { MUSICIAN_EXTRA_SECONDS, MUSICIAN_FRAMES, MUSICIAN_LEAVE_SECONDS, MUSICIAN_SPOTS, Musicians, musicianFrame } from "./musician.js";
import { STALL_SLOTS, isOnGround, isSolid } from "./layout.js";
import { musicianUntil } from "./view.js";

describe("where he stands", () => {
  it("has a spot for every stall, on open ground and clear of the stalls, the tent and the tree", () => {
    expect(MUSICIAN_SPOTS).toHaveLength(STALL_SLOTS.length);
    for (const [slot, p] of MUSICIAN_SPOTS.entries()) {
      expect(isSolid(p.x, p.y), `spot ${slot}`).toBe(false);
      expect(isOnGround(p.x, p.y), `spot ${slot}`).toBe(true);
    }
  });
});

describe("the strumming", () => {
  it("goes through the five frames and back, and is a pure function of the clock", () => {
    const frames = Array.from({ length: 16 }, (_, i) => musicianFrame(0, i / 5));
    expect(new Set(frames)).toEqual(new Set([0, 1, 2, 3, 4]));
    expect(Math.max(...frames)).toBe(MUSICIAN_FRAMES - 1);
    expect(frames.slice(0, 8)).toEqual([0, 1, 2, 3, 4, 3, 2, 1]);
    expect(musicianFrame(2, 3.3)).toBe(musicianFrame(2, 3.3));
  });
});

describe("which stalls have a musician", () => {
  it("reads the reason of an active boost, the latest end of them, and nothing for other boosts or ended ones", () => {
    const mods = [
      { factor: 2, expiresAtTick: 30, reason: "street_musician" },
      { factor: 2, expiresAtTick: 40, reason: "street_musician" },
      { factor: 2, expiresAtTick: 90, reason: "cat_in_window" },
      { factor: 2, expiresAtTick: 5, reason: "street_musician" },
      { factor: 1.5, expiresAtTick: 80 },
    ];
    expect(musicianUntil(mods, 10)).toEqual({ musicianUntil: 40 });
    expect(musicianUntil(mods, 40)).toEqual({});
    expect(musicianUntil([{ factor: 2, expiresAtTick: 50 }], 10)).toEqual({});
  });
});

describe("his visit", () => {
  const run = (until: number, seconds: number) => {
    const m = new Musicians();
    m.sync([{ slot: 0, musicianUntil: until }], 100, 1, 0);
    let figures: ReturnType<Musicians["update"]> = [];
    for (let t = 0; t <= seconds; t += 0.25) {
      m.sync([{ slot: 0, musicianUntil: until }], 100 + Math.floor(t), 1, t);
      figures = m.update(t, 0.25);
    }
    return { m, figures };
  };
  it("walks in from the gate, then plays at his spot with a frame of the strumming", () => {
    expect(run(130, 1).figures[0]!.playing).toBe(false);
    expect(run(130, 7).figures[0]!.back).toBe(true); // walking up the plaza, away from us
    const playing = run(130, 20).figures[0]!;
    expect(playing.playing).toBe(true);
    expect(playing.place).toEqual(MUSICIAN_SPOTS[0]);
    expect(playing.facing).toBe(1);
    expect(playing.back).toBe(false);
  });
  it("sets off shortly before the boost ends and is gone through the gate afterwards", () => {
    const leaving = run(130, 30 + MUSICIAN_EXTRA_SECONDS - MUSICIAN_LEAVE_SECONDS + 2).figures[0]!;
    expect(leaving.playing).toBe(false);
    expect(leaving.back).toBe(false); // walking down to the gate, facing us
    const end = run(130, 90);
    expect(end.figures).toEqual([]);
    expect(end.m.running).toBe(false);
  });
  it("shows nothing for a stall with no boost, or one that has ended", () => {
    const m = new Musicians();
    m.sync([{ slot: 0 }, { slot: 1, musicianUntil: 90 }], 100, 1, 0);
    expect(m.update(0, 0.25)).toEqual([]);
  });
  it("lets two stalls have a musician each at once", () => {
    const m = new Musicians();
    m.sync([{ slot: 0, musicianUntil: 150 }, { slot: 3, musicianUntil: 150 }], 100, 1, 0);
    let figures: ReturnType<Musicians["update"]> = [];
    for (let t = 0; t <= 25; t += 0.25) figures = m.update(t, 0.25);
    expect(figures.map((f) => f.slot).sort()).toEqual([0, 3]);
    expect(figures.find((f) => f.slot === 3)!.facing).toBe(-1);
  });
});

describe("keeping clear of him", () => {
  it("gives a zone round the spot of each musician who is here, and none once he sets off", () => {
    const m = new Musicians();
    m.sync([{ slot: 0, musicianUntil: 130 }, { slot: 2, musicianUntil: 130 }], 100, 1, 0);
    const zones = m.zones(0);
    expect(zones).toHaveLength(2);
    const spot = MUSICIAN_SPOTS[0]!;
    expect(zones[0]!.x).toBeLessThan(spot.x);
    expect(zones[0]!.x + zones[0]!.w).toBeGreaterThan(spot.x);
    expect(zones[0]!.y).toBeLessThan(spot.y);
    expect(zones[0]!.y + zones[0]!.h).toBeGreaterThan(spot.y);
    expect(m.zones(30 + MUSICIAN_EXTRA_SECONDS - MUSICIAN_LEAVE_SECONDS)).toEqual([]);
    expect(new Musicians().zones(0)).toEqual([]);
  });
});
