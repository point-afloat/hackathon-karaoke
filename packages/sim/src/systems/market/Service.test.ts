import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { SimTask } from "../../types/simtask";
import type { Stall } from "../../types/stall";
import {
  MAX_STEP,
  MAX_VISITORS,
  MIN_VISITORS,
  STOCK_WEIGHT,
  WAITING_WEIGHT,
  serviceScore,
  targetVisitors,
  visitorStep,
  STEP_EVERY_TICKS,
} from "./Service";

const stall = (n: number, stock: number): Stall => ({
  id: `${n}0000000-0000-4000-8000-000000000000` as UUID,
  type: "test",
  baseAttractiveness: 0.4,
  stock,
  maxStock: 100,
  modifiers: [],
});
const waiting = (n: number): SimTask => ({ id: `${n}9990000-0000-4000-8000-000000000000` as UUID, type: "refill", ticksToFinish: 3 });
const taken = (n: number): SimTask => ({ ...waiting(n), assignee: "aaaa0000-0000-4000-8000-00000000000a" as UUID });

describe("serviceScore", () => {
  it("is 1 for full stalls with nothing waiting", () => {
    expect(serviceScore([stall(1, 100), stall(2, 100)], [])).toBe(1);
  });

  it("is 0 for empty stalls that all have a refill waiting", () => {
    expect(serviceScore([stall(1, 0), stall(2, 0)], [waiting(1), waiting(2)])).toBe(0);
  });

  it("is 0.5 without stalls", () => {
    expect(serviceScore([], [])).toBe(0.5);
  });

  it("weights the stock and the waiting refills", () => {
    // full stalls, all waiting: the stock part only
    expect(serviceScore([stall(1, 100)], [waiting(1)])).toBeCloseTo(STOCK_WEIGHT);
    // empty stalls, nothing waiting: the waiting part only
    expect(serviceScore([stall(1, 0)], [])).toBeCloseTo(WAITING_WEIGHT);
    // half stock, half waiting
    expect(serviceScore([stall(1, 50), stall(2, 50)], [waiting(1)])).toBeCloseTo(STOCK_WEIGHT * 0.5 + WAITING_WEIGHT * 0.5);
  });

  it("does not count refills that an elf has taken", () => {
    expect(serviceScore([stall(1, 100)], [taken(1)])).toBe(1);
  });

  it("stays within 0 and 1, even with odd data", () => {
    const odd = [{ ...stall(1, 500) }, { ...stall(2, -5) }, { ...stall(3, 10), maxStock: 0 }];
    const score = serviceScore(odd, [waiting(1), waiting(2), waiting(3), waiting(4), waiting(5)]);
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(1);
  });
});

describe("targetVisitors", () => {
  it("runs from the minimum to the maximum with the score", () => {
    expect(targetVisitors(0)).toBe(MIN_VISITORS);
    expect(targetVisitors(1)).toBe(MAX_VISITORS);
    expect(targetVisitors(0.5)).toBeGreaterThan(MIN_VISITORS);
    expect(targetVisitors(0.5)).toBeLessThan(MAX_VISITORS);
    expect(targetVisitors(-3)).toBe(MIN_VISITORS);
    expect(targetVisitors(9)).toBe(MAX_VISITORS);
  });
});

describe("visitorStep", () => {
  it("rises towards a higher target and falls towards a lower one", () => {
    expect(visitorStep(10, 60)).toBeGreaterThan(0);
    expect(visitorStep(40, 5)).toBeLessThan(0);
  });

  it("is at most MAX_STEP, at least 1 for a gap, and 0 at the target", () => {
    expect(visitorStep(0, 1000)).toBe(MAX_STEP);
    expect(visitorStep(1000, 0)).toBe(-MAX_STEP);
    expect(Math.abs(visitorStep(10, 11))).toBe(1);
    expect(Math.abs(visitorStep(12, 10))).toBe(1);
    expect(visitorStep(30, 30)).toBe(0);
  });

  it("never overshoots the target, from any start", () => {
    for (const target of [5, 20, 60]) {
      for (let v = 0; v <= 100; v++) {
        const next = v + visitorStep(v, target);
        if (v < target) expect(next).toBeLessThanOrEqual(target);
        if (v > target) expect(next).toBeGreaterThanOrEqual(target);
      }
    }
  });

  it("reaches the target in a finite number of steps, and stays", () => {
    let v = 10;
    for (let i = 0; i < 60; i++) v += visitorStep(v, 60);
    expect(v).toBe(60);
    for (let i = 0; i < 5; i++) v += visitorStep(v, 60);
    expect(v).toBe(60);
  });

  it("moves only once every STEP_EVERY_TICKS ticks", () => {
    expect(visitorStep(10, 60, STEP_EVERY_TICKS)).toBe(1);
    expect(visitorStep(10, 60, STEP_EVERY_TICKS + 1)).toBe(0);
    expect(visitorStep(10, 60, STEP_EVERY_TICKS - 1)).toBe(0);
  });

  it("raises a count that is below the minimum, never lowers it", () => {
    expect(visitorStep(2, MIN_VISITORS)).toBeGreaterThan(0);
    expect(visitorStep(0, MIN_VISITORS)).toBeGreaterThan(0);
  });
});
