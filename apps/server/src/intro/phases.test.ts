import { describe, expect, it } from "vitest";
import type { SimInput } from "../../../../packages/sim/src/input/SimInput";
import { createClosedMarket, createInitialState } from "../../../../packages/sim/src/loop";
import type { SimState } from "../../../../packages/sim/src/types/simstate";
import { BEFANA_MIN_TICKS, BRIEF_FALLBACK_TICKS, ELF_FALLBACK_TICKS, ELF_MIN_TICKS, createPhases } from "./phases";

const ID = "bbbb0000-0000-4000-8000-00000000000b" as const;

// a fake day: the test sets the state by hand, as the sim would after taking the inputs
function setup(needed = 2) {
  let ready: number[] = [];
  const briefs = new Set<number>();
  const elves = new Set<number>();
  let state: SimState = createClosedMarket(1);
  const sent: SimInput[] = [];
  const phases = createPhases({ needed, readyIds: () => ready, hasBrief: (id) => briefs.has(id), hasElf: (id) => elves.has(id), state: () => state, push: (i) => sent.push(i) });
  return {
    phases, sent, briefs, elves,
    setReady: (ids: number[]) => (ready = ids),
    set: (fn: (s: SimState) => SimState) => (state = fn(state)),
    get state() { return state; },
  };
}
const types = (sent: SimInput[]) => sent.map((i) => i.type);
const withBefana = (s: SimState, tick = s.tick): SimState => ({ ...s, tick, befana: { id: ID, startTick: 0 } });
const opened = (s: SimState, tick = s.tick): SimState => ({ ...s, tick, market: { ...s.market!, open: true, openedTick: 0 } });

describe("the opening phases", () => {
  it("does nothing until everyone is ready, then calls La Befana once and keeps her until the market opens", () => {
    const t = setup(2);
    t.setReady([1]);
    t.phases.check();
    expect(t.sent).toEqual([]);
    t.setReady([1, 2]);
    t.phases.check();
    t.phases.check();
    expect(t.sent).toEqual([{ type: "call_befana", stay: "market" }]);
  });

  it("opens the market when every ready player has their brief, once", () => {
    const t = setup(2);
    t.setReady([1, 2]);
    t.phases.check();
    t.set((s) => withBefana(s, BEFANA_MIN_TICKS));
    t.briefs.add(1);
    t.phases.check();
    expect(types(t.sent)).toEqual(["call_befana"]);
    t.briefs.add(2);
    t.phases.check();
    t.phases.check();
    expect(types(t.sent)).toEqual(["call_befana", "open_market"]);
  });

  it("keeps La Befana for her minimum time even when everyone is done at once", () => {
    const t = setup(2);
    t.setReady([1, 2]);
    t.briefs.add(1);
    t.briefs.add(2);
    t.phases.check();
    t.set((s) => withBefana(s, BEFANA_MIN_TICKS - 1));
    t.phases.check();
    expect(types(t.sent)).toEqual(["call_befana"]);
    t.set((s) => ({ ...s, tick: BEFANA_MIN_TICKS }));
    t.phases.check();
    expect(types(t.sent)).toEqual(["call_befana", "open_market"]);
  });

  it("opens the market after the fallback when one player never takes their brief", () => {
    const t = setup(2);
    t.setReady([1, 2]);
    t.phases.check();
    t.set((s) => withBefana(s, BRIEF_FALLBACK_TICKS - 1));
    t.phases.check();
    expect(types(t.sent)).toEqual(["call_befana"]);
    t.set((s) => ({ ...s, tick: BRIEF_FALLBACK_TICKS }));
    t.phases.check();
    expect(types(t.sent)).toEqual(["call_befana", "open_market"]);
  });

  it("releases the first stall when every ready player has an elf, or after the fallback", () => {
    const t = setup(2);
    t.setReady([1, 2]);
    t.set((s) => opened(s, ELF_MIN_TICKS));
    t.elves.add(1);
    t.phases.check();
    expect(t.sent).toEqual([]);
    t.elves.add(2);
    t.phases.check();
    t.phases.check();
    expect(t.sent).toEqual([{ type: "open_first_stall" }]);

    const slow = setup(2);
    slow.setReady([1, 2]);
    slow.set((s) => opened(s, ELF_FALLBACK_TICKS - 1));
    slow.phases.check();
    expect(slow.sent).toEqual([]);
    slow.set((s) => ({ ...s, tick: ELF_FALLBACK_TICKS }));
    slow.phases.check();
    expect(slow.sent).toEqual([{ type: "open_first_stall" }]);
  });

  it("does not release before the market is open (returning players are done at once, but the sim goes step by step)", () => {
    const t = setup(1);
    t.setReady([1]);
    t.briefs.add(1);
    t.elves.add(1);
    t.phases.check();
    expect(types(t.sent)).toEqual(["call_befana"]);
    t.set((s) => withBefana(s, 1));
    t.phases.check();
    expect(types(t.sent)).toEqual(["call_befana"]); // not yet: she has just come
    t.set((s) => withBefana(s, BEFANA_MIN_TICKS));
    t.phases.check();
    expect(types(t.sent)).toEqual(["call_befana", "open_market"]);
    t.set((s) => opened(s, 2));
    t.phases.check();
    expect(types(t.sent)).toEqual(["call_befana", "open_market"]); // the elves can be changed first
    t.set((s) => opened(s, ELF_MIN_TICKS));
    t.phases.check();
    expect(types(t.sent)).toEqual(["call_befana", "open_market", "open_first_stall"]);
  });

  it("has nothing to do for a state without a market record or one that has started", () => {
    const old = setup(1);
    old.setReady([1]);
    old.set(() => createInitialState(1));
    old.phases.check();
    expect(old.sent).toEqual([]);
    const done = setup(1);
    done.setReady([1]);
    done.set((s) => ({ ...opened(s), market: { ...opened(s).market!, started: true } }));
    done.phases.check();
    expect(done.sent).toEqual([]);
  });

  it("with no ready player left after a restart, only the waits decide", () => {
    const t = setup(2);
    t.set((s) => opened(s, 5));
    t.phases.check();
    expect(t.sent).toEqual([]);
    t.set((s) => ({ ...s, tick: ELF_FALLBACK_TICKS + 1 }));
    t.phases.check();
    expect(t.sent).toEqual([{ type: "open_first_stall" }]);
  });
});
