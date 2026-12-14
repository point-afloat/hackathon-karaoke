import { describe, expect, it } from "vitest";
import type { SimState } from "../types/simstate";
import type { Stall } from "../types/stall";
import type { SimTask } from "../types/simtask";
import type { TickRecord } from "../types/TickRecord";
import { formatTick, shortId } from "./formatTick";

const STALL_ID = "076a7bf2-b19f-4197-9fc8-8f9587ff670a";
const WORKER_ID = "5c263115-4dd4-4ca4-bb03-04e1301ef454";
const TASK_ID = "9c2e1f00-0000-4000-8000-000000000001";

function stall(overrides: Partial<Stall> = {}): Stall {
  return {
    id: STALL_ID,
    type: "test",
    baseAttractiveness: 0.4,
    stock: 100,
    maxStock: 100,
    modifiers: [],
    ...overrides,
  };
}

function task(overrides: Partial<SimTask> = {}): SimTask {
  return { id: TASK_ID, type: "refill", stallId: STALL_ID, ticksToFinish: 3, ...overrides };
}

function state(overrides: Partial<SimState> = {}): SimState {
  return {
    seed: 1,
    tick: 7,
    SimTasks: [],
    SimEvents: [],
    Stalls: [stall()],
    visitors: 16,
    Workers: [{ id: WORKER_ID }],
    ...overrides,
  };
}

function record(next: SimState, overrides: Partial<TickRecord> = {}): TickRecord {
  return {
    tick: next.tick,
    prev: next,
    next,
    events: [],
    createdTasks: [],
    finishedTasks: [],
    ...overrides,
  };
}

describe("formatTick summary line", () => {
  it("shows tick, visitors, stall stock, tasks and workers", () => {
    const next = state({
      Stalls: [stall({ stock: 64 })],
      SimTasks: [task({ assignee: WORKER_ID })],
    });
    expect(formatTick(record(next))[0]).toBe(
      "t7  visitors 16  stall 076a stock 64/100  tasks 1 (1 assigned)  workers 1 (1 busy)",
    );
  });

  it("counts an unassigned task and an idle worker", () => {
    const next = state({ SimTasks: [task()] });
    expect(formatTick(record(next))[0]).toBe(
      "t7  visitors 16  stall 076a stock 100/100  tasks 1 (0 assigned)  workers 1 (0 busy)",
    );
  });

  it("lists every stall", () => {
    const other = "bbbb0000-0000-4000-8000-000000000002";
    const next = state({ Stalls: [stall({ stock: 64 }), stall({ id: other, stock: 10, maxStock: 50 })] });
    expect(formatTick(record(next))[0]).toBe(
      "t7  visitors 16  stall 076a stock 64/100  stall bbbb stock 10/50  tasks 0 (0 assigned)  workers 1 (0 busy)",
    );
  });

  it("counts a worker once even when it has several tasks", () => {
    const second = "9c2e1f00-0000-4000-8000-000000000003";
    const next = state({
      SimTasks: [task({ assignee: WORKER_ID }), task({ id: second, assignee: WORKER_ID })],
    });
    expect(formatTick(record(next))[0]).toContain("tasks 2 (2 assigned)  workers 1 (1 busy)");
  });
});

describe("formatTick change lines", () => {
  const EVENT_ID = "4f2a0000-0000-4000-8000-000000000009";
  const NEW_TASK_ID = "d00d0000-0000-4000-8000-000000000004";

  it("lists every change of a busy tick below the summary line", () => {
    const prev = state({ tick: 6, visitors: 10, Stalls: [stall({ stock: 70 })], SimTasks: [task()] });
    const next = state({
      tick: 7,
      visitors: 16,
      Stalls: [stall({ stock: 64 })],
      SimTasks: [
        task({ assignee: WORKER_ID }),
        task({ id: NEW_TASK_ID }),
      ],
    });
    const lines = formatTick({
      tick: 7,
      prev,
      next,
      events: [{ id: EVENT_ID, type: "visitor_change", delta: 6 }],
      createdTasks: [task({ id: NEW_TASK_ID })],
      finishedTasks: [task({ id: "ffff0000-0000-4000-8000-000000000005" })],
    });

    expect(lines).toEqual([
      "t7  visitors 16  stall 076a stock 64/100  tasks 2 (1 assigned)  workers 1 (1 busy)",
      "      event visitor_change 4f2a +6",
      "      visitors 10 -> 16",
      "      stall 076a stock 70 -> 64",
      "      task d00d refill created",
      "      task 9c2e refill assigned to 5c26",
      "      task ffff refill finished",
    ]);
  });

  it("prints only the summary line for a tick without changes", () => {
    const s = state();
    expect(formatTick(record(s))).toHaveLength(1);
  });

  it("lists an instant event that is no longer in the state", () => {
    const next = state({ SimEvents: [] });
    const lines = formatTick(
      record(next, { events: [{ id: EVENT_ID, type: "visitor_change", delta: -4 }] }),
    );
    expect(next.SimEvents).toHaveLength(0);
    expect(lines).toContain("      event visitor_change 4f2a -4");
  });

  it("lists a task that is created and assigned in the same tick", () => {
    const prev = state({ tick: 6 });
    const next = state({ SimTasks: [task({ assignee: WORKER_ID })] });
    const lines = formatTick({ tick: 7, prev, next, events: [], createdTasks: [task()], finishedTasks: [] });
    expect(lines).toContain("      task 9c2e refill created");
    expect(lines).toContain("      task 9c2e refill assigned to 5c26");
  });

  it("does not repeat an assignment that was already there", () => {
    const prev = state({ tick: 6, SimTasks: [task({ assignee: WORKER_ID, ticksToFinish: 2 })] });
    const next = state({ SimTasks: [task({ assignee: WORKER_ID, ticksToFinish: 1 })] });
    expect(formatTick({ tick: 7, prev, next, events: [], createdTasks: [], finishedTasks: [] })).toHaveLength(1);
  });

  it("ignores stalls that exist on only one side", () => {
    const prev = state({ tick: 6, Stalls: [stall()] });
    const next = state({ Stalls: [stall({ id: "eeee0000-0000-4000-8000-000000000006", stock: 5 })] });
    expect(formatTick({ tick: 7, prev, next, events: [], createdTasks: [], finishedTasks: [] })).toHaveLength(1);
  });
});

describe("shortened ids", () => {
  it("shortId keeps the first 4 characters", () => {
    expect(shortId("076a7bf2-b19f-4197-9fc8-8f9587ff670a")).toBe("076a");
  });

  it("never shows a full uuid anywhere in the output", () => {
    const prev = state({ tick: 6, Stalls: [stall({ stock: 70 })] });
    const next = state({
      Stalls: [stall({ stock: 64 })],
      SimTasks: [task({ assignee: WORKER_ID })],
    });
    const lines = formatTick({
      tick: 7,
      prev,
      next,
      events: [{ id: "4f2a0000-0000-4000-8000-000000000009", type: "visitor_change", delta: 6 }],
      createdTasks: [task()],
      finishedTasks: [task({ id: "ffff0000-0000-4000-8000-000000000005" })],
    });
    const text = lines.join("\n");

    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/);
    expect(text).toContain("stall 076a stock");
    expect(text).toContain("assigned to 5c26");
  });
});

describe("event lines", () => {
  it("shows the worker a worker event is about, without a visitor value", () => {
    const next = state();
    const lines = formatTick(
      record(next, {
        events: [
          { id: "4f2a0000-0000-4000-8000-000000000009", type: "worker_join", workerId: WORKER_ID },
          { id: "4f2b0000-0000-4000-8000-000000000010", type: "worker_release", workerId: WORKER_ID },
        ],
      }),
    );
    expect(lines).toContain("      event worker_join 4f2a worker 5c26");
    expect(lines).toContain("      event worker_release 4f2b worker 5c26");
  });
});

describe("worker lines", () => {
  const OTHER = "dddd0000-0000-4000-8000-00000000000d";

  it("prints a joined line for a worker that is new in the state", () => {
    const prev = state({ tick: 6 });
    const next = state({ Workers: [{ id: WORKER_ID }, { id: OTHER }] });
    const lines = formatTick({ tick: 7, prev, next, events: [], createdTasks: [], finishedTasks: [] });
    expect(lines).toContain("      worker dddd joined");
    expect(lines).toHaveLength(2);
  });

  it("prints a left line for a worker that is gone from the state", () => {
    const prev = state({ tick: 6, Workers: [{ id: WORKER_ID }, { id: OTHER }] });
    const next = state({ Workers: [{ id: WORKER_ID }] });
    const lines = formatTick({ tick: 7, prev, next, events: [], createdTasks: [], finishedTasks: [] });
    expect(lines).toContain("      worker dddd left");
    expect(lines).toHaveLength(2);
  });

  it("prints both when one worker joins and another leaves in the same tick", () => {
    const prev = state({ tick: 6, Workers: [{ id: WORKER_ID }] });
    const next = state({ Workers: [{ id: OTHER }] });
    const lines = formatTick({ tick: 7, prev, next, events: [], createdTasks: [], finishedTasks: [] });
    expect(lines).toContain("      worker dddd joined");
    expect(lines).toContain("      worker 5c26 left");
  });

  it("puts worker lines after the stall lines and before the task lines", () => {
    const prev = state({ tick: 6, Stalls: [stall({ stock: 70 })], Workers: [] });
    const next = state({
      Stalls: [stall({ stock: 64 })],
      Workers: [{ id: WORKER_ID }],
      SimTasks: [task({ assignee: WORKER_ID })],
    });
    const lines = formatTick({
      tick: 7,
      prev,
      next,
      events: [],
      createdTasks: [task()],
      finishedTasks: [],
    });
    expect(lines.slice(1)).toEqual([
      "      stall 076a stock 70 -> 64",
      "      worker 5c26 joined",
      "      task 9c2e refill created",
      "      task 9c2e refill assigned to 5c26",
    ]);
  });

  it("still prints only the summary line when no worker changed", () => {
    expect(formatTick(record(state()))).toHaveLength(1);
  });

  it("shows only the events for a worker that joins and leaves in one tick", () => {
    const s = state();
    const lines = formatTick(
      record(s, {
        events: [
          { id: "4f2a0000-0000-4000-8000-000000000009", type: "worker_join", workerId: OTHER },
          { id: "4f2b0000-0000-4000-8000-000000000010", type: "worker_release", workerId: OTHER },
        ],
      }),
    );
    expect(lines.filter((l) => /worker dddd (joined|left)/.test(l))).toEqual([]);
    expect(lines.filter((l) => l.includes("event worker_"))).toHaveLength(2);
  });
});

