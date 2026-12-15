import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createInitialState, nextSimState } from "../loop";
import { createRng } from "../rng";
import type { SimState } from "../types/simstate";
import type { SimInput } from "./SimInput";
import { inputsToEvents } from "./inputsToEvents";

const NEW_WORKER: UUID = "dddd0000-0000-4000-8000-00000000000d";

const join = (workerId: UUID): SimInput => ({ type: "worker_join", workerId });
const release = (workerId: UUID): SimInput => ({ type: "worker_release", workerId });

describe("inputsToEvents", () => {
  it("makes one event per input, in order, each with its own id", () => {
    const rng = () => 0.42;
    const events = inputsToEvents([join(NEW_WORKER), release(NEW_WORKER)], rng);
    expect(events.map((e) => e.type)).toEqual(["worker_join", "worker_release"]);
    expect(events.every((e) => "workerId" in e && e.workerId === NEW_WORKER)).toBe(true);
    expect(events[0]!.id).toBe(events[1]!.id); // constant rng -> same id: ids come from the rng
  });

  it("makes no events from no inputs", () => {
    expect(inputsToEvents([], () => 0.5)).toEqual([]);
  });
});

describe("nextSimState with inputs", () => {
  // find a tick whose producers emit an event, so ordering can be checked
  function stateBeforeProducerEvent(): SimState {
    let state = createInitialState(1729);
    for (let i = 0; i < 100; i++) {
      const result = nextSimState(state);
      if (result.record.events.length > 0) return state;
      state = result.state;
    }
    throw new Error("no producer event found");
  }

  it("lists the input event after the producers' events and applies it in that tick", () => {
    const before = stateBeforeProducerEvent();
    const plain = nextSimState(before);
    const withInput = nextSimState(before, [join(NEW_WORKER)]);

    const producerEvents = plain.record.events;
    expect(withInput.record.events.slice(0, producerEvents.length)).toEqual(producerEvents);
    const last = withInput.record.events.at(-1)!;
    expect(last).toMatchObject({ type: "worker_join", workerId: NEW_WORKER });
    expect(withInput.record.events).toHaveLength(producerEvents.length + 1);
    expect(withInput.state.Workers.map((w) => w.id)).toContain(NEW_WORKER);
    // the visitors, driven by the producers, are the same as without the input
    expect(withInput.state.visitors).toBe(plain.state.visitors);
  });

  it("behaves exactly like before when no inputs are given", () => {
    let a = createInitialState(1729);
    let b = createInitialState(1729);
    for (let i = 0; i < 50; i++) {
      const withoutArg = nextSimState(a);
      const withEmpty = nextSimState(b, []);
      expect(withEmpty).toEqual(withoutArg);
      a = withoutArg.state;
      b = withEmpty.state;
    }
  });

  it("gives equal states for the same seed and the same inputs", () => {
    const run = () => {
      let state = createInitialState(7);
      for (let i = 0; i < 30; i++) {
        const inputs = i === 5 ? [join(NEW_WORKER)] : i === 12 ? [release(NEW_WORKER)] : [];
        state = nextSimState(state, inputs).state;
      }
      return state;
    };
    expect(run()).toEqual(run());
  });

  it("hands an open task to a worker that joins in the same tick", () => {
    const state: SimState = {
      seed: 1,
      tick: 0,
      SimEvents: [],
      visitors: 0,
      Stalls: [],
      SimTasks: [
        { id: "11110000-0000-4000-8000-000000000001", type: "refill", stallId: "5555aaaa-0000-4000-8000-000000000005", ticksToFinish: 3 },
      ],
      Workers: [],
    };
    const { state: next } = nextSimState(state, [join(NEW_WORKER)]);
    expect(next.Workers).toEqual([{ id: NEW_WORKER, coins: 5, stamina: 90 }]); // the refill cost 10; a new elf starts with 5 coins
    expect(next.SimTasks[0]!.assignee).toBe(NEW_WORKER);
  });

  it("removes an idle worker that is released in the same tick", () => {
    const state = createInitialState(1);
    const workerId = state.Workers[0]!.id;
    const { state: next, record } = nextSimState(state, [release(workerId)]);
    expect(next.Workers).toEqual([]);
    expect(record.prev.Workers).toHaveLength(1);
    expect(record.events.at(-1)).toMatchObject({ type: "worker_release", workerId });
  });
});

describe("visitor and task inputs", () => {
  const STALL: UUID = "ffff0000-0000-4000-8000-00000000000f";

  it("turns them into events of the right kind, in input order, with ids from the rng", () => {
    const events = inputsToEvents(
      [{ type: "visitor_change", delta: 5 }, { type: "create_task", stallId: STALL }, join(NEW_WORKER)],
      () => 0.3,
    );
    expect(events).toMatchObject([
      { type: "visitor_change", delta: 5 },
      { type: "task_create", stallId: STALL },
      { type: "worker_join", workerId: NEW_WORKER },
    ]);
    expect(events.every((e) => typeof e.id === "string" && e.id.length === 36)).toBe(true);
  });

  it("lists them after the producers' events", () => {
    let state = createInitialState(1729);
    for (let i = 0; i < 100; i++) {
      const r = nextSimState(state);
      if (r.record.events.length > 0) break;
      state = r.state;
    }
    const plain = nextSimState(state);
    const withInput = nextSimState(state, [{ type: "visitor_change", delta: 5 }]);
    expect(withInput.record.events.slice(0, plain.record.events.length)).toEqual(plain.record.events);
    expect(withInput.record.events.at(-1)).toMatchObject({ type: "visitor_change", delta: 5 });
  });

  it("changes the visitors by the delta, and never below zero", () => {
    const start = createInitialState(1729);
    const base = nextSimState(start).state.visitors;
    const more = nextSimState(start, [{ type: "visitor_change", delta: 5 }]).state.visitors;
    expect(more).toBe(base + 5);
    const none = nextSimState({ ...start, visitors: 10 }, [{ type: "visitor_change", delta: -50 }]).state.visitors;
    expect(none).toBeGreaterThanOrEqual(0);
    expect(nextSimState({ ...start, visitors: 0 }, [{ type: "visitor_change", delta: -5 }]).state.visitors).toBeGreaterThanOrEqual(0);
  });

  it("creates a task for the stall that a worker takes in the same tick", () => {
    const start = createInitialState(1729);
    const stall = start.Stalls[0]!;
    const result = nextSimState({ ...start, Stalls: [{ ...stall, stock: stall.maxStock }] }, [
      { type: "create_task", stallId: stall.id },
    ]);
    const task = result.state.SimTasks.find((t) => t.stallId === stall.id);
    expect(task).toBeDefined();
    expect(task!.assignee).toBe(start.Workers[0]!.id);
  });

  it("leaves a tick without these inputs exactly as before", () => {
    let a = createInitialState(1729);
    let b = createInitialState(1729);
    for (let i = 0; i < 50; i++) {
      const x = nextSimState(a);
      const y = nextSimState(b, []);
      expect(y).toEqual(x);
      a = x.state;
      b = y.state;
    }
  });
});

describe("create_task with a stall that is also low on stock", () => {
  it("leaves 5 refill tasks, the cap, because the producer sees the created one", () => {
    const start = createInitialState(1729);
    const stall = start.Stalls[0]!;
    const result = nextSimState({ ...start, Stalls: [{ ...stall, stock: 1 }] }, [{ type: "create_task", stallId: stall.id }]);
    expect(result.state.SimTasks.filter((t) => t.stallId === stall.id)).toHaveLength(5);
    expect(result.record.createdTasks).toHaveLength(4); // the fifth is the one the input made
  });
});

describe("add_stall", () => {
  it("leaves the initial state of a seed as it was", () => {
    expect(JSON.stringify(createInitialState(1))).toBe(
      '{"seed":1,"tick":0,"SimTasks":[],"SimEvents":[],"visitors":10,"Stalls":[{"id":"fc515f8e-259e-455c-aea8-0649322327d0","type":"test","baseAttractiveness":0.4,"stock":100,"maxStock":100,"modifiers":[]}],"Workers":[{"id":"3051c888-c8ae-47ad-a761-9c968d440f68"}]}',
    );
    expect(JSON.stringify(createInitialState(1729))).toBe(
      '{"seed":1729,"tick":0,"SimTasks":[],"SimEvents":[],"visitors":10,"Stalls":[{"id":"076a7bf2-b19f-4197-9fc8-8f9587ff670a","type":"test","baseAttractiveness":0.4,"stock":100,"maxStock":100,"modifiers":[]}],"Workers":[{"id":"5c263115-4dd4-4ca4-bb03-04e1301ef454"}]}',
    );
  });

  it("becomes a stall_add event after the producers' events, with the stock when given", () => {
    expect(inputsToEvents([{ type: "add_stall" }, { type: "add_stall", stock: 10 }], () => 0.3)).toMatchObject([
      { type: "stall_add" },
      { type: "stall_add", stock: 10 },
    ]);
    expect("stock" in inputsToEvents([{ type: "add_stall" }], () => 0.3)[0]!).toBe(false);
  });

  it("adds a full stall of the initial kind by default, with the event's id", () => {
    const start = createInitialState(1729);
    const result = nextSimState(start, [{ type: "add_stall" }]);
    expect(result.state.Stalls).toHaveLength(2);
    const added = result.state.Stalls[1]!;
    const event = result.record.events.find((e) => e.type === "stall_add")!;
    expect(added.id).toBe(event.id);
    expect(added).toMatchObject({ type: "test", baseAttractiveness: 0.4, maxStock: 100 });
    expect(added.stock).toBeGreaterThan(90); // full, less this tick's sales
  });

  it("clamps the stock between 0 and the maximum", () => {
    const start = createInitialState(1729);
    const stockOf = (stock: number) => nextSimState(start, [{ type: "add_stall", stock }]).state.Stalls[1]!.stock;
    expect(stockOf(-5)).toBe(0);
    expect(stockOf(500)).toBeLessThanOrEqual(100);
    expect(stockOf(500)).toBeGreaterThan(90);
  });

  it("gives a low stall a refill task, taken by an idle worker, in the next tick", () => {
    const start = createInitialState(1729);
    const first = nextSimState({ ...start, Stalls: [{ ...start.Stalls[0]!, stock: 100 }] }, [{ type: "add_stall", stock: 5 }]);
    const lowId = first.state.Stalls[1]!.id;
    // the producer runs after events in the same tick, so the task may already exist; make sure by the next tick
    const second = nextSimState(first.state);
    const task = [...first.state.SimTasks, ...second.state.SimTasks].find((t) => t.stallId === lowId);
    expect(task).toBeDefined();
    expect([...first.state.SimTasks, ...second.state.SimTasks].some((t) => t.stallId === lowId && t.assignee)).toBe(true);
  });

  it("makes several tasks and assignments in one tick with several low stalls and workers", () => {
    const start = createInitialState(1729);
    const w = (n: string) => ({ id: `${n}0000000-0000-4000-8000-000000000000` as UUID });
    let state = { ...start, Workers: [w("a"), w("b"), w("c")] };
    state = nextSimState(state, [{ type: "add_stall", stock: 1 }, { type: "add_stall", stock: 1 }, { type: "add_stall", stock: 1 }]).state;
    const open = state.SimTasks.filter((t) => t.assignee).length;
    expect(open).toBeGreaterThanOrEqual(3);
  });

  it("leaves a tick without the input unchanged", () => {
    let a = createInitialState(1729);
    let b = createInitialState(1729);
    for (let i = 0; i < 30; i++) {
      const x = nextSimState(a);
      const y = nextSimState(b, []);
      expect(y).toEqual(x);
      a = x.state;
      b = y.state;
    }
  });
});

describe("cozy event inputs", () => {
  const stallOf = () => createInitialState(1729).Stalls[0]!;

  it("become their events, in input order, with details in range", () => {
    const events = inputsToEvents(
      [{ type: "boost_stall", stallId: stallOf().id }, { type: "weather" }, { type: "treat_worker", workerId: NEW_WORKER }],
      createRng(5),
    );
    expect(events).toMatchObject([
      { type: "stall_boost", stallId: stallOf().id },
      { type: "weather" },
      { type: "worker_treat", workerId: NEW_WORKER },
    ]);
    const [boost, weather] = events;
    expect((boost as any).factor).toBeGreaterThan(1);
    expect((weather as any).delta).toBeGreaterThan(0);
  });

  it("leave a modifier on the boosted stall, visitors from weather, and a treat on the elf", () => {
    const start = createInitialState(1729);
    const worker = start.Workers[0]!;
    const result = nextSimState(start, [
      { type: "boost_stall", stallId: start.Stalls[0]!.id },
      { type: "treat_worker", workerId: worker.id },
    ]);
    expect(result.state.Stalls[0]!.modifiers.length).toBeGreaterThan(0);
    expect(result.state.Workers[0]!.treatUntilTick).toBeGreaterThan(result.state.tick);
    const plain = nextSimState(start);
    const withWeather = nextSimState(start, [{ type: "weather" }]);
    expect(withWeather.state.visitors).toBeGreaterThan(plain.state.visitors);
  });
});

describe("elf levels in a run", () => {
  // an elf with 7 refills, a refill task with one tick left
  function nearlyLevel2(refills: number) {
    const start = createInitialState(1729);
    const stall = start.Stalls[0]!;
    const worker = start.Workers[0]!;
    return {
      ...start,
      Stalls: [{ ...stall, stock: 100 }],
      Workers: [{ id: worker.id, refills, level: refills >= 8 ? 2 : 1 }],
      SimTasks: [{ id: "99990000-0000-4000-8000-000000000009" as UUID, type: "refill" as const, stallId: stall.id, assignee: worker.id, ticksToFinish: 1 }],
    };
  }

  it("tells a level-up in the tick of the eighth refill, and does not keep it in the state", () => {
    const result = nextSimState(nearlyLevel2(7));
    const up = result.record.events.find((e) => e.type === "worker_level_up");
    expect(up).toMatchObject({ type: "worker_level_up", level: 2 });
    expect(result.state.Workers[0]).toMatchObject({ refills: 8, level: 2 });
    expect(result.state.SimEvents.some((e) => e.type === "worker_level_up")).toBe(false);
  });

  it("tells nothing on the ninth refill", () => {
    const result = nextSimState(nearlyLevel2(8));
    expect(result.record.events.some((e) => e.type === "worker_level_up")).toBe(false);
    expect(result.state.Workers[0]).toMatchObject({ refills: 9, level: 2 });
  });

  it("does not change how long a task takes: a level 3 and a level 1 elf finish in the same tick", () => {
    const finishTick = (level: number) => {
      const start = createInitialState(1729);
      const stall = start.Stalls[0]!;
      let state: SimState = {
        ...start,
        Stalls: [{ ...stall, stock: 1 }],
        Workers: [{ id: start.Workers[0]!.id, refills: level === 3 ? 30 : 0, level }],
      };
      for (let i = 0; i < 40; i++) {
        const r = nextSimState(state);
        if (r.record.finishedTasks.length > 0) return r.state.tick;
        state = r.state;
      }
      return -1;
    };
    expect(finishTick(3)).toBe(finishTick(1));
    expect(finishTick(1)).toBeGreaterThan(0);
  });
});
