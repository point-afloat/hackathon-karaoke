import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createRng } from "../../rng";
import { STALL_BOOST_REASONS, TREAT_REASONS, WEATHER_KINDS } from "../../types/SimEvent";
import {
  BOOST_DURATION,
  BOOST_FACTOR,
  CHOIR_BOOST_FACTOR,
  CHOIR_BOOSTS,
  CHOIR_DELTA,
  CHOIR_DURATION,
  TREAT_DURATION,
  WEATHER_DELTA,
  makeChoirEvents,
  makeStallBoost,
  makeWeather,
  makeWorkerTreat,
} from "./cozy";

const ID: UUID = "aaaa0000-0000-4000-8000-00000000000a";

describe("the builders of cozy events", () => {
  it("keep every boost kind: a factor above 1, a known reason, a whole duration in range", () => {
    const rng = createRng(1);
    for (let i = 0; i < 1000; i++) {
      const e = makeStallBoost(rng, ID);
      expect(e.factor).toBeGreaterThan(1);
      expect(e.factor).toBeGreaterThanOrEqual(BOOST_FACTOR.min);
      expect(e.factor).toBeLessThanOrEqual(BOOST_FACTOR.max);
      expect(STALL_BOOST_REASONS).toContain(e.reason);
      expect(Number.isInteger(e.durationTicks)).toBe(true);
      expect(e.durationTicks).toBeGreaterThanOrEqual(BOOST_DURATION.min);
      expect(e.durationTicks).toBeLessThanOrEqual(BOOST_DURATION.max);
      expect(e.stallId).toBe(ID);
    }
  });

  it("keep weather positive, in range, with a known kind", () => {
    const rng = createRng(2);
    for (let i = 0; i < 1000; i++) {
      const e = makeWeather(rng);
      expect(e.delta).toBeGreaterThan(0);
      expect(e.delta).toBeGreaterThanOrEqual(WEATHER_DELTA.min);
      expect(e.delta).toBeLessThanOrEqual(WEATHER_DELTA.max);
      expect(Number.isInteger(e.delta)).toBe(true);
      expect(WEATHER_KINDS).toContain(e.kind);
    }
  });

  it("keep treats positive and in range, with a known reason", () => {
    const rng = createRng(3);
    for (let i = 0; i < 1000; i++) {
      const e = makeWorkerTreat(rng, ID);
      expect(e.durationTicks).toBeGreaterThanOrEqual(TREAT_DURATION.min);
      expect(e.durationTicks).toBeLessThanOrEqual(TREAT_DURATION.max);
      expect(TREAT_REASONS).toContain(e.reason);
      expect(e.workerId).toBe(ID);
    }
  });

  it("use every reason and kind at least once over many draws", () => {
    const rng = createRng(4);
    const reasons = new Set<string>();
    const kinds = new Set<string>();
    const treats = new Set<string>();
    for (let i = 0; i < 300; i++) {
      reasons.add(makeStallBoost(rng, ID).reason);
      kinds.add(makeWeather(rng).kind);
      treats.add(makeWorkerTreat(rng, ID).reason);
    }
    expect([...reasons].sort()).toEqual(STALL_BOOST_REASONS.filter((r) => r !== "choir_nearby").sort()); // a random boost never has the choir's reason
    expect(kinds.size).toBe(WEATHER_KINDS.length);
    expect(treats.size).toBe(TREAT_REASONS.length);
  });

  it("give the same event for the same rng", () => {
    expect(makeStallBoost(createRng(9), ID)).toEqual(makeStallBoost(createRng(9), ID));
    expect(makeWeather(createRng(9))).toEqual(makeWeather(createRng(9)));
    expect(makeWorkerTreat(createRng(9), ID)).toEqual(makeWorkerTreat(createRng(9), ID));
  });
});

describe("the builder of the choir", () => {
  const stalls = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `aaaa0000-0000-4000-8000-0000000000${i}0` as UUID }));

  it("keeps the choir in range and kind, and its boosts as long as the choir", () => {
    const rng = createRng(3);
    for (let i = 0; i < 500; i++) {
      const [choir, ...boosts] = makeChoirEvents(rng, stalls(5));
      expect(choir.type).toBe("choir");
      expect(choir.delta).toBeGreaterThanOrEqual(CHOIR_DELTA.min);
      expect(choir.delta).toBeLessThanOrEqual(CHOIR_DELTA.max);
      expect(choir.durationTicks).toBeGreaterThanOrEqual(CHOIR_DURATION.min);
      expect(choir.durationTicks).toBeLessThanOrEqual(CHOIR_DURATION.max);
      expect(boosts).toHaveLength(CHOIR_BOOSTS);
      expect(new Set(boosts.map((b) => b.stallId)).size).toBe(CHOIR_BOOSTS);
      for (const b of boosts) {
        expect(b.reason).toBe("choir_nearby");
        expect(b.factor).toBeGreaterThanOrEqual(CHOIR_BOOST_FACTOR.min);
        expect(b.factor).toBeLessThanOrEqual(CHOIR_BOOST_FACTOR.max);
        expect(b.durationTicks).toBe(choir.durationTicks);
      }
    }
  });

  it("boosts the one stall there is, and none when there are no stalls", () => {
    expect(makeChoirEvents(createRng(1), stalls(1))).toHaveLength(2);
    expect(makeChoirEvents(createRng(1), [])).toHaveLength(1);
  });
});
