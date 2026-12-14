import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { SimContext } from "../../types/SimContext";
import type { Stall } from "../../types/stall";
import { SALE_PER_VISITOR, StallSystem } from "./StallSystem";

const stall = (n: number, baseAttractiveness: number, stock = 100): Stall => ({
  id: `${n}0000000-0000-4000-8000-000000000000` as UUID,
  type: "test",
  baseAttractiveness,
  stock,
  maxStock: 100,
  modifiers: [],
});

const ctx = (visitors: number, Stalls: Stall[], tick = 0): SimContext => ({
  tick,
  rng: () => 0.5,
  state: { seed: 1, tick, SimTasks: [], SimEvents: [], visitors, Stalls, Workers: [] },
});

// A sale is SALE_PER_VISITOR per visitor, so the tests count in visitors: 100 minus the
// number of visitors that bought, for stalls that start at 100.
const stocks = (stalls: Stall[]) => stalls.map((s) => Math.round(100 - (100 - s.stock) / SALE_PER_VISITOR));

describe("StallSystem.updateStalls: shares add up to 1", () => {
  const system = new StallSystem();

  it("a single stall gets every visitor, whatever its base attractiveness", () => {
    expect(stocks(system.updateStalls(ctx(10, [stall(1, 0.4)])))).toEqual([90]);
    expect(stocks(system.updateStalls(ctx(10, [stall(1, 7)])))).toEqual([90]);
  });

  it("equal stalls split the visitors evenly, so the total sold does not depend on their number", () => {
    expect(stocks(system.updateStalls(ctx(12, [stall(1, 0.4), stall(2, 0.4), stall(3, 0.4)])))).toEqual([96, 96, 96]);
    expect(stocks(system.updateStalls(ctx(12, [stall(1, 0.4), stall(2, 0.4)])))).toEqual([94, 94]);
  });

  it("unequal stalls split by their base attractiveness", () => {
    expect(stocks(system.updateStalls(ctx(20, [stall(1, 0.3), stall(2, 0.1)])))).toEqual([85, 95]);
  });

  it("never sells more than a stall has", () => {
    expect(system.updateStalls(ctx(500, [stall(1, 0.5, 3)])).map((s) => s.stock)).toEqual([0]);
  });

  it("sells nothing without stalls with attractiveness, and handles no stalls", () => {
    expect(stocks(system.updateStalls(ctx(50, [stall(1, 0)])))).toEqual([100]);
    expect(system.updateStalls(ctx(50, []))).toEqual([]);
  });
});

describe("StallSystem.updateStalls: modifiers", () => {
  const system = new StallSystem();
  const boosted = (n: number, factor: number, expiresAtTick: number): Stall => ({
    ...stall(n, 0.4),
    modifiers: [{ factor, expiresAtTick }],
  });

  it("a boosted stall sells more and the others less, 12 in all", () => {
    const result = system.updateStalls(ctx(12, [boosted(1, 2, 10), stall(2, 0.4)], 3));
    expect(stocks(result)).toEqual([92, 96]);
    expect(100 - result[0]!.stock + (100 - result[1]!.stock)).toBeCloseTo(12 * SALE_PER_VISITOR, 9);
  });

  it("multiplies the factors of several active modifiers", () => {
    const s: Stall = { ...stall(1, 0.4), modifiers: [{ factor: 2, expiresAtTick: 10 }, { factor: 1.5, expiresAtTick: 10 }] };
    // 3x against a plain stall: 12 visitors split 9 and 3
    expect(stocks(system.updateStalls(ctx(12, [s, stall(2, 0.4)], 3)))).toEqual([91, 97]);
  });

  it("a modifier is active for exactly its duration, then removed from the state", () => {
    // applied at tick 3 with duration 5: expiresAtTick 8, active at ticks 3..7
    const modifiers = [{ factor: 2, expiresAtTick: 8 }];
    const s = { ...stall(1, 0.4), modifiers };
    const other = stall(2, 0.4);
    expect(stocks(system.updateStalls(ctx(12, [s, other], 7)))).toEqual([92, 96]); // last active tick
    expect(stocks(system.updateStalls(ctx(12, [s, other], 8)))).toEqual([94, 94]); // no longer
    expect(system.updateStalls(ctx(12, [s, other], 6))[0]!.modifiers).toEqual(modifiers); // still active next tick
    expect(system.updateStalls(ctx(12, [s, other], 7))[0]!.modifiers).toEqual([]); // gone after the last tick
  });

  it("sells as before for stalls without modifiers", () => {
    expect(stocks(system.updateStalls(ctx(12, [stall(1, 0.4), stall(2, 0.4)], 5)))).toEqual([94, 94]);
  });
});
