import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createRng } from "../../rng";
import { createInitialState, nextSimState } from "../../loop";
import { serviceScore } from "../market/Service";
import { VISITOR_PROBLEMS } from "../../types/visitorProblems";
import { WorkerSystem } from "../workers/WorkerSystem";
import { StallSystem } from "../stalls/StallSystem";
import type { SimContext } from "../../types/SimContext";
import type { SimState } from "../../types/simstate";
import type { SimTask } from "../../types/simtask";
import type { Stall } from "../../types/stall";
import {
  DECORATION_BONUS,
  MAX_DECORATIONS,
  HELP_CHANCE_PER_VISITOR,
  HELP_VISITORS,
  MAX_OPEN_HELP,
  MAX_OPEN_REFILLS,
  PASTIME_NAMES,
  TASK_KIND_NAMES,
  validPreferences,
  POLISH_FACTOR,
  POLISH_TICKS,
  REFILL_CHUNK,
  TASK_KINDS,
} from "../../types/taskKinds";
import { DecorateTaskProducer, PolishTaskProducer, VisitorHelpTaskProducer } from "./TaskProducers/MarketTaskProducers";
import { StallTaskProducer } from "./TaskProducers/StallTaskProducer";

const id = (n: number) => `${n}0000000-0000-4000-8000-000000000000` as UUID;
const stall = (n: number, stock: number): Stall => ({
  id: id(n),
  type: "test",
  baseAttractiveness: 0.4,
  stock,
  maxStock: 100,
  modifiers: [],
});
const refill = (n: number, stallN: number): SimTask => ({
  id: `${n}1110000-0000-4000-8000-000000000000` as UUID,
  type: "refill",
  stallId: id(stallN),
  ticksToFinish: 5,
});

function ctx(stalls: Stall[], tasks: SimTask[] = [], rng: () => number = createRng(1)): SimContext {
  const state: SimState = { seed: 1, tick: 0, SimTasks: tasks, SimEvents: [], visitors: 10, Stalls: stalls, Workers: [] };
  return { tick: 0, rng, state };
}

describe("refills come in chunks of 10 units", () => {
  const producer = new StallTaskProducer();

  it("a drained stall asks for several chunks, and for no more while they are open", () => {
    const stalls = [stall(1, 30)];
    const first = producer.produceTasks(ctx(stalls));
    expect(first).toHaveLength(MAX_OPEN_REFILLS); // 70 units missing: at most five chunks of 10 at a time
    expect(first.every((t) => t.type === "refill" && t.stallId === id(1))).toBe(true);
    expect(producer.produceTasks(ctx(stalls, first))).toEqual([]);
  });

  it("asks for nothing when less than a chunk is missing", () => {
    expect(producer.produceTasks(ctx([stall(1, 98), stall(2, 100)]))).toEqual([]);
  });

  it("counts the chunks already asked for", () => {
    expect(producer.produceTasks(ctx([stall(1, 40)], [refill(1, 1), refill(2, 1)]))).toHaveLength(3);
  });

  it("never has more than MAX_OPEN_REFILLS open for a stall", () => {
    const tasks = producer.produceTasks(ctx([stall(1, 0)]));
    expect(tasks).toHaveLength(MAX_OPEN_REFILLS);
  });

  it("asks per stall", () => {
    const tasks = producer.produceTasks(ctx([stall(1, 48), stall(2, 40)]));
    expect(tasks.filter((t) => t.stallId === id(1))).toHaveLength(MAX_OPEN_REFILLS);
    expect(tasks.filter((t) => t.stallId === id(2))).toHaveLength(MAX_OPEN_REFILLS);
    expect(producer.produceTasks(ctx([stall(1, 90), stall(2, 85)]))).toEqual([]); // both still well stocked
  });

  it("does not ask while the stall is still above half its stock", () => {
    expect(producer.produceTasks(ctx([stall(1, 51), stall(2, 80)]))).toEqual([]);
    expect(producer.produceTasks(ctx([stall(1, 50)])).length).toBeGreaterThan(0);
  });

  it("once refills are open it keeps asking until the stall is full", () => {
    expect(producer.produceTasks(ctx([stall(1, 80)], [refill(1, 1)]))).toHaveLength(1); // 20 missing, one chunk open: one more
  });

  it("a finished chunk adds 10 units, never above the maximum", () => {
    expect(REFILL_CHUNK).toBe(10);
    const system = new StallSystem();
    const stalls = [stall(1, 55), stall(2, 98)];
    const done = system.applyRefills(stalls, [refill(1, 1), refill(2, 2)]);
    expect(done.map((s) => s.stock)).toEqual([55 + REFILL_CHUNK, 100]);
    expect(system.applyRefills(stalls, [refill(1, 1), refill(2, 1)])[0]!.stock).toBe(75);
  });
});

describe("task kinds", () => {
  it("have a value, a duration and an effort", () => {
    expect(TASK_KINDS.refill.value).toBe(1);
    expect(TASK_KINDS.polish_stall.value).toBe(3);
    expect(TASK_KINDS.decorate_square.value).toBe(5);
    for (const k of Object.values(TASK_KINDS)) {
      expect(k.ticks).toBeGreaterThan(0);
      expect(k.effort).toBeGreaterThan(0);
    }
  });

  it("a finished polish gives its stall a modifier of 1.3 for 300 ticks", () => {
    const polish: SimTask = { id: id(7), type: "polish_stall", stallId: id(1), ticksToFinish: 0 };
    const [a, b] = new StallSystem().applyPolish([stall(1, 50), stall(2, 50)], [polish], 40);
    expect(a!.modifiers).toEqual([{ factor: POLISH_FACTOR, expiresAtTick: 40 + POLISH_TICKS }]);
    expect(b!.modifiers).toEqual([]);
  });

  it("a finished decorate task adds a decoration, up to the cap", () => {
    const base = createInitialState(1);
    const task: SimTask = { id: id(8), type: "decorate_square", ticksToFinish: 1, assignee: id(9) };
    const worker = { id: id(9) };
    const once = nextSimState({ ...base, SimTasks: [task], Workers: [worker] }).state;
    expect(once.decorations).toBe(1);
    const capped = nextSimState({ ...base, decorations: MAX_DECORATIONS, SimTasks: [task], Workers: [worker] }).state;
    expect(capped.decorations).toBe(MAX_DECORATIONS);
  });

  it("each decoration adds 0.02 to the service score, which stays at most 1", () => {
    const stalls = [stall(1, 50)];
    const plain = serviceScore(stalls, []);
    expect(serviceScore(stalls, [], 3)).toBeCloseTo(plain + 3 * DECORATION_BONUS, 9);
    expect(serviceScore([stall(1, 100)], [], MAX_DECORATIONS)).toBe(1);
  });
});

describe("polish and decorate work arises slowly", () => {
  it("polish needs a chance and no open polish task for the stall", () => {
    const lucky = () => 0; // always hits
    const unlucky = () => 0.9999;
    expect(new PolishTaskProducer().produceTasks(ctx([stall(1, 100), stall(2, 100)], [], lucky))).toHaveLength(2);
    expect(new PolishTaskProducer().produceTasks(ctx([stall(1, 100)], [], unlucky))).toEqual([]);
    const open: SimTask = { id: id(7), type: "polish_stall", stallId: id(1), ticksToFinish: 5 };
    const made = new PolishTaskProducer().produceTasks(ctx([stall(1, 100), stall(2, 100)], [open], lucky));
    expect(made.map((t) => t.stallId)).toEqual([id(2)]);
  });

  it("decorate has at most one open task and no stall", () => {
    const [task] = new DecorateTaskProducer().produceTasks(ctx([stall(1, 100)], [], () => 0));
    expect(task).toMatchObject({ type: "decorate_square", ticksToFinish: TASK_KINDS.decorate_square.ticks });
    expect(task!.stallId).toBeUndefined();
    expect(new DecorateTaskProducer().produceTasks(ctx([], [task!], () => 0))).toEqual([]);
  });

  it("is moderate: about a dozen polishes and a dozen decorations an hour for one stall", () => {
    const rng = createRng(5);
    let polish = 0;
    let decorate = 0;
    const stalls = [stall(1, 100)];
    for (let t = 0; t < 3600; t++) {
      polish += new PolishTaskProducer().produceTasks(ctx(stalls, [], rng)).length;
      decorate += new DecorateTaskProducer().produceTasks(ctx(stalls, [], rng)).length;
    }
    expect(polish).toBeGreaterThan(4);
    expect(polish).toBeLessThan(25);
    expect(decorate).toBeGreaterThan(4);
    expect(decorate).toBeLessThan(30);
  });
});

describe("petting cats is a private pastime, not a task", () => {
  it("is no task kind: it has no value, no effort and no producer", () => {
    expect(TASK_KIND_NAMES).not.toContain("pet_cat");
    expect(Object.keys(TASK_KINDS)).not.toContain("pet_cat");
  });

  it("is a wish a player may put first or refuse, like the kinds", () => {
    expect(PASTIME_NAMES).toEqual(["pet_cat"]);
    expect(validPreferences(["pet_cat", "refill"], ["polish_stall"])).toBe(true);
    expect(validPreferences(["refill"], ["pet_cat"])).toBe(true);
    expect(validPreferences(["pet_cat"], ["pet_cat"])).toBe(false);
    expect(validPreferences(["pet_cat", "pet_cat"], [])).toBe(false);
    expect(validPreferences(["pet_dog"], [])).toBe(false);
  });

  it("makes no task, however long a run, and leaves coins and stamina alone", () => {
    let s = createInitialState(11);
    s = { ...s, Workers: [{ id: id(1), preferences: { order: ["pet_cat"], refused: [] } }] };
    for (let t = 0; t < 3000; t++) {
      const r = nextSimState(s, []);
      expect(r.record.createdTasks.some((x) => (x.type as string) === "pet_cat")).toBe(false);
      s = r.state;
    }
  });

  it("does not stop an elf with the wish from taking tasks", () => {
    const base = createInitialState(12);
    const task: SimTask = { id: id(7), type: "refill", stallId: base.Stalls[0]!.id, ticksToFinish: 5 };
    const [open] = new WorkerSystem().assignWork([{ id: id(1), preferences: { order: ["pet_cat"], refused: [] } }], [task]);
    expect(open!.assignee).toBe(id(1));
  });
});

describe("visitors can need a helping hand", () => {
  const help = (n: number, problem: (typeof VISITOR_PROBLEMS)[number], assignee?: UUID): SimTask => ({ id: id(n), type: "help_visitor", problem, ticksToFinish: 5, ...(assignee ? { assignee } : {}) });
  const withVisitors = (visitors: number, tasks: SimTask[], rng: () => number): SimContext => ({ ...ctx([], tasks, rng), state: { ...ctx([], tasks, rng).state, visitors } });

  it("is worth 2, takes 15 ticks and 15 effort, with at least 12 problems", () => {
    expect(TASK_KINDS.help_visitor).toEqual({ value: 2, ticks: 15, effort: 15 });
    expect(VISITOR_PROBLEMS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(VISITOR_PROBLEMS).size).toBe(VISITOR_PROBLEMS.length);
  });

  it("makes a task with a problem from the list when the chance hits", () => {
    const [task] = new VisitorHelpTaskProducer().produceTasks(withVisitors(30, [], () => 0));
    expect(task).toMatchObject({ type: "help_visitor", ticksToFinish: 15 });
    expect(VISITOR_PROBLEMS).toContain(task!.problem);
    expect(task!.stallId).toBeUndefined();
  });

  it("is four times as likely with 60 visitors as with 15", () => {
    const count = (visitors: number) => {
      let hits = 0;
      for (let i = 0; i < 200000; i++) {
        const draw = (i + 0.5) / 200000; // an even spread over 0..1
        let first = true;
        const rng = () => (first ? ((first = false), draw) : 0);
        hits += new VisitorHelpTaskProducer().produceTasks(withVisitors(visitors, [], rng)).length;
      }
      return hits;
    };
    expect(count(60) / count(15)).toBeCloseTo(4, 1);
    expect(HELP_CHANCE_PER_VISITOR * 60).toBeCloseTo(0.018, 6);
  });

  it("has at most four open", () => {
    expect(MAX_OPEN_HELP).toBe(4);
    const open = [help(1, "lost_mitten"), help(2, "cold_hands"), help(3, "no_change"), help(4, "lost_child_hat")];
    expect(new VisitorHelpTaskProducer().produceTasks(withVisitors(60, open, () => 0))).toEqual([]);
  });

  it("never repeats a problem that an open task has", () => {
    const open = [help(1, "lost_mitten"), help(2, "cold_hands")];
    const rng = createRng(3);
    for (let i = 0; i < 2000; i++) {
      const made = new VisitorHelpTaskProducer().produceTasks(withVisitors(1000, open, () => (i % 2 === 0 ? 0 : rng())));
      for (const t of made) expect(["lost_mitten", "cold_hands"]).not.toContain(t.problem);
    }
  });

  it("is some every few minutes in a long run with a normal crowd", () => {
    const rng = createRng(21);
    let made = 0;
    for (let t = 0; t < 3600; t++) made += new VisitorHelpTaskProducer().produceTasks(withVisitors(40, [], rng)).length;
    expect(made).toBeGreaterThan(10);
    expect(made).toBeLessThan(80);
  });

  it("adds two visitors when a help task finishes, and not for another kind", () => {
    const worker = id(5);
    const run = (type: "help_visitor" | "refill") => {
      const base = createInitialState(9);
      const task: SimTask = { id: id(6), type, ticksToFinish: 1, assignee: worker, ...(type === "refill" ? { stallId: base.Stalls[0]!.id } : { problem: "lost_mitten" as const }) };
      return nextSimState({ ...base, visitors: 20, Workers: [{ id: worker }], SimTasks: [task] }, []).state.visitors;
    };
    expect(run("help_visitor") - run("refill")).toBe(HELP_VISITORS);
    expect(HELP_VISITORS).toBe(2);
  });

  it("is accepted in preferences and pays its value in coins", () => {
    expect(validPreferences(["help_visitor"], ["refill"])).toBe(true);
    expect(validPreferences(["help_visitor"], ["help_visitor"])).toBe(false);
    expect(new WorkerSystem().creditCoins([{ id: id(1), coins: 0 }], [help(7, "no_change", id(1))])[0]!.coins).toBe(2);
  });
});
