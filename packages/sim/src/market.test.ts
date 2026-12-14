import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createClosedMarket, createInitialState, nextSimState } from "./loop";
import type { SimInput } from "./input/SimInput";
import type { SimState } from "./types/simstate";
import { MIN_VISITORS } from "./systems/market/Service";
import { BEFANA_LEAVE_TICKS, BEFANA_TICKS, activityOf, stallsWanted } from "./types/market";

const ADA: UUID = "aaaa0000-0000-4000-8000-00000000000a";
const open: SimInput = { type: "open_market" };
const release: SimInput = { type: "open_first_stall" };
// the market open and its first stall released
const startedMarket = (seed: number): SimState => nextSimState(nextSimState(createClosedMarket(seed), [open]).state, [release]).state;
const stalls = (s: SimState) => s.Stalls.length;
const withActivity = (s: SimState, commits: number, tasksDone = 0): SimState => ({
  ...s,
  tree: { commits: { [ADA]: { 100: commits } }, ornaments: [] },
  market: { ...s.market!, tasksDone },
});

describe("a closed start", () => {
  it("has no stall, the usual worker and a closed market", () => {
    const s = createClosedMarket(7);
    expect(s.Stalls).toEqual([]);
    expect(s.Workers).toHaveLength(1);
    expect(s.market).toEqual({ open: false, opened: 0, tasksDone: 0, started: false });
    expect(s.visitors).toBe(0);
  });
  it("leaves the usual start as it was", () => {
    const s = createInitialState(7);
    expect(s.market).toBeUndefined();
    expect(stalls(s)).toBe(1);
  });
});

describe("open_market", () => {
  it("opens a closed market once, with every stall still closed", () => {
    const first = nextSimState(createClosedMarket(1), [open]);
    expect(first.state.market).toEqual({ open: true, opened: 0, tasksDone: 0, started: false, openedTick: 0 });
    expect(stalls(first.state)).toBe(0);
    expect(first.record.events.map((e) => e.type)).toContain("market_open");
    expect(first.record.events.some((e) => e.type === "stall_add")).toBe(false);
    const second = nextSimState(first.state, [open]);
    expect(second.record.events.some((e) => e.type === "market_open")).toBe(false);
    expect(stalls(second.state)).toBe(0);
  });
  it("releases the first stall with open_first_stall, once, and only for an open market", () => {
    const closed = nextSimState(createClosedMarket(1), [release]);
    expect(closed.record.events.some((e) => e.type === "stall_release")).toBe(false);
    const opened = nextSimState(createClosedMarket(1), [open]).state;
    const first = nextSimState(opened, [release]);
    expect(first.record.events.map((e) => e.type)).toContain("stall_release");
    expect(first.state.market).toMatchObject({ open: true, opened: 1, started: true });
    expect(stalls(first.state)).toBe(1);
    expect(first.record.events.find((e) => e.type === "stall_add")).toMatchObject({ reason: "market_open" });
    const again = nextSimState(first.state, [release]);
    expect(again.record.events.some((e) => e.type === "stall_release")).toBe(false);
    expect(stalls(again.state)).toBe(1);
  });
  it("does not release anything for a state without a market record", () => {
    const result = nextSimState(createInitialState(1), [release]);
    expect(result.record.events.some((e) => e.type === "stall_release")).toBe(false);
  });
  it("opens no stall for activity before the first stall is released, and treats a state without started as released", () => {
    const opened = nextSimState(createClosedMarket(1), [open]).state;
    expect(stallsWanted(withActivity(opened, 1000))).toBe(0);
    expect(stalls(nextSimState(withActivity(opened, 1000)).state)).toBe(0);
    const old = { ...opened, market: { open: true, opened: 0, tasksDone: 0 } };
    expect(stallsWanted(old)).toBe(1);
  });
  it("does nothing for a state without a market record", () => {
    const result = nextSimState(createInitialState(1), [open]);
    expect(result.record.events.some((e) => e.type === "market_open")).toBe(false);
    expect(result.state.market).toBeUndefined();
    expect(stalls(result.state)).toBe(1);
  });
  it("leaves a closed market closed without the input", () => {
    let s = createClosedMarket(1);
    for (let i = 0; i < 20; i++) s = nextSimState(s).state;
    expect(s.market?.open).toBe(false);
    expect(stalls(s)).toBe(0);
  });
});

describe("stalls open with activity", () => {
  const opened = () => startedMarket(3);
  it("wants none while closed and one when opened, one more per threshold", () => {
    expect(stallsWanted(createClosedMarket(1))).toBe(0);
    expect(stallsWanted(nextSimState(createClosedMarket(1), [open]).state)).toBe(0);
    expect(stallsWanted(opened())).toBe(1);
    expect(stallsWanted(withActivity(opened(), 5))).toBe(2);
    expect(stallsWanted(withActivity(opened(), 3, 2))).toBe(2);
    expect(stallsWanted(withActivity(opened(), 1000))).toBe(6);
    expect(activityOf(withActivity(opened(), 3, 4))).toBe(7);
  });
  it("opens a stall when a threshold is reached, with the reason activity", () => {
    const result = nextSimState(withActivity(opened(), 5));
    expect(stalls(result.state)).toBe(2);
    expect(result.state.market?.opened).toBe(2);
    expect(result.record.events.find((e) => e.type === "stall_add")).toMatchObject({ reason: "activity" });
  });
  it("opens every stall a slow tick reached, and never more than six", () => {
    const result = nextSimState(withActivity(opened(), 40));
    expect(stalls(result.state)).toBe(4); // 5, 15 and 30 reached
    const all = nextSimState(withActivity(opened(), 5000));
    expect(stalls(all.state)).toBe(6);
    expect(stalls(nextSimState(all.state).state)).toBe(6);
  });
  it("counts a task finished by the team", () => {
    const s = withActivity(opened(), 0, 4);
    const next = nextSimState(s);
    expect(next.state.market!.tasksDone).toBeGreaterThanOrEqual(4);
  });
  it("uses the thresholds it is given", () => {
    const result = nextSimState(withActivity(opened(), 2), [], { stallThresholds: [1, 2] });
    expect(stalls(result.state)).toBe(3);
  });
  it("does not count a stall added by hand, and a stall without a reason leaves opened alone", () => {
    const s = opened();
    const added = nextSimState(s, [{ type: "add_stall" }]).state;
    expect(stalls(added)).toBe(2);
    expect(added.market!.opened).toBe(1);
    expect(stalls(nextSimState(withActivity(added, 5)).state)).toBe(3); // the rule still opens its second one
  });
  it("leaves an old state without a market record alone", () => {
    const old = { ...createInitialState(1), tree: { commits: { [ADA]: { 1: 500 } }, ornaments: [] } };
    expect(stalls(nextSimState(old).state)).toBe(1);
  });
});

describe("a closed market has no street life", () => {
  it("makes no visitor, weather or choir event while it waits, and again once it is open", () => {
    let s = createClosedMarket(5);
    const kinds = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const r = nextSimState(s);
      r.record.events.forEach((e) => kinds.add(e.type));
      s = r.state;
    }
    for (const k of ["visitor_change", "weather", "choir"]) expect(kinds.has(k)).toBe(false);
    s = nextSimState(s, [open]).state;
    for (let i = 0; i < 400; i++) {
      const r = nextSimState(s);
      r.record.events.forEach((e) => kinds.add(e.type));
      s = r.state;
    }
    expect(kinds.has("visitor_change")).toBe(true);
  });
});

describe("a market with no stalls", () => {
  it("runs 200 ticks without trouble, with no visitors while closed and the minimum once open", () => {
    let s = createClosedMarket(11);
    for (let i = 0; i < 200; i++) {
      const result = nextSimState(s);
      s = result.state;
      expect(Number.isFinite(s.visitors)).toBe(true);
      expect(Number.isFinite(s.service ?? 0)).toBe(true);
    }
    expect(s.service).toBe(0);
    expect(s.visitors).toBe(0); // a closed market has nobody, not even the minimum
    expect(stalls(s)).toBe(0);
    s = nextSimState(s, [open]).state;
    for (let i = 0; i < 200; i++) s = nextSimState(s).state;
    expect(s.visitors).toBeLessThanOrEqual(20); // the random gusts of the producers still come; the drift itself only goes down
    expect(s.visitors).toBeGreaterThanOrEqual(MIN_VISITORS);
    expect(stalls(s)).toBe(0); // open, but the first stall is not released
  });
});

describe("La Befana", () => {
  const stay: SimInput = { type: "call_befana", stay: "market" };
  it("stays until the market opens, then leaves after the leave time", () => {
    let s = nextSimState(createClosedMarket(1), [stay]).state;
    expect(s.befana).toMatchObject({ startTick: 0 });
    expect(s.befana!.endTick).toBeUndefined();
    for (let i = 0; i < 1000; i++) s = nextSimState(s).state;
    expect(s.befana).toBeDefined(); // she waits as long as it takes
    expect(s.market?.open).toBe(false);
    const opening = nextSimState(s, [open]);
    expect(opening.state.befana!.endTick).toBe(s.tick + BEFANA_LEAVE_TICKS);
    s = opening.state;
    const endTick = s.befana!.endTick!;
    while (s.tick < endTick - 1) s = nextSimState(s).state;
    expect(s.befana).toBeDefined();
    s = nextSimState(s).state;
    expect(s.befana).toBeUndefined();
    expect(s.befana).toBeUndefined();
  });
  it("is not brought by opening the market, and not for a state without a market record", () => {
    expect(nextSimState(createInitialState(1), [open]).record.events.some((e) => e.type === "befana_arrive")).toBe(false);
    expect(nextSimState(createClosedMarket(1), [open]).record.events.some((e) => e.type === "befana_arrive")).toBe(false);
    expect(createInitialState(1).befana).toBeUndefined();
  });
  it("still leaves at an end tick in an old record", () => {
    const old = { ...createInitialState(1), tick: 5, befana: { id: "bbbb0000-0000-4000-8000-00000000000b" as UUID, startTick: 0, endTick: 7 } };
    let s: SimState = old;
    s = nextSimState(s).state;
    expect(s.befana).toBeDefined();
    s = nextSimState(s).state;
    expect(s.befana).toBeUndefined();
  });
});

describe("call_befana", () => {
  it("brings her on demand for the usual visit, and not while she is there", () => {
    const first = nextSimState(createInitialState(1), [{ type: "call_befana" }]);
    expect(first.record.events.filter((e) => e.type === "befana_arrive")).toHaveLength(1);
    expect(first.state.befana).toBeDefined();
    expect(first.state.befana!.endTick! - first.state.befana!.startTick).toBe(BEFANA_TICKS);
    expect(nextSimState(first.state, [{ type: "call_befana" }]).record.events.some((e) => e.type === "befana_arrive")).toBe(false);
  });
});

describe("the tree of a new day", () => {
  it("starts empty, not missing, so nothing hangs on it before anyone has worked", () => {
    const state = createClosedMarket(1);
    expect(state.tree).toEqual({ commits: {}, ornaments: [] });
    let s = state;
    for (let i = 0; i < 100; i++) s = nextSimState(s).state;
    expect(s.tree).toEqual({ commits: {}, ornaments: [] });
  });
});
