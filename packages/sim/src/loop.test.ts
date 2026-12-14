import { describe, expect, it } from "vitest";
import { createInitialState, nextSimState } from "./loop";
import type { SimState } from "./types/simstate";
import type { TickRecord } from "./types/TickRecord";

function runRecords(seed: number, ticks: number, start = createInitialState(seed)): TickRecord[] {
  const records: TickRecord[] = [];
  let state = start;
  for (let i = 0; i < ticks; i++) {
    const result = nextSimState(state);
    state = result.state;
    records.push(result.record);
  }
  return records;
}

function run(seed: number, ticks: number): SimState[] {
  return runRecords(seed, ticks).map((r) => r.next);
}

describe("replay", () => {
  it("same seed gives identical states on every tick", () => {
    expect(run(1729, 100)).toEqual(run(1729, 100));
  });

  it("different seeds diverge", () => {
    expect(run(1, 100)).not.toEqual(run(2, 100));
  });

  it("events change the state, then leave it", () => {
    const initial = createInitialState(1729);
    const log = run(1729, 100);
    expect(log.some((s) => s.visitors !== initial.visitors)).toBe(true);
    // visitor_change is instant, so nothing lingers in the state
    expect(log.every((s) => s.SimEvents.length === 0)).toBe(true);
  });

  it("does not mutate the previous state", () => {
    const initial = createInitialState(1729);
    const snapshot = structuredClone(initial);
    const { state, record } = nextSimState(initial);
    expect(initial).toEqual(snapshot);
    expect(record.prev).toBe(initial);
    expect(record.prev).toEqual(snapshot);
    expect(record.next).toBe(state);
  });
});

describe("tick record", () => {
  // the stall starts nearly empty: stock lasts a long while, so a busy tick needs a push
  const first = createInitialState(1729);
  const records = runRecords(1729, 100, { ...first, Stalls: first.Stalls.map((s) => ({ ...s, stock: 10 })) });

  it("numbers each record with the tick after advancing", () => {
    records.forEach((r, i) => {
      expect(r.tick).toBe(i + 1);
      expect(r.tick).toBe(r.next.tick);
    });
  });

  it("chains the states: each record starts where the previous one ended", () => {
    for (let i = 1; i < records.length; i++) {
      expect(records[i]!.prev).toBe(records[i - 1]!.next);
    }
  });

  it("lists events, created tasks and finished tasks of a busy tick", () => {
    const withEvent = records.find((r) => r.events.length > 0);
    const withCreated = records.find((r) => r.createdTasks.length > 0);
    const withFinished = records.find((r) => r.finishedTasks.length > 0);
    expect(withEvent).toBeDefined();
    expect(withCreated).toBeDefined();
    expect(withFinished).toBeDefined();

    // a created task was not in the previous state, a finished one has left the next state
    for (const task of withCreated!.createdTasks) {
      expect(withCreated!.prev.SimTasks.map((t) => t.id)).not.toContain(task.id);
    }
    for (const task of withFinished!.finishedTasks) {
      expect(withFinished!.next.SimTasks.map((t) => t.id)).not.toContain(task.id);
    }
  });

  it("has empty lists for a tick without activity", () => {
    const quiet = records.find(
      (r) =>
        r.events.length === 0 &&
        r.createdTasks.length === 0 &&
        r.finishedTasks.length === 0,
    );
    expect(quiet).toBeDefined();
  });

  it("keeps an instant event in the record although it left the state", () => {
    const record = records.find((r) =>
      r.events.some((e) => e.expiresAtTick === undefined),
    );
    expect(record).toBeDefined();
    const instantIds = record!.events
      .filter((e) => e.expiresAtTick === undefined)
      .map((e) => e.id);
    const idsInState = record!.next.SimEvents.map((e) => e.id);
    for (const id of instantIds) {
      expect(idsInState).not.toContain(id);
    }
    expect(record!.events.map((e) => e.id)).toEqual(expect.arrayContaining(instantIds));
  });
});

describe("a released worker finishes its task before leaving", () => {
  const WORKER = "aaaa0000-0000-4000-8000-00000000000a";
  const STALL = "5555aaaa-0000-4000-8000-000000000005";
  const TASK = "11110000-0000-4000-8000-000000000001";

  function start(): SimState {
    return {
      seed: 1,
      tick: 0,
      SimEvents: [],
      visitors: 0,
      Stalls: [
        { id: STALL, type: "test", baseAttractiveness: 0, stock: 95, maxStock: 100, modifiers: [] }, // less than a chunk missing: no new task
      ],
      SimTasks: [{ id: TASK, type: "refill", stallId: STALL, assignee: WORKER, ticksToFinish: 2 }],
      Workers: [{ id: WORKER, releasing: true }],
    };
  }

  it("keeps the worker and the task for one tick, then refills the stall and removes the worker", () => {
    const first = nextSimState(start());
    // task has one tick left: worker still there, stall not yet refilled
    expect(first.state.Workers).toEqual([{ id: WORKER, releasing: true }]);
    expect(first.state.SimTasks).toHaveLength(1);
    expect(first.state.SimTasks[0]!.ticksToFinish).toBe(1);
    expect(first.state.Stalls[0]!.stock).toBeLessThan(100);
    expect(first.record.finishedTasks).toEqual([]);

    const second = nextSimState(first.state);
    // the task finishes: stall back at full stock (a chunk, never above the maximum) and the worker gone, in one tick
    expect(second.record.finishedTasks.map((t) => t.id)).toEqual([TASK]);
    expect(second.state.Stalls[0]!.stock).toBe(100);
    expect(second.state.Workers).toEqual([]);
    expect(second.state.SimTasks).toEqual([]);
    // the record shows the worker present before and gone after
    expect(second.record.prev.Workers).toHaveLength(1);
    expect(second.record.next.Workers).toHaveLength(0);
  });
});

