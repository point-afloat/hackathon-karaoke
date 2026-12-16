import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createInitialState, nextSimState } from "../loop";
import { MAX_ORNAMENTS, TREE_BINS, validBin } from "../types/tree";
import type { SimInput } from "./SimInput";
import { inputsToEvents } from "./inputsToEvents";

const ADA: UUID = "aaaa0000-0000-4000-8000-00000000000a";
const BOB: UUID = "bbbb0000-0000-4000-8000-00000000000b";
const commit = (workerId: UUID, bin: number): SimInput => ({ type: "commit", workerId, bin });
const ornament = (workerId: UUID): SimInput => ({ type: "hang_ornament", workerId });
const start = () => createInitialState(1729);

describe("validBin", () => {
  it("accepts the bins of a day and nothing else", () => {
    expect(validBin(0)).toBe(true);
    expect(validBin(TREE_BINS - 1)).toBe(true);
    expect([-1, TREE_BINS, 1.5, NaN, "3", undefined].some((b) => validBin(b))).toBe(false);
  });
});

describe("commit", () => {
  it("makes one tree_light event per commit and none for a bin outside the day", () => {
    const events = inputsToEvents([commit(ADA, 108), commit(ADA, TREE_BINS), commit(BOB, -1), commit(BOB, 109)], () => 0.3);
    expect(events.map((e) => e.type)).toEqual(["tree_light", "tree_light"]);
    expect(events[0]).toMatchObject({ workerId: ADA, bin: 108 });
  });

  it("counts commits per worker and bin, and the record holds an event for each", () => {
    const result = nextSimState(start(), [commit(ADA, 108), commit(ADA, 108), commit(ADA, 109), commit(BOB, 108)]);
    expect(result.state.tree?.commits).toEqual({ [ADA]: { 108: 2, 109: 1 }, [BOB]: { 108: 1 } });
    expect(result.record.events.filter((e) => e.type === "tree_light")).toHaveLength(4);
  });

  it("keeps the workers in the order they first committed, across ticks", () => {
    const first = nextSimState(start(), [commit(BOB, 100)]);
    const second = nextSimState(first.state, [commit(ADA, 100), commit(BOB, 101)]);
    expect(Object.keys(second.state.tree!.commits)).toEqual([BOB, ADA]);
  });

  it("changes nothing else than the tree", () => {
    const base = nextSimState(start(), []);
    const lit = nextSimState(start(), [commit(ADA, 108)]);
    expect({ ...lit.state, tree: undefined, SimEvents: [] }).toEqual({ ...base.state, tree: undefined, SimEvents: [] });
    expect(base.state.tree).toBeUndefined();
  });

  it("ignores a bin outside the day", () => {
    expect(nextSimState(start(), [commit(ADA, 288)]).state.tree).toBeUndefined();
  });

  it("does not change the previous state", () => {
    const before = start();
    const snapshot = structuredClone(before);
    nextSimState(before, [commit(ADA, 108), ornament(ADA)]);
    expect(before).toEqual(snapshot);
  });
});

describe("hang_ornament", () => {
  it("adds the ornaments in order, naming who hung them", () => {
    const result = nextSimState(start(), [ornament(ADA), ornament(BOB)]);
    expect(result.state.tree?.ornaments).toEqual([ADA, BOB]);
    expect(result.record.events.filter((e) => e.type === "ornament_hang")).toHaveLength(2);
  });

  it("lets the oldest ornament leave first", () => {
    const inputs = [ornament(ADA), ...Array.from({ length: MAX_ORNAMENTS }, () => ornament(BOB))];
    const tree = nextSimState(start(), inputs).state.tree!;
    expect(tree.ornaments).toHaveLength(MAX_ORNAMENTS);
    expect(tree.ornaments.every((w) => w === BOB)).toBe(true);
  });

  it("keeps the commits when an ornament is hung", () => {
    const first = nextSimState(start(), [commit(ADA, 5)]);
    const second = nextSimState(first.state, [ornament(BOB)]);
    expect(second.state.tree).toEqual({ commits: { [ADA]: { 5: 1 } }, ornaments: [BOB] });
  });
});

describe("worker_join", () => {
  it("makes an event for a new elf, and none for one that is already in the market (a hook sends one with every event)", () => {
    const join: SimInput = { type: "worker_join", workerId: ADA };
    const before = start();
    expect(inputsToEvents([join], () => 0.3, before).map((e) => e.type)).toEqual(["worker_join"]);
    const after = nextSimState(before, [join]).state;
    expect(after.Workers.some((w) => w.id === ADA)).toBe(true);
    expect(inputsToEvents([join], () => 0.3, after)).toEqual([]);
  });
});
