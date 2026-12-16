import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { SimEvent } from "../../types/SimEvent";
import type { SimState } from "../../types/simstate";
import { EventSystem } from "./EventSystem";
import { REFILL_TICKS } from "../tasks/TaskProducers/StallTaskProducer";

const A: UUID = "aaaa0000-0000-4000-8000-00000000000a";
const B: UUID = "bbbb0000-0000-4000-8000-00000000000b";
const C: UUID = "cccc0000-0000-4000-8000-00000000000c";

function state(overrides: Partial<SimState> = {}): SimState {
  return {
    seed: 1,
    tick: 3,
    SimTasks: [],
    SimEvents: [],
    Stalls: [],
    visitors: 10,
    Workers: [{ id: A }],
    ...overrides,
  };
}

const join = (workerId: UUID): SimEvent => ({
  id: "eeee0000-0000-4000-8000-000000000001",
  type: "worker_join",
  workerId,
});
const release = (workerId: UUID): SimEvent => ({
  id: "eeee0000-0000-4000-8000-000000000002",
  type: "worker_release",
  workerId,
});

describe("applyEvents: workers", () => {
  const events = new EventSystem();

  it("adds a worker that joins and leaves the others alone", () => {
    const next = events.applyEvents(state(), [join(B)]);
    expect(next.Workers).toEqual([{ id: A }, { id: B, coins: 5 }]); // a new elf starts with 5 coins
  });

  it("ignores a join for an id that is already there", () => {
    const start = state({ Workers: [{ id: A, releasing: true }] });
    const next = events.applyEvents(start, [join(A)]);
    expect(next.Workers).toEqual([{ id: A, releasing: true }]);
    expect(next).toBe(start);
  });

  it("marks a released worker and leaves the others alone", () => {
    const next = events.applyEvents(state({ Workers: [{ id: A }, { id: B }] }), [release(A)]);
    expect(next.Workers).toEqual([{ id: A, releasing: true }, { id: B }]);
  });

  it("ignores a release for an unknown id", () => {
    const start = state();
    const next = events.applyEvents(start, [release(C)]);
    expect(next).toBe(start);
  });

  it("is idempotent: releasing twice equals releasing once", () => {
    const once = events.applyEvents(state(), [release(A)]);
    const twice = events.applyEvents(once, [release(A)]);
    expect(twice).toBe(once);
    expect(twice.Workers).toEqual([{ id: A, releasing: true }]);
  });

  it("applies events in order: a worker that joins and is released in one tick is marked", () => {
    const next = events.applyEvents(state(), [join(B), release(B)]);
    expect(next.Workers).toEqual([{ id: A }, { id: B, coins: 5, releasing: true }]);
  });

  it("does not disturb visitors when only worker events are applied", () => {
    const next = events.applyEvents(state({ visitors: 7 }), [join(B), release(A)]);
    expect(next.visitors).toBe(7);
  });

  it("still applies visitor changes next to worker events", () => {
    const visitor: SimEvent = {
      id: "eeee0000-0000-4000-8000-000000000003",
      type: "visitor_change",
      delta: 5,
    };
    const next = events.applyEvents(state(), [visitor, join(B)]);
    expect(next.visitors).toBe(15);
    expect(next.Workers.map((w) => w.id)).toEqual([A, B]);
  });
});

describe("applyEvents: task_create", () => {
  const events = new EventSystem();
  const STALL: UUID = "5555aaaa-0000-4000-8000-000000000005";
  const stall = { id: STALL, type: "test", baseAttractiveness: 0.4, stock: 50, maxStock: 100, modifiers: [] };
  const create = (stallId: UUID): SimEvent => ({ id: "eeee0000-0000-4000-8000-000000000003", type: "task_create", stallId });

  it("adds a refill task for an existing stall, using the event's id", () => {
    const next = events.applyEvents(state({ Stalls: [stall] }), [create(STALL)]);
    expect(next.SimTasks).toEqual([
      { id: "eeee0000-0000-4000-8000-000000000003", type: "refill", stallId: STALL, ticksToFinish: REFILL_TICKS },
    ]);
  });

  it("changes nothing for an unknown stall", () => {
    const s = state({ Stalls: [stall] });
    expect(events.applyEvents(s, [create(A)])).toEqual(s);
  });

  it("changes nothing for a stall that already has an open refill task, even twice in one tick", () => {
    const withTask = state({
      Stalls: [stall],
      SimTasks: [{ id: A, type: "refill", stallId: STALL, ticksToFinish: 2 }],
    });
    expect(events.applyEvents(withTask, [create(STALL)]).SimTasks).toHaveLength(1);
    expect(events.applyEvents(state({ Stalls: [stall] }), [create(STALL), create(STALL)]).SimTasks).toHaveLength(1);
  });
});

describe("applyEvents: cozy events", () => {
  const events = new EventSystem();
  const STALL: UUID = "5555aaaa-0000-4000-8000-000000000005";
  const stall = { id: STALL, type: "test", baseAttractiveness: 0.4, stock: 50, maxStock: 100, modifiers: [] };
  const boost = (stallId: UUID, durationTicks = 20): SimEvent => ({
    id: "eeee0000-0000-4000-8000-000000000004",
    type: "stall_boost",
    stallId,
    reason: "cat_in_window",
    factor: 2,
    durationTicks,
  });

  it("a boost adds a modifier that expires durationTicks after the current tick", () => {
    const next = events.applyEvents(state({ tick: 3, Stalls: [stall] }), [boost(STALL, 20)]);
    expect(next.Stalls[0]!.modifiers).toEqual([{ factor: 2, expiresAtTick: 23, reason: "cat_in_window" }]);
    expect(Object.keys(next.Stalls[0]!.modifiers[0]!)).toContain("reason"); // kept so a viewer can show why (a street musician, the choir)
  });

  it("a boost for an unknown stall changes nothing", () => {
    const s = state({ Stalls: [stall] });
    expect(events.applyEvents(s, [boost(A)])).toEqual(s);
  });

  it("weather adds its visitors", () => {
    const next = events.applyEvents(state({ visitors: 10 }), [
      { id: "eeee0000-0000-4000-8000-000000000005", type: "weather", kind: "soft_snow", delta: 5 },
    ]);
    expect(next.visitors).toBe(15);
  });

  it("a treat marks the worker until the tick, and an unknown worker changes nothing", () => {
    const treat = (workerId: UUID): SimEvent => ({
      id: "eeee0000-0000-4000-8000-000000000006",
      type: "worker_treat",
      workerId,
      reason: "hot_cocoa",
      durationTicks: 12,
    });
    expect(events.applyEvents(state({ tick: 4 }), [treat(A)]).Workers).toEqual([{ id: A, treatUntilTick: 16 }]);
    const s = state();
    expect(events.applyEvents(s, [treat(C)])).toEqual(s);
  });

  describe("choir", () => {
    const choir = (id: string, durationTicks = 40, delta = 4): SimEvent => ({
      id: id as UUID,
      type: "choir",
      durationTicks,
      delta,
    });

    it("adds its visitors once and sets the choir from this tick to its end", () => {
      const next = events.applyEvents(state({ tick: 100, visitors: 10 }), [choir("eeee0000-0000-4000-8000-0000000000c1")]);
      expect(next.visitors).toBe(14);
      expect(next.choir).toEqual({ id: "eeee0000-0000-4000-8000-0000000000c1", startTick: 100, endTick: 140 });
    });

    it("ignores a second choir while one is running, in one tick or later", () => {
      const both = events.applyEvents(state({ tick: 100, visitors: 10 }), [
        choir("eeee0000-0000-4000-8000-0000000000c1"),
        choir("eeee0000-0000-4000-8000-0000000000c2", 50, 6),
      ]);
      expect(both.visitors).toBe(14);
      expect(both.choir?.id).toBe("eeee0000-0000-4000-8000-0000000000c1");
      const later = events.applyEvents({ ...both, tick: 110 }, [choir("eeee0000-0000-4000-8000-0000000000c3")]);
      expect(later).toEqual({ ...both, tick: 110 });
    });

    it("leaves a state with no choir field as it was when no choir event comes", () => {
      const s = state();
      expect(events.applyEvents(s, [])).toBe(s);
      expect("choir" in s).toBe(false);
    });
  });
});

describe("a boost with a given reason", () => {
  it("is the same as a drawn one except for the reason", async () => {
    const { makeStallBoost } = await import("./cozy");
    const { createRng } = await import("../../rng");
    const a = makeStallBoost(createRng(7), "5555aaaa-0000-4000-8000-000000000005" as never);
    const b = makeStallBoost(createRng(7), "5555aaaa-0000-4000-8000-000000000005" as never, "street_musician");
    expect(b.reason).toBe("street_musician");
    expect({ ...b, reason: a.reason }).toEqual(a);
  });
});
