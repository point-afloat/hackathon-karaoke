import { describe, expect, it } from "vitest";
import { VISITOR_PROBLEMS } from "../../../packages/sim/src/types/visitorProblems";
import { PROBLEM_TEXT, messagesUpTo, narrate, helpLines } from "./narrate";
import type { ViewEvent, ViewFrame, ViewRecording, ViewState } from "./recording";

const W = "5c260000-0000-4000-8000-000000000001";
const state: ViewState = { visitors: 0, Stalls: [], Workers: [], SimTasks: [] };
const visitors = (delta: number): ViewEvent => ({ id: "e", type: "visitor_change", delta });
const frame = (tick: number, events: ViewEvent[]): ViewFrame => ({ tick, state, events });

describe("narrate", () => {
  it("says a crowd arrives with its size", () => {
    expect(narrate(visitors(5))).toBe("A crowd of 5 visitors arrives");
    expect(narrate(visitors(1))).toBe("A visitor arrives");
  });

  it("says visitors head home with their number", () => {
    expect(narrate(visitors(-3))).toBe("3 visitors head home");
    expect(narrate(visitors(-1))).toBe("A visitor heads home");
  });

  it("says nothing for a change of zero", () => {
    expect(narrate(visitors(0))).toBeUndefined();
  });

  it("names the worker by short id on join and release", () => {
    expect(narrate({ id: "e", type: "worker_join", workerId: W })).toBe("Elf 5c26 joined the market");
    expect(narrate({ id: "e", type: "worker_release", workerId: W })).toBe(
      "Elf 5c26 leaves after finishing their task",
    );
  });

  it("says nothing for an unknown event or one without its fields", () => {
    expect(narrate({ id: "e", type: "meteor" })).toBeUndefined();
    expect(narrate({ id: "e", type: "worker_join" })).toBeUndefined();
  });
});

describe("messagesUpTo", () => {
  const recording: ViewRecording = {
    schemaVersion: 1,
    seed: 1,
    initialState: state,
    frames: [
      frame(1, [visitors(2)]),
      frame(2, []),
      frame(3, [{ id: "e", type: "worker_join", workerId: W }]),
      frame(4, [visitors(-1), visitors(0), visitors(4)]),
      frame(5, [{ id: "e", type: "worker_release", workerId: W }]),
    ],
  };

  it("gives the last 3 messages up to the position, oldest first", () => {
    expect(messagesUpTo(recording, 5, 3)).toEqual([
      "A visitor heads home",
      "A crowd of 4 visitors arrives",
      "Elf 5c26 leaves after finishing their task",
    ]);
  });

  it("shows the earlier messages when scrubbed back", () => {
    expect(messagesUpTo(recording, 3, 3)).toEqual([
      "A crowd of 2 visitors arrives",
      "Elf 5c26 joined the market",
    ]);
  });

  it("gives nothing at position 0 and handles a position past the end", () => {
    expect(messagesUpTo(recording, 0, 3)).toEqual([]);
    expect(messagesUpTo(recording, 99, 1)).toEqual(["Elf 5c26 leaves after finishing their task"]);
  });
});

describe("narrate: task_create", () => {
  it("says a refill job is posted for the stall", () => {
    expect(narrate({ id: "e", type: "task_create", stallId: "076a0000-0000-4000-8000-000000000001" })).toBe(
      "A refill job is posted for stall 076a",
    );
    expect(narrate({ id: "e", type: "task_create" })).toBeUndefined();
  });
});

describe("narrate: the market opening", () => {
  it("says that the market opens, and why a stall opens", () => {
    expect(narrate({ id: "e", type: "market_open" })).toBe("The market opens! Time to dress your elves");
    expect(narrate({ id: "e", type: "stall_add", reason: "market_open" })).toBe("The first stall opens its shutters");
    expect(narrate({ id: "e", type: "stall_add", reason: "activity" })).toBe("A busy team has done it again: another stall opens");
  });
  it("keeps the words for a stall added by hand", () => {
    expect(narrate({ id: "e", type: "stall_add", stock: 10 })).toBe("A new stall opens, nearly out of stock");
  });
});

describe("narrate: stall_add", () => {
  it("says a stall opens, and when it starts nearly empty", () => {
    expect(narrate({ id: "e", type: "stall_add" })).toBe("A new stall opens");
    expect(narrate({ id: "e", type: "stall_add", stock: 100 })).toBe("A new stall opens");
    expect(narrate({ id: "e", type: "stall_add", stock: 10 })).toBe("A new stall opens, nearly out of stock");
  });
});

describe("narrate: choir", () => {
  it("tells that a choir comes", () => {
    expect(narrate({ id: "e", type: "choir", delta: 4 })).toContain("choir");
  });
});

describe("narrate: cozy events", () => {
  const S = "076a0000-0000-4000-8000-000000000001";
  it("tells each boost reason, naming the stall", () => {
    for (const reason of ["cat_in_window", "street_musician", "featured_in_paper", "choir_nearby"]) {
      const line = narrate({ id: "e", type: "stall_boost", stallId: S, reason });
      expect(line).toContain("076a");
    }
    expect(narrate({ id: "e", type: "stall_boost", stallId: S, reason: "cat_in_window" })).toContain("cat");
  });

  it("tells each weather kind", () => {
    expect(narrate({ id: "e", type: "weather", kind: "soft_snow" })).toContain("snow");
    expect(narrate({ id: "e", type: "weather", kind: "starry_sky" })).toContain("stars");
    expect(narrate({ id: "e", type: "weather", kind: "gingerbread_breeze" })).toContain("gingerbread");
  });

  it("tells each treat, naming the elf", () => {
    for (const reason of ["hot_cocoa", "gingerbread", "knitted_scarf"]) {
      expect(narrate({ id: "e", type: "worker_treat", workerId: S, reason })).toContain("076a");
    }
  });

  it("says nothing for an event with missing or unknown details", () => {
    expect(narrate({ id: "e", type: "stall_boost" })).toBeUndefined();
    expect(narrate({ id: "e", type: "stall_boost", stallId: S, reason: "other" })).toBeUndefined();
    expect(narrate({ id: "e", type: "weather" })).toBeUndefined();
    expect(narrate({ id: "e", type: "weather", kind: "other" })).toBeUndefined();
    expect(narrate({ id: "e", type: "worker_treat", workerId: S })).toBeUndefined();
  });
});

describe("narrate: worker_level_up", () => {
  const W = "5c260000-0000-4000-8000-000000000001";
  it("says which elf reached which level", () => {
    expect(narrate({ id: "e", type: "worker_level_up", workerId: W, level: 2 })).toBe("Elf 5c26 reached level 2!");
    expect(narrate({ id: "e", type: "worker_level_up", workerId: W, level: 3 })).toBe("Elf 5c26 reached level 3!");
  });
  it("says nothing without the elf or the level", () => {
    expect(narrate({ id: "e", type: "worker_level_up", level: 2 })).toBeUndefined();
    expect(narrate({ id: "e", type: "worker_level_up", workerId: W })).toBeUndefined();
  });
});


describe("visitors in need in words", () => {
  const withTasks = (SimTasks: ViewState["SimTasks"]): ViewState => ({ ...state, SimTasks });
  const open = { id: "h1", type: "help_visitor", problem: "lost_mitten" };

  it("posts a known problem when its task turns up and says who solved it when it is gone", () => {
    expect(helpLines(withTasks([]), withTasks([open]))).toEqual(["A visitor has lost a mitten"]);
    expect(helpLines(withTasks([{ ...open, assignee: W }]), withTasks([]))).toEqual(["Elf 5c26 finds the mitten under a barrel"]);
    expect(helpLines(withTasks([open]), withTasks([open]))).toEqual([]);
  });

  it("says nothing for an unknown key, a task without a problem, or one nobody was on", () => {
    expect(helpLines(withTasks([]), withTasks([{ id: "h2", type: "help_visitor", problem: "dragon" }]))).toEqual([]);
    expect(helpLines(withTasks([]), withTasks([{ id: "h3", type: "help_visitor" }]))).toEqual([]);
    expect(helpLines(withTasks([open]), withTasks([]))).toEqual([]);
    expect(helpLines(withTasks([{ id: "h4", type: "help_visitor", problem: "dragon", assignee: W }]), withTasks([]))).toEqual([]);
  });

  it("has a text for each of the sim's problems, and none for others", () => {
    expect(Object.keys(PROBLEM_TEXT).sort()).toEqual([...VISITOR_PROBLEMS].sort());
    for (const t of Object.values(PROBLEM_TEXT)) {
      expect(t.posted.length).toBeGreaterThan(5);
      expect(t.solved("abcd")).toContain("abcd");
    }
  });
});

describe("the ticker names the person", () => {
  const nameOf = (id: string) => (id === W ? "Annika Weber" : undefined);
  const OTHER = "9f9a0000-0000-4000-8000-000000000002";
  it("uses the shown name in the messages about an elf", () => {
    expect(narrate({ id: "e", type: "worker_join", workerId: W }, nameOf)).toBe("Annika Weber joined the market");
    expect(narrate({ id: "e", type: "worker_treat", workerId: W, reason: "hot_cocoa" }, nameOf)).toBe("Annika Weber gets hot cocoa and zooms about.");
    expect(narrate({ id: "e", type: "worker_level_up", workerId: W, level: 2 }, nameOf)).toBe("Annika Weber reached level 2!");
    expect(narrate({ id: "e", type: "worker_release", workerId: W }, nameOf)).toBe("Annika Weber leaves after finishing their task");
  });

  it("keeps Elf and the short id for an elf nobody has named, and without a names function", () => {
    expect(narrate({ id: "e", type: "worker_join", workerId: OTHER }, nameOf)).toBe("Elf 9f9a joined the market");
    expect(narrate({ id: "e", type: "worker_treat", workerId: W, reason: "hot_cocoa" })).toBe("Elf 5c26 gets hot cocoa and zooms about.");
  });

  it("names who solved a visitor's trouble", () => {
    const withTasks = (SimTasks: ViewState["SimTasks"]): ViewState => ({ ...state, SimTasks });
    const open = { id: "h1", type: "help_visitor", problem: "lost_mitten", assignee: W };
    expect(helpLines(withTasks([open]), withTasks([]), nameOf)).toEqual(["Annika Weber finds the mitten under a barrel"]);
  });
});

describe("the man in the striped hat", () => {
  it("is found by a named player, or by someone", () => {
    expect(narrate({ id: "e1", type: "stripes_found", workerId: "w1" }, () => "Annika")).toBe("Annika found Waldo!");
    expect(narrate({ id: "e1", type: "stripes_found", workerId: "w1" })).toBe("Someone found Waldo!");
  });
  it("makes no second line for the treat of the finder", () => {
    expect(narrate({ id: "e2", type: "worker_treat", workerId: "w1", reason: "stripes_found" })).toBeUndefined();
  });
});

describe("narrate: purchases", () => {
  it("says who bought what, with the good named from its id", () => {
    expect(narrate({ id: "e1", type: "item_buy", workerId: "w1", itemId: "mulled_wine" }, () => "Annika")).toBe("Annika bought mulled wine");
    expect(narrate({ id: "e1", type: "item_buy", workerId: "w1", itemId: "red_scarf" })).toBe("Elf w1 bought red scarf");
    expect(narrate({ id: "e1", type: "item_buy", workerId: "w1" })).toBeUndefined();
  });
});

describe("messagesUpTo: the choir line", () => {
  const W2 = "aaaa0000-0000-4000-8000-00000000000a";
  const withChoir = (id: string | undefined): ViewState => ({ ...state, ...(id ? { choir: { id, startTick: 1, endTick: 9 } } : {}) });
  const rec = (frames: ViewRecording["frames"]): ViewRecording => ({ schemaVersion: 1, seed: 1, initialState: state, frames });
  const choirEvent = { id: "c1", type: "choir", delta: 4 };
  const lines = (r: ViewRecording, position: number) => messagesUpTo(r, position, 2);

  it("is shown while the choir sings and gone once it has left, however quiet it is", () => {
    const r = rec([
      { tick: 1, state: withChoir("c1"), events: [choirEvent] },
      { tick: 2, state: withChoir("c1"), events: [] },
      { tick: 3, state: withChoir(undefined), events: [] },
      { tick: 4, state: withChoir(undefined), events: [] },
    ]);
    expect(lines(r, 2).join(" ")).toContain("choir");
    expect(lines(r, 3)).toEqual([]);
    expect(lines(r, 4)).toEqual([]);
  });

  it("tells nothing for a choir event the sim ignored because one was already singing", () => {
    const r = rec([
      { tick: 1, state: withChoir("c1"), events: [choirEvent] },
      { tick: 2, state: withChoir("c1"), events: [{ id: "c2", type: "choir", delta: 4 }] },
    ]);
    expect(lines(r, 2)).toEqual(lines(r, 1));
    expect(lines(r, 2).filter((l) => l.includes("choir"))).toHaveLength(1);
  });

  it("keeps the line in a day recorded before the state kept the choir, and other lines as they were", () => {
    const r = rec([
      { tick: 1, state: withChoir(undefined), events: [choirEvent] },
      { tick: 2, state: withChoir(undefined), events: [{ id: "j", type: "worker_join", workerId: W2 }] },
    ]);
    expect(lines(r, 2).join(" ")).toContain("choir");
  });

  it("tells the boost a choir gives a stall only while that choir is there", () => {
    const boost = { id: "b1", type: "stall_boost", stallId: "s1", reason: "choir_nearby", factor: 1.3, durationTicks: 8 };
    const r = rec([
      { tick: 1, state: withChoir("c1"), events: [choirEvent, boost] },
      { tick: 2, state: withChoir(undefined), events: [] },
      { tick: 3, state: withChoir(undefined), events: [] },
    ]);
    expect(lines(r, 1).join(" ")).toContain("song carries");
    expect(lines(r, 2)).toEqual([]);
    expect(lines(r, 3)).toEqual([]);
    // a boost with no choir in the state at all (an older day) is not told either; other boosts are not tied to a choir
    const old = rec([{ tick: 1, state: withChoir(undefined), events: [boost] }]);
    expect(lines(old, 1)).toEqual([]);
    const other = rec([{ tick: 1, state: withChoir(undefined), events: [{ ...boost, reason: "cat_in_window" }] }, { tick: 2, state: withChoir(undefined), events: [] }]);
    expect(lines(other, 2)).not.toEqual([]);
  });

  it("is a function of the position, so scrubbing back shows it again", () => {
    const r = rec([
      { tick: 1, state: withChoir("c1"), events: [choirEvent] },
      { tick: 2, state: withChoir(undefined), events: [] },
    ]);
    expect(lines(r, 2)).toEqual([]);
    expect(lines(r, 1).join(" ")).toContain("choir");
  });
});

describe("narrate: hints", () => {
  it("says who asked the fortune teller, and never carries a hint", () => {
    expect(narrate({ id: "e1", type: "hint_buy", workerId: "w1" }, () => "Annika")).toBe("Annika asked the fortune teller for a hint");
    expect(narrate({ id: "e1", type: "hint_buy", workerId: "w1" })).toBe("Elf w1 asked the fortune teller for a hint");
    expect(narrate({ id: "e1", type: "hint_buy" })).toBe("Someone asked the fortune teller for a hint");
  });
});
