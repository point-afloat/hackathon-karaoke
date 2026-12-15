import { describe, expect, it } from "vitest";
import type { ViewRecording, ViewState } from "./recording";
import { nextPosition, stockText, tickView } from "./view";

const W1 = "aaaa0000-0000-4000-8000-00000000000a";
const W2 = "bbbb0000-0000-4000-8000-00000000000b";
const W3 = "cccc0000-0000-4000-8000-00000000000c";
const S = "5555aaaa-0000-4000-8000-000000000005";
const T = "11110000-0000-4000-8000-000000000001";

const initial: ViewState = {
  visitors: 10,
  Stalls: [{ id: S, type: "test", stock: 100, maxStock: 100 }],
  Workers: [{ id: W1 }],
  SimTasks: [],
};

const STALL_OF_TASK = S;
const later: ViewState = {
  visitors: 12,
  Stalls: [{ id: S, type: "test", stock: 25, maxStock: 100 }],
  Workers: [{ id: W1 }, { id: W2 }, { id: W3, releasing: true }],
  SimTasks: [
    { id: T, type: "refill", stallId: STALL_OF_TASK, assignee: W1 },
    { id: "22220000-0000-4000-8000-000000000002", type: "refill", assignee: W3 },
  ],
};

const recording: ViewRecording = {
  schemaVersion: 1,
  seed: 1,
  initialState: initial,
  frames: [
    {
      tick: 1,
      state: later,
      events: [
        { id: "4f2a0000-0000-4000-8000-000000000009", type: "visitor_change", delta: 2 },
        { id: "4f2b0000-0000-4000-8000-000000000010", type: "worker_join", workerId: W2 },
      ],
    },
  ],
};

describe("tickView", () => {
  it("shows position 0 as the initial state with no events", () => {
    const view = tickView(recording, 0);
    expect(view.tick).toBe(0);
    expect(view.visitors).toBe(10);
    expect(view.events).toEqual([]);
    expect(view.workers).toEqual([{ id: W1, shortId: "aaaa", status: "idle", treated: false, level: 1, coins: 0, wears: [], hints: 0, bought: {}, sluggish: false, catLover: false }]);
  });

  it("shows the start tick of a live feed at position 0", () => {
    expect(tickView({ ...recording, startTick: 42 }, 0).tick).toBe(42);
    expect(tickView({ ...recording, startTick: 42 }, 1).tick).toBe(1);
  });

  it("gives the stock bar its fraction", () => {
    const [stall] = tickView(recording, 1).stalls;
    expect(stall).toMatchObject({ shortId: "5555", stock: 25, max: 100, fraction: 0.25 });
  });

  it("shows busy, idle and releasing workers", () => {
    const status = Object.fromEntries(tickView(recording, 1).workers.map((w) => [w.shortId, w.status]));
    expect(status).toEqual({ aaaa: "busy", bbbb: "idle", cccc: "releasing" });
  });

  it("lists tasks with their assignee, including that of a releasing worker", () => {
    const tasks = tickView(recording, 1).tasks;
    expect(tasks.map((t) => t.assignee)).toEqual([W1, W3]);
  });

  it("carries the stall id of a task", () => {
    const tasks = tickView(recording, 1).tasks;
    expect(tasks[0]!.stallId).toBe(S);
    expect(tasks[1]!.stallId).toBeUndefined();
  });

  it("lists the events of the tick as short lines", () => {
    expect(tickView(recording, 1).events).toEqual([
      "visitor_change 4f2a +2",
      "worker_join 4f2b worker bbbb",
    ]);
  });

  it("uses the frame's tick number", () => {
    expect(tickView(recording, 1).tick).toBe(1);
  });

  it("keeps the fraction between 0 and 1 and handles a stall with no maximum", () => {
    const odd: ViewRecording = {
      ...recording,
      initialState: {
        ...initial,
        Stalls: [
          { id: S, type: "t", stock: 150, maxStock: 100 },
          { id: W2, type: "t", stock: 1, maxStock: 0 },
        ],
      },
    };
    expect(tickView(odd, 0).stalls.map((s) => s.fraction)).toEqual([1, 0]);
  });

  it("rejects a position outside the recording", () => {
    expect(() => tickView(recording, 2)).toThrow(RangeError);
    expect(() => tickView(recording, -1)).toThrow(RangeError);
  });
});

describe("nextPosition", () => {
  it("moves one step forward", () => {
    expect(nextPosition(3, 20)).toBe(4);
  });

  it("stays at the last position", () => {
    expect(nextPosition(20, 20)).toBe(20);
  });

  it("plays from 18 to 20 and stops there", () => {
    let position = 18;
    const seen = [position];
    while (position < 20) {
      position = nextPosition(position, 20);
      seen.push(position);
    }
    expect(seen).toEqual([18, 19, 20]);
    expect(nextPosition(position, 20)).toBe(20);
  });
});

describe("tickView: boosted stalls and treated elves", () => {
  const state: ViewState = {
    visitors: 5,
    Stalls: [
      { id: S, type: "test", stock: 50, maxStock: 100, modifiers: [{ factor: 2, expiresAtTick: 10 }] },
      { id: "6666aaaa-0000-4000-8000-000000000006", type: "test", stock: 50, maxStock: 100, modifiers: [{ factor: 0.5, expiresAtTick: 10 }] },
    ],
    Workers: [{ id: W1, treatUntilTick: 10 }, { id: W2 }],
    SimTasks: [],
  };
  const at = (tick: number): ViewRecording => ({
    schemaVersion: 1,
    seed: 1,
    initialState: state,
    frames: [{ tick, state, events: [] }],
  });

  it("flags only a modifier above 1 that is still active, and only a treat that is still active", () => {
    const view = tickView(at(9), 1);
    expect(view.stalls.map((s) => s.boosted)).toEqual([true, false]);
    expect(view.workers.map((w) => w.treated)).toEqual([true, false]);
  });

  it("clears them from the tick the modifier or treat expires, so scrubbing back shows what was true then", () => {
    const view = tickView(at(10), 1);
    expect(view.stalls.map((s) => s.boosted)).toEqual([false, false]);
    expect(view.workers.map((w) => w.treated)).toEqual([false, false]);
  });
});

describe("tickView: levels", () => {
  it("gives the elf's level, and level 1 when the recording has none", () => {
    const state: ViewState = { visitors: 1, Stalls: [], Workers: [{ id: W1, level: 3 }, { id: W2 }], SimTasks: [] };
    const view = tickView({ schemaVersion: 1, seed: 1, initialState: state, frames: [] }, 0);
    expect(view.workers.map((w) => w.level)).toEqual([3, 1]);
  });
});

describe("tickView: service", () => {
  it("gives the service of the state, and nothing when the recording has none", () => {
    const withIt: ViewState = { visitors: 1, service: 0.8, Stalls: [], Workers: [], SimTasks: [] };
    const without: ViewState = { visitors: 1, Stalls: [], Workers: [], SimTasks: [] };
    expect(tickView({ schemaVersion: 1, seed: 1, initialState: withIt, frames: [] }, 0).service).toBe(0.8);
    expect(tickView({ schemaVersion: 1, seed: 1, initialState: without, frames: [] }, 0).service).toBeUndefined();
  });
});

describe("stockText", () => {
  it("shows whole numbers only", () => {
    expect(stockText({ stock: 37.58234729, max: 100 })).toBe("37/100");
    expect(stockText({ stock: 0.4, max: 100.0000001 })).toBe("0/100");
    expect(stockText({ stock: 100, max: 100 })).toBe("100/100");
  });
});

describe("tickView: the choir", () => {
  const choir = { id: "cccc0000-0000-4000-8000-0000000000c1", startTick: 1, endTick: 41 };
  const withChoir: ViewRecording = { ...recording, frames: [{ ...recording.frames[0]!, state: { ...recording.frames[0]!.state, choir } }, ...recording.frames.slice(1)] };

  it("is the choir of the frame, and missing in the initial state and in older days", () => {
    expect(tickView(withChoir, 1).choir).toEqual(choir);
    expect(tickView(withChoir, 0).choir).toBeUndefined();
    expect(tickView(recording, 1).choir).toBeUndefined();
  });
});

describe("a street musician in the view", () => {
  it("reaches the scene as the end of the boost", async () => {
    const { buildScene } = await import("./sceneModel");
    const withBoost: ViewRecording = {
      ...recording,
      frames: recording.frames.map((f) => ({
        ...f,
        state: { ...f.state, Stalls: [{ id: S, type: "test", stock: 100, maxStock: 100, modifiers: [{ factor: 2, expiresAtTick: 500, reason: "street_musician" }] }] },
      })),
    } as ViewRecording;
    const view = tickView(withBoost, 1);
    expect(view.stalls[0]!.musicianUntil).toBe(500);
    expect(buildScene(view).stalls[0]!.musicianUntil).toBe(500);
  });
});

describe("the opening in the view", () => {
  const rec = (state: ViewState): ViewRecording => ({ schemaVersion: 1, seed: 1, initialState: state, frames: [] } as unknown as ViewRecording);
  it("carries the market record and a visit with no end, and leaves them out for an old day", () => {
    const waiting = tickView(rec({ ...initial, market: { open: false, started: false }, befana: { id: "x", startTick: 3 } }), 0);
    expect(waiting.market).toEqual({ open: false, started: false });
    expect(waiting.befana).toEqual({ id: "x", startTick: 3 });
    expect("market" in tickView(rec(initial), 0)).toBe(false);
  });
});

describe("tickView: what elves wear and sluggish ones", () => {
  const rec = (workers: unknown[], tick = 5) => ({ initialState: { tick, Stalls: [], Workers: workers, SimTasks: [], visitors: 0 }, frames: [] }) as never;

  it("carries the cosmetics, the count bought and whether the elf is sluggish at this tick", () => {
    const view = tickView(rec([{ id: W1, wears: ["red_scarf", 3, "green_hat"], bought: { red_scarf: 1 }, sluggishUntilTick: 9 }, { id: "bbbb0000", sluggishUntilTick: 0 }]), 0);
    expect(view.workers.map((w) => w.wears)).toEqual([["red_scarf", "green_hat"], []]);
    expect(view.workers[0]!.bought).toEqual({ red_scarf: 1 });
    expect(view.workers.map((w) => w.sluggish)).toEqual([true, false]); // an effect that has ended is over
  });

  it("shows an older day, without the fields, as nothing worn and not sluggish", () => {
    const view = tickView(rec([{ id: W1 }]), 0);
    expect(view.workers[0]).toMatchObject({ wears: [], bought: {}, sluggish: false });
  });
});

describe("tickView: hints bought", () => {
  it("carries how many hints an elf has bought (the text is never in a frame), and 0 for an older day", () => {
    const rec = (workers: unknown[]) => ({ initialState: { tick: 1, Stalls: [], Workers: workers, SimTasks: [], visitors: 0 }, frames: [] }) as never;
    expect(tickView(rec([{ id: W1, hints: 2 }, { id: "bbbb0000" }, { id: "cccc0000", hints: "x" }]), 0).workers.map((w) => w.hints)).toEqual([2, 0, 0]);
  });
});
