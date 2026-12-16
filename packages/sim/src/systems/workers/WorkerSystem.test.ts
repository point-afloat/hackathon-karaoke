import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { SimContext } from "../../types/SimContext";
import type { SimState } from "../../types/simstate";
import type { SimTask } from "../../types/simtask";
import type { WorkerElf } from "../../types/Worker";
import { WorkerSystem } from "./WorkerSystem";

const A: UUID = "aaaa0000-0000-4000-8000-00000000000a";
const B: UUID = "bbbb0000-0000-4000-8000-00000000000b";
const T1: UUID = "11110000-0000-4000-8000-000000000001";
const T2: UUID = "22220000-0000-4000-8000-000000000002";
const S: UUID = "5555aaaa-0000-4000-8000-000000000005";

const task = (id: UUID, overrides: Partial<SimTask> = {}): SimTask => ({
  id,
  type: "refill",
  stallId: S,
  ticksToFinish: 3,
  ...overrides,
});

function ctx(workers: WorkerElf[], tasks: SimTask[]): SimContext {
  const state: SimState = {
    seed: 1,
    tick: 1,
    SimTasks: tasks,
    SimEvents: [],
    Stalls: [],
    visitors: 0,
    Workers: workers,
  };
  return { tick: 1, rng: () => 0.5, state };
}

describe("WorkerSystem: released workers", () => {
  const system = new WorkerSystem();

  it("removes an idle released worker in the same pass", () => {
    const result = system.makeWork(ctx([{ id: A, releasing: true }, { id: B }], []));
    expect(result.workers).toEqual([{ id: B }]);
  });

  it("keeps a busy released worker until its task finishes, then removes it in that pass", () => {
    const system2 = new WorkerSystem();
    const first = system2.makeWork(
      ctx([{ id: A, releasing: true }], [task(T1, { assignee: A, ticksToFinish: 2 })]),
    );
    // one tick left: still there, still on the task
    expect(first.workers).toEqual([{ id: A, releasing: true }]);
    expect(first.tasks).toEqual([task(T1, { assignee: A, ticksToFinish: 1 })]);
    expect(first.finished).toEqual([]);

    const second = system2.makeWork(ctx(first.workers, first.tasks));
    // the task finishes and the worker leaves in the same pass
    expect(second.finished.map((t) => t.id)).toEqual([T1]);
    expect(second.workers).toEqual([]);
    expect(second.tasks).toEqual([]);
  });

  it("does not give an open task to a released worker", () => {
    const tasks = system.assignWork([{ id: A, releasing: true }], [task(T1)]);
    expect(tasks[0]!.assignee).toBeUndefined();
  });

  it("gives the open task to another idle worker instead", () => {
    const tasks = system.assignWork([{ id: A, releasing: true }, { id: B }], [task(T1)]);
    expect(tasks[0]!.assignee).toBe(B);
  });

  it("gives an open task to a worker that has just joined", () => {
    const result = system.makeWork(ctx([{ id: B }], [task(T2)]));
    expect(result.tasks[0]!.assignee).toBe(B);
    expect(result.workers).toEqual([{ id: B, stamina: 90 }]); // the refill cost 10
  });

  it("leaves workers that were not released alone, busy or idle", () => {
    const result = system.makeWork(
      ctx([{ id: A }, { id: B }], [task(T1, { assignee: A, ticksToFinish: 3 })]),
    );
    expect(result.workers).toEqual([{ id: A }, { id: B }]);
  });
});

describe("WorkerSystem: treats", () => {
  const system = new WorkerSystem();

  it("counts double for a treated worker: 4 left, then 2, then finished", () => {
    const worker: WorkerElf = { id: A, treatUntilTick: 10 };
    const first = system.makeWork(ctx([worker], [task(T1, { assignee: A, ticksToFinish: 4 })]));
    expect(first.tasks[0]!.ticksToFinish).toBe(2);
    const second = system.makeWork(ctx([worker], first.tasks));
    expect(second.finished.map((t) => t.id)).toEqual([T1]);
  });

  it("leaves an untreated worker and a worker whose treat has ended at one per tick", () => {
    const plain = system.makeWork(ctx([{ id: A }], [task(T1, { assignee: A, ticksToFinish: 4 })]));
    expect(plain.tasks[0]!.ticksToFinish).toBe(3);
    // the context's tick is 1: a treat until tick 1 is over
    const expired = system.makeWork(ctx([{ id: A, treatUntilTick: 1 }], [task(T1, { assignee: A, ticksToFinish: 4 })]));
    expect(expired.tasks[0]!.ticksToFinish).toBe(3);
  });

  it("only speeds up the treated worker's own task", () => {
    const result = system.makeWork(
      ctx([{ id: A, treatUntilTick: 10 }, { id: B }], [task(T1, { assignee: A, ticksToFinish: 4 }), task(T2, { assignee: B, ticksToFinish: 4 })]),
    );
    expect(result.tasks.map((t) => t.ticksToFinish)).toEqual([2, 3]);
  });
});

describe("WorkerSystem: sluggish workers", () => {
  const system = new WorkerSystem();
  const left = (worker: WorkerElf) => system.makeWork(ctx([worker], [task(T1, { assignee: A, ticksToFinish: 4 })])).tasks[0]!.ticksToFinish;

  it("gets half a tick of work done while sluggish, and a full one when the effect has ended", () => {
    expect(left({ id: A, sluggishUntilTick: 10 })).toBe(3.5);
    expect(left({ id: A, sluggishUntilTick: 10, sluggishFactor: 0.25 })).toBe(3.75);
    expect(left({ id: A, sluggishUntilTick: 1 })).toBe(3); // the context's tick is 1: over
  });
  it("cancels with a treat, and only slows the sluggish worker's own task", () => {
    expect(left({ id: A, sluggishUntilTick: 10, treatUntilTick: 10 })).toBe(3);
    const result = system.makeWork(ctx([{ id: A, sluggishUntilTick: 10 }, { id: B }], [task(T1, { assignee: A, ticksToFinish: 4 }), task(T2, { assignee: B, ticksToFinish: 4 })]));
    expect(result.tasks.map((t) => t.ticksToFinish)).toEqual([3.5, 3]);
  });
});

describe("WorkerSystem: refills and levels", () => {
  const system = new WorkerSystem();
  const done = (assignee: UUID, id: UUID = T1) => task(id, { assignee, ticksToFinish: 0 });

  it("counts one refill per finished refill, for the assignee only", () => {
    const result = system.creditRefills([{ id: A }, { id: B }], [done(A)]);
    expect(result.workers).toEqual([{ id: A, refills: 1, level: 1 }, { id: B }]);
    expect(result.levelUps).toEqual([]);
  });

  it("counts several finished refills of one elf in one tick", () => {
    const result = system.creditRefills([{ id: A }], [done(A, T1), done(A, T2)]);
    expect(result.workers[0]!.refills).toBe(2);
  });

  it("levels up exactly at 8 and 25 refills and in between not at all", () => {
    expect(system.creditRefills([{ id: A, refills: 6, level: 1 }], [done(A)]).levelUps).toEqual([]); // 7
    expect(system.creditRefills([{ id: A, refills: 7, level: 1 }], [done(A)])).toMatchObject({
      workers: [{ refills: 8, level: 2 }],
      levelUps: [{ workerId: A, level: 2 }],
    });
    expect(system.creditRefills([{ id: A, refills: 8, level: 2 }], [done(A)]).levelUps).toEqual([]); // 9
    expect(system.creditRefills([{ id: A, refills: 24, level: 2 }], [done(A)]).levelUps).toEqual([{ workerId: A, level: 3 }]);
    expect(system.creditRefills([{ id: A, refills: 30, level: 3 }], [done(A)]).levelUps).toEqual([]);
  });

  it("works from the count when an old worker has no level", () => {
    expect(system.creditRefills([{ id: A, refills: 7 }], [done(A)]).levelUps).toEqual([{ workerId: A, level: 2 }]);
  });

  it("ignores finished tasks that are not refills or have no assignee", () => {
    const result = system.creditRefills([{ id: A }], [{ ...done(A), type: "other" as never }, task(T2, { ticksToFinish: 0 })]);
    expect(result.workers).toEqual([{ id: A }]);
  });

  it("credits an elf that is leaving, in the tick its last task finishes", () => {
    const state = ctx([{ id: A, releasing: true, refills: 7, level: 1 }], [task(T1, { assignee: A, ticksToFinish: 1 })]);
    const result = system.makeWork(state);
    expect(result.workers).toEqual([]); // gone
    expect(result.levelUps).toEqual([{ workerId: A, level: 2 }]); // but the goodbye is told
  });
});

describe("WorkerSystem: coins", () => {
  const system = new WorkerSystem();
  const done = (assignee: UUID, id: UUID, type: SimTask["type"]) => task(id, { type, assignee, ticksToFinish: 0 });

  it("pays the value of a finished task to the worker that did it, and no one else", () => {
    const [a, b] = system.creditCoins([{ id: A }, { id: B }], [done(A, T1, "decorate_square")]);
    expect(a).toEqual({ id: A, coins: 5 });
    expect(b).toEqual({ id: B }); // untouched: no coins field appears
  });

  it("adds to the coins a worker already has, with a value per kind", () => {
    const [a] = system.creditCoins(
      [{ id: A, coins: 10 }],
      [done(A, T1, "refill"), done(A, T2, "polish_stall")],
    );
    expect(a!.coins).toBe(10 + 1 + 3);
  });

  it("pays nobody for a task that has no assignee", () => {
    const workers: WorkerElf[] = [{ id: A }];
    expect(system.creditCoins(workers, [task(T1, { ticksToFinish: 0 })])).toEqual(workers);
  });

  it("pays in the tick the task finishes, also to a worker that is leaving", () => {
    const result = system.makeWork(
      ctx([{ id: A, releasing: true }], [task(T1, { assignee: A, ticksToFinish: 1 })]),
    );
    expect(result.finished).toHaveLength(1);
    expect(result.workers).toEqual([]); // gone after the task; the coins went with it
  });

  it("makeWork credits coins and refills together", () => {
    const result = system.makeWork(ctx([{ id: A }], [task(T1, { assignee: A, ticksToFinish: 1 })]));
    expect(result.workers).toEqual([{ id: A, refills: 1, level: 1, coins: 1 }]);
  });

  it("does not change the previous workers", () => {
    const workers: WorkerElf[] = [{ id: A }];
    const snapshot = structuredClone(workers);
    system.creditCoins(workers, [done(A, T1, "refill")]);
    expect(workers).toEqual(snapshot);
  });
});

describe("WorkerSystem: choosing a task by preferences", () => {
  const system = new WorkerSystem();
  const T3: UUID = "33330000-0000-4000-8000-000000000003";
  const refill = (id: UUID) => task(id, { type: "refill" });
  const polish = (id: UUID) => task(id, { type: "polish_stall" });
  const decorate = (id: UUID): SimTask => ({ id, type: "decorate_square", ticksToFinish: 3 }); // no stall
  const taker = (tasks: SimTask[]) => tasks.find((t) => t.assignee)?.id;

  it("takes the task its player ranks first", () => {
    const worker: WorkerElf = { id: A, preferences: { order: ["polish_stall"], refused: [] } };
    expect(taker(system.assignWork([worker], [refill(T1), polish(T2)]))).toBe(T2);
  });

  it("follows the order of the list, and puts kinds not listed after it, by value", () => {
    const worker: WorkerElf = { id: A, preferences: { order: ["refill", "polish_stall"], refused: [] } };
    expect(taker(system.assignWork([worker], [decorate(T1), polish(T2), refill(T3)]))).toBe(T3);
    expect(taker(system.assignWork([worker], [decorate(T1), polish(T2)]))).toBe(T2);
    expect(taker(system.assignWork([worker], [decorate(T1)]))).toBe(T1);
  });

  it("never takes a refused kind, and stays idle when only those are open", () => {
    const worker: WorkerElf = { id: A, preferences: { order: [], refused: ["refill"] } };
    expect(system.assignWork([worker], [refill(T1)]).some((t) => t.assignee)).toBe(false);
    expect(taker(system.assignWork([worker], [refill(T1), polish(T2)]))).toBe(T2);
  });

  it("without preferences takes the most valuable task, the oldest first among equals", () => {
    expect(taker(system.assignWork([{ id: A }], [refill(T1), decorate(T2), polish(T3)]))).toBe(T2);
    expect(taker(system.assignWork([{ id: A }], [refill(T1), refill(T2)]))).toBe(T1);
    const worker: WorkerElf = { id: A, preferences: { order: ["refill"], refused: [] } };
    expect(taker(system.assignWork([worker], [refill(T1), refill(T2)]))).toBe(T1);
  });

  it("gives each task to one worker, in the order of the workers", () => {
    const a: WorkerElf = { id: A, preferences: { order: ["polish_stall"], refused: [] } };
    const b: WorkerElf = { id: B, preferences: { order: ["polish_stall"], refused: [] } };
    const result = system.assignWork([a, b], [polish(T1), refill(T2)]);
    expect(result.find((t) => t.id === T1)!.assignee).toBe(A);
    expect(result.find((t) => t.id === T2)!.assignee).toBe(B);
  });

  it("lets a worker that refuses what is open leave it to the next one", () => {
    const picky: WorkerElf = { id: A, preferences: { order: [], refused: ["refill"] } };
    const result = system.assignWork([picky, { id: B }], [refill(T1)]);
    expect(result[0]!.assignee).toBe(B);
  });

  it("gives nothing to a worker that is busy or leaving, as before", () => {
    const busy = [task(T1, { assignee: A }), refill(T2)];
    expect(system.assignWork([{ id: A }], busy).find((t) => t.id === T2)!.assignee).toBeUndefined();
    expect(system.assignWork([{ id: A, releasing: true }], [refill(T1)])[0]!.assignee).toBeUndefined();
  });

  it("does not change the tasks it was given", () => {
    const tasks = [refill(T1), polish(T2)];
    const snapshot = structuredClone(tasks);
    system.assignWork([{ id: A }], tasks);
    expect(tasks).toEqual(snapshot);
  });

  it("makeWork hands the next open task to the preferred kind in the same tick", () => {
    const worker: WorkerElf = { id: A, preferences: { order: ["decorate_square"], refused: [] } };
    const result = system.makeWork(ctx([worker], [refill(T1), decorate(T2)]));
    expect(result.tasks.find((t) => t.id === T2)!.assignee).toBe(A);
    expect(result.tasks.find((t) => t.id === T1)!.assignee).toBeUndefined();
  });
});

describe("WorkerSystem: stamina", () => {
  const system = new WorkerSystem();
  const decorate = (id: UUID): SimTask => ({ id, type: "decorate_square", ticksToFinish: 3 });
  const polish = (id: UUID) => task(id, { type: "polish_stall" });

  it("taking a task spends its effort: 10 for a refill, 25 for a polish, 40 for a decorate", () => {
    expect(system.makeWork(ctx([{ id: A }], [task(T1)])).workers[0]!.stamina).toBe(90);
    expect(system.makeWork(ctx([{ id: A }], [polish(T1)])).workers[0]!.stamina).toBe(75);
    expect(system.makeWork(ctx([{ id: A }], [decorate(T1)])).workers[0]!.stamina).toBe(60);
  });

  it("spends the effort once, not again while the task runs", () => {
    const first = system.makeWork(ctx([{ id: A }], [decorate(T1)]));
    const second = system.makeWork(ctx(first.workers, first.tasks));
    expect(second.workers[0]!.stamina).toBe(60);
  });

  it("does not take a task it is too tired for, and takes it later", () => {
    const tired: WorkerElf = { id: A, stamina: 20 };
    expect(system.assignWork([tired], [polish(T1)])[0]!.assignee).toBeUndefined();
    expect(system.assignWork([{ id: A, stamina: 25 }], [polish(T1)])[0]!.assignee).toBe(A);
  });

  it("a tired worker takes the light task it can afford, even when it prefers the hard one", () => {
    const worker: WorkerElf = { id: A, stamina: 30, preferences: { order: ["decorate_square"], refused: [] } };
    const result = system.assignWork([worker], [decorate(T1), task(T2)]);
    expect(result.find((t) => t.id === T2)!.assignee).toBe(A);
    expect(result.find((t) => t.id === T1)!.assignee).toBeUndefined();
  });

  it("an idle worker regains 1.5 a tick, up to 100, and a worker at work regains none", () => {
    const [idle, atWork] = system.regenerate(
      [{ id: A, stamina: 50 }, { id: B, stamina: 50 }],
      [task(T1, { assignee: B })],
      1,
    );
    expect(idle!.stamina).toBe(51.5);
    expect(atWork!.stamina).toBe(50);
    expect(system.regenerate([{ id: A, stamina: 99.8 }], [], 1)[0]!.stamina).toBe(100);
  });

  it("a worker at full stamina is returned as it is, with no field added", () => {
    const full: WorkerElf[] = [{ id: A }, { id: B, stamina: 100 }];
    expect(system.regenerate(full, [], 1)).toEqual(full);
  });

  it("a treat doubles the regeneration while it lasts", () => {
    const [treated] = system.regenerate([{ id: A, stamina: 50, treatUntilTick: 10 }], [], 5);
    expect(treated!.stamina).toBe(53);
    const [over] = system.regenerate([{ id: A, stamina: 50, treatUntilTick: 5 }], [], 5);
    expect(over!.stamina).toBe(51.5);
  });

  it("after a decorate task it takes 27 idle ticks to be back at 100", () => {
    let result = system.makeWork(ctx([{ id: A }], [decorate(T1)]));
    expect(result.workers[0]!.stamina).toBe(60);
    // the task finishes; then the worker rests
    let workers = [{ id: A, stamina: 60 }] as WorkerElf[];
    let ticks = 0;
    while ((workers[0]!.stamina ?? 100) < 100 && ticks < 200) {
      workers = system.regenerate(workers, [], 1);
      ticks++;
    }
    expect(ticks).toBe(27);
    result = system.makeWork(ctx(workers, [decorate(T2)]));
    expect(result.tasks[0]!.assignee).toBe(A);
  });

  it("never goes below 0, and does not change the workers it was given", () => {
    const workers: WorkerElf[] = [{ id: A, stamina: 40 }];
    const snapshot = structuredClone(workers);
    const result = system.spendStamina(workers, [decorate(T1)], [{ ...decorate(T1), assignee: A }, { ...polish(T2), assignee: A }]);
    expect(result[0]!.stamina).toBe(0);
    expect(workers).toEqual(snapshot);
  });

  it("a worker that is leaving takes no new task, however much stamina it has", () => {
    const result = system.makeWork(ctx([{ id: A, releasing: true, stamina: 10 }], [task(T1)]));
    expect(result.tasks[0]!.assignee).toBeUndefined();
  });
});

describe("WorkerSystem: sharing the work", () => {
  const system = new WorkerSystem();

  it("the idle worker with the fewest coins takes the task, whatever its place in the list", () => {
    const result = system.assignWork([{ id: A, coins: 9 }, { id: B, coins: 2 }], [task(T1)]);
    expect(result[0]!.assignee).toBe(B);
  });

  it("with equal coins the most rested goes first", () => {
    const result = system.assignWork([{ id: A, stamina: 40 }, { id: B, stamina: 90 }], [task(T1)]);
    expect(result[0]!.assignee).toBe(B);
  });

  it("equally rested workers keep the order of the list", () => {
    expect(system.assignWork([{ id: A }, { id: B }], [task(T1)])[0]!.assignee).toBe(A);
    expect(system.assignWork([{ id: A, stamina: 70 }, { id: B, stamina: 70 }], [task(T1)])[0]!.assignee).toBe(A);
  });

  it("does not reorder the workers it was given", () => {
    const workers: WorkerElf[] = [{ id: A, stamina: 40 }, { id: B, stamina: 90 }];
    system.assignWork(workers, [task(T1)]);
    expect(workers.map((w) => w.id)).toEqual([A, B]);
  });

  it("shares the work over a long run: nobody earns less than a quarter of the most", async () => {
    const { createInitialState, nextSimState } = await import("../../loop");
    const w = (n: number): UUID => `${n}0000000-0000-4000-8000-000000000000` as UUID;
    let state: SimState = { ...createInitialState(1729), Workers: [1, 2, 3, 4].map((n): WorkerElf => ({ id: w(n) })) };
    for (let t = 0; t < 7200; t++) state = nextSimState(state).state;
    const coins = state.Workers.map((x) => x.coins ?? 0);
    expect(Math.min(...coins)).toBeGreaterThan(Math.max(...coins) / 4);
  });
});
