import { describe, expect, it } from "vitest";
import { IDLE_SPOTS, STALL_SLOTS, besideCat } from "./layout";
import type { ViewRecording, ViewState } from "./recording";
import { buildScene } from "./sceneModel";
import { tickView } from "./view";

const id = (n: number) => `${String(n).padStart(4, "0")}0000-0000-4000-8000-000000000000`;
const stall = (n: number, stock: number) => ({ id: id(n), type: "t", stock, maxStock: 100 });

function sceneOf(state: Partial<ViewState>) {
  const recording: ViewRecording = {
    schemaVersion: 1,
    seed: 1,
    initialState: { visitors: 0, Stalls: [], Workers: [], SimTasks: [], ...state },
    frames: [],
  };
  return buildScene(tickView(recording, 0));
}

describe("buildScene: stalls", () => {
  it("gives stalls slots in order with the fraction and a low flag at 20%", () => {
    const scene = sceneOf({ Stalls: [stall(1, 100), stall(2, 20), stall(3, 21)] });
    expect(scene.stalls.map((s) => s.slot)).toEqual([0, 1, 2]);
    expect(scene.stalls.map((s) => s.low)).toEqual([false, true, false]);
    expect(scene.stalls[1]!.fraction).toBe(0.2);
  });

  it("leaves five closed slots for one stall", () => {
    const scene = sceneOf({ Stalls: [stall(1, 50)] });
    expect(scene.closedSlots).toEqual([1, 2, 3, 4, 5]);
    expect(scene.hiddenStalls).toBe(0);
  });

  it("counts the stalls that did not fit", () => {
    const scene = sceneOf({ Stalls: Array.from({ length: 8 }, (_, i) => stall(i + 1, 50)) });
    expect(scene.stalls).toHaveLength(6);
    expect(scene.closedSlots).toEqual([]);
    expect(scene.hiddenStalls).toBe(2);
  });
});

describe("buildScene: visitors", () => {
  it("draws one figure per visitor up to 60", () => {
    expect(sceneOf({ visitors: 17 }).visitorFigures).toBe(17);
    expect(sceneOf({ visitors: 200 }).visitorFigures).toBe(60);
    expect(sceneOf({ visitors: 200 }).visitors).toBe(200);
    expect(sceneOf({ visitors: 0 }).visitorFigures).toBe(0);
  });
});

describe("buildScene: workers", () => {
  const stalls = [stall(1, 10), stall(2, 90)];

  it("sends a busy worker to the work point of its task's stall", () => {
    const scene = sceneOf({
      Stalls: stalls,
      Workers: [{ id: id(10) }],
      SimTasks: [{ id: id(20), type: "refill", stallId: id(2), assignee: id(10) }],
    });
    expect(scene.workers[0]!.status).toBe("busy");
    expect(scene.workers[0]!.target).toEqual(STALL_SLOTS[1]!.work);
  });

  it("sends an idle worker to an idle spot, each to its own", () => {
    const scene = sceneOf({ Stalls: stalls, Workers: [{ id: id(10) }, { id: id(11) }] });
    expect(scene.workers.map((w) => w.status)).toEqual(["idle", "idle"]);
    expect(scene.workers[0]!.target).toEqual(IDLE_SPOTS[0]);
    expect(scene.workers[1]!.target).toEqual(IDLE_SPOTS[1]);
  });

  it("flags a releasing worker and still sends it to its task's stall", () => {
    const scene = sceneOf({
      Stalls: stalls,
      Workers: [{ id: id(10), releasing: true }, { id: id(11), releasing: true }],
      SimTasks: [{ id: id(20), type: "refill", stallId: id(1), assignee: id(10) }],
    });
    expect(scene.workers.map((w) => w.status)).toEqual(["releasing", "releasing"]);
    expect(scene.workers[0]!.target).toEqual(STALL_SLOTS[0]!.work);
    expect(scene.workers[1]!.target).toEqual(IDLE_SPOTS[0]); // no task: waits at the gate
  });

  it("sends a worker on a task for a stall that is not shown to an idle spot", () => {
    const many = Array.from({ length: 8 }, (_, i) => stall(i + 1, 50));
    const scene = sceneOf({
      Stalls: many,
      Workers: [{ id: id(10) }],
      SimTasks: [{ id: id(20), type: "refill", stallId: id(8), assignee: id(10) }],
    });
    expect(scene.workers[0]!.target).toEqual(IDLE_SPOTS[0]);
  });

  it("counts the workers", () => {
    expect(sceneOf({ Workers: [{ id: id(1) }, { id: id(2) }, { id: id(3) }] }).workerCount).toBe(3);
  });
});

describe("buildScene: the choir", () => {
  it("passes the choir of the view on, and has none for an old state", () => {
    const base = { tick: 5, visitors: 3, service: 0.5, tree: undefined, stalls: [], workers: [], tasks: [], events: [], befana: undefined, stripes: undefined };
    const choir = { id: "c1", startTick: 1, endTick: 41 };
    expect(buildScene({ ...base, choir }).choir).toEqual(choir);
    expect(buildScene({ ...base, choir: undefined }).choir).toBeUndefined();
  });
});

describe("buildScene: cozy flags", () => {
  it("passes the boosted and treated flags through", () => {
    const view = {
      tick: 5,
      visitors: 3,
      service: 0.5,
      tree: undefined,
      stripes: undefined,
      befana: undefined,
      choir: undefined,
      stalls: [{ id: "s1", shortId: "s1", stock: 5, max: 10, fraction: 0.5, boosted: true }],
      workers: [{ id: "w1", shortId: "w1", status: "idle" as const, treated: true, level: 3, coins: 0 }],
      tasks: [],
      events: [],
    };
    const scene = buildScene(view);
    expect(scene.stalls[0]!.boosted).toBe(true);
    expect(scene.workers[0]!.treated).toBe(true);
    expect(scene.workers[0]!.level).toBe(3);
    expect(scene.service).toBe(0.5);
  });
});

describe("buildScene: elves that love cats", () => {
  type W = NonNullable<ViewState["Workers"]>[number];
  const lover = (n: number, order: string[] = ["pet_cat", "refill"]): W => ({ id: id(n), preferences: { order } });
  const cats = new Map([["white", { x: 200, y: 110 }], ["black", { x: 100, y: 125 }]]);
  const scene = (workers: W[], SimTasks: ViewState["SimTasks"] = []) => {
    const recording: ViewRecording = { schemaVersion: 1, seed: 1, initialState: { visitors: 0, Stalls: [], Workers: workers, SimTasks }, frames: [] };
    return buildScene(tickView(recording, 0), cats);
  };
  const besideOne = (t: { x: number; y: number }) => [...cats.values()].some((c) => Math.hypot(t.x - besideCat(c).x, t.y - besideCat(c).y) < 0.01);

  it("follows a cat when it has no task, whichever cat the elf picks", () => {
    const targets = [1, 2, 3, 4, 5, 6].map((n) => scene([lover(n)]).workers[0]!.target);
    for (const t of targets) expect(besideOne(t)).toBe(true);
    expect(new Set(targets.map((t) => `${t.x},${t.y}`)).size).toBe(2); // both cats have a friend
  });

  it("follows the same cat as the cat walks on", () => {
    const before = scene([lover(1)]).workers[0]!.target;
    cats.set("white", { x: 150, y: 120 });
    cats.set("black", { x: 90, y: 100 });
    const after = scene([lover(1)]).workers[0]!.target;
    expect(after).not.toEqual(before);
    cats.set("white", { x: 200, y: 110 });
    cats.set("black", { x: 100, y: 125 });
  });

  it("does not follow cats when petting is not its first wish, or it is leaving", () => {
    expect(scene([lover(1, ["refill", "pet_cat"])]).workers[0]!.target).toEqual(IDLE_SPOTS[0]);
    expect(scene([{ id: id(1), preferences: { order: [] } }]).workers[0]!.target).toEqual(IDLE_SPOTS[0]);
    expect(scene([{ id: id(1) }]).workers[0]!.target).toEqual(IDLE_SPOTS[0]);
    expect(scene([{ ...lover(1), releasing: true }]).workers[0]!.target).toEqual(IDLE_SPOTS[0]);
  });

  it("goes to its task first when it has one, and keeps no idle spot for the lovers", () => {
    const refill = { id: id(8), type: "refill", stallId: id(50), assignee: id(1) };
    const stalls = [{ id: id(50), type: "t", stock: 10, maxStock: 100 }];
    const recording: ViewRecording = { schemaVersion: 1, seed: 1, initialState: { visitors: 0, Stalls: stalls, Workers: [lover(1), lover(2), { id: id(3) }], SimTasks: [refill] }, frames: [] };
    const [a, b, c] = buildScene(tickView(recording, 0), cats).workers;
    expect(a!.target).toEqual(STALL_SLOTS[0]!.work);
    expect(besideOne(b!.target)).toBe(true);
    expect(c!.target).toEqual(IDLE_SPOTS[0]);
  });
});
