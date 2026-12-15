import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createInitialState, nextSimState } from "../../../loop";
import { createRng } from "../../../rng";
import type { SimContext } from "../../../types/SimContext";
import type { SimState } from "../../../types/simstate";
import {
  BOOST_CHANCE,
  CHOIR_CHANCE,
  ChoirProducer,
  StallBoostProducer,
  TREAT_CHANCE,
  WEATHER_CHANCE,
  WeatherProducer,
  WorkerTreatProducer,
} from "./CozyProducers";
import { VisitorChangeProducer } from "./VisitorChangeProducer";

const ctx = (state: SimState, tick: number, seed = 1729): SimContext => ({ tick, rng: createRng(seed + tick), state });

function runRecords(seed: number, ticks: number) {
  let state = createInitialState(seed);
  const records = [];
  for (let i = 0; i < ticks; i++) {
    const r = nextSimState(state);
    records.push(r.record);
    state = r.state;
  }
  return records;
}

describe("the visitor events do not change", () => {
  it("are the same as the visitor producer alone makes, over 200 ticks of seed 1729", () => {
    const state = createInitialState(1729);
    const records = runRecords(1729, 200);
    for (const [tick, record] of records.entries()) {
      const alone = new VisitorChangeProducer().produceEvent(ctx(state, tick));
      expect(record.events.filter((e) => e.type === "visitor_change")).toEqual(alone);
    }
  });
});

describe("cozy producers", () => {
  it("make the same events for the same seed", () => {
    const events = (seed: number) => runRecords(seed, 500).flatMap((r) => r.events);
    expect(events(1729)).toEqual(events(1729));
  });

  it("make nothing without stalls or without workers that stay", () => {
    const base = createInitialState(1729);
    const rng = () => 0; // always hits the chance
    expect(new StallBoostProducer().produceEvent({ tick: 0, rng, state: { ...base, Stalls: [] } })).toEqual([]);
    expect(new WorkerTreatProducer().produceEvent({ tick: 0, rng, state: { ...base, Workers: [] } })).toEqual([]);
    const leaving = { ...base, Workers: [{ id: "aaaa0000-0000-4000-8000-00000000000a" as UUID, releasing: true }] };
    expect(new WorkerTreatProducer().produceEvent({ tick: 0, rng, state: leaving })).toEqual([]);
  });

  it("make an event when the chance hits and none when it does not", () => {
    const base = createInitialState(1729);
    expect(new StallBoostProducer().produceEvent({ tick: 0, rng: () => 0, state: base })).toHaveLength(1);
    expect(new StallBoostProducer().produceEvent({ tick: 0, rng: () => 0.99, state: base })).toEqual([]);
    expect(new WeatherProducer().produceEvent({ tick: 0, rng: () => 0, state: base })).toHaveLength(1);
    expect(new WeatherProducer().produceEvent({ tick: 0, rng: () => 0.99, state: base })).toEqual([]);
    expect(new WorkerTreatProducer().produceEvent({ tick: 0, rng: () => 0, state: base })).toHaveLength(1);
  });

  it("happen at about their chance over 3000 ticks", () => {
    const records = runRecords(7, 3000);
    // the boosts a choir gives (reason choir_nearby) come with the choir, not by the boost chance
    const count = (type: string) => records.filter((r) => r.events.some((e) => e.type === type && !(e.type === "stall_boost" && e.reason === "choir_nearby"))).length;
    const near = (n: number, chance: number) => {
      const expected = 3000 * chance;
      expect(n).toBeGreaterThan(expected * 0.5);
      expect(n).toBeLessThan(expected * 1.6);
    };
    near(count("stall_boost"), BOOST_CHANCE);
    near(count("weather"), WEATHER_CHANCE);
    near(count("worker_treat"), TREAT_CHANCE);
  });

  it("never make anything unkind over 3000 ticks", () => {
    for (const e of runRecords(11, 3000).flatMap((r) => r.events)) {
      if (e.type === "stall_boost") expect(e.factor).toBeGreaterThan(1);
      if (e.type === "weather") expect(e.delta).toBeGreaterThan(0);
      if (e.type === "worker_treat") expect(e.durationTicks).toBeGreaterThan(0);
    }
  });
});

describe("the choir producer", () => {
  const five = (): SimState => {
    const base = createInitialState(1729);
    return { ...base, Stalls: Array.from({ length: 5 }, (_, i) => ({ ...base.Stalls[0]!, id: `aaaa0000-0000-4000-8000-0000000000${i}0` as UUID })) };
  };

  it("makes a choir with two boosts for different stalls when the chance hits, nothing when it does not", () => {
    const events = new ChoirProducer().produceEvent({ tick: 0, rng: createRng(5), state: { ...five() } });
    expect(events.length).toBe(0); // the first draw of this seed misses
    const hit = new ChoirProducer().produceEvent({ tick: 0, rng: () => 0, state: five() });
    expect(hit.map((e) => e.type)).toEqual(["choir", "stall_boost", "stall_boost"]);
    expect(new ChoirProducer().produceEvent({ tick: 0, rng: () => 0.99, state: five() })).toEqual([]);
  });

  it("makes none while a choir is running", () => {
    const state = { ...five(), choir: { id: "eeee0000-0000-4000-8000-0000000000c1" as UUID, startTick: 0, endTick: 40 } };
    expect(new ChoirProducer().produceEvent({ tick: 1, rng: () => 0, state })).toEqual([]);
  });

  it("makes only the choir when there are no stalls", () => {
    const events = new ChoirProducer().produceEvent({ tick: 0, rng: () => 0, state: { ...five(), Stalls: [] } });
    expect(events.map((e) => e.type)).toEqual(["choir"]);
  });

  it("gives the same events for the same seed, and about its chance over 5000 ticks, with only kind values", () => {
    const records = runRecords(7, 5000);
    const again = runRecords(7, 5000);
    expect(records.flatMap((r) => r.events)).toEqual(again.flatMap((r) => r.events));
    const choirs = records.flatMap((r) => r.events).filter((e) => e.type === "choir");
    const expected = 5000 * CHOIR_CHANCE;
    expect(choirs.length).toBeGreaterThan(0);
    expect(choirs.length).toBeLessThan(expected * 3);
    for (const e of choirs) if (e.type === "choir") expect(e.delta).toBeGreaterThan(0);
    for (const e of records.flatMap((r) => r.events)) if (e.type === "stall_boost" && e.reason === "choir_nearby") expect(e.factor).toBeGreaterThan(1);
  });

  it("starts, runs and ends in the loop: choir is set at once and gone at its end tick", () => {
    const base = five();
    let r = nextSimState(base, [{ type: "choir" }]);
    expect(r.state.choir).toBeDefined();
    const { startTick, endTick } = r.state.choir!;
    expect(startTick).toBe(base.tick);
    let state = r.state;
    while (state.tick < endTick - 1) {
      r = nextSimState(state);
      state = r.state;
      expect(state.choir?.endTick).toBe(endTick);
    }
    state = nextSimState(state).state; // the tick that reaches endTick
    expect(state.tick).toBe(endTick);
    expect("choir" in state).toBe(false);
  });

  it("a choir input during a choir, or two in one tick, change nothing more", () => {
    const first = nextSimState(five(), [{ type: "choir" }, { type: "choir" }]);
    expect(first.record.events.filter((e) => e.type === "choir")).toHaveLength(1);
    expect(first.record.events.filter((e) => e.type === "stall_boost")).toHaveLength(2);
    const second = nextSimState(first.state, [{ type: "choir" }]);
    expect(second.record.events.filter((e) => e.type === "choir")).toHaveLength(0);
  });

  it("an old state with no choir field ticks like a market with no choir", () => {
    const old = createInitialState(1729);
    expect("choir" in old).toBe(false);
    expect("choir" in nextSimState(old).state).toBe(false);
  });
});

describe("the reasons of random boosts", () => {
  it("never include the choir's, over many ticks, and a choir is sure to come in an hour", () => {
    const records = runRecords(11, 3600);
    const boosts = records.flatMap((r) => r.events).filter((e) => e.type === "stall_boost");
    expect(boosts.length).toBeGreaterThan(5);
    const withoutChoir = records.flatMap((r) => r.events);
    for (const e of withoutChoir) {
      if (e.type !== "stall_boost" || e.reason !== "choir_nearby") continue;
      // only ever together with a choir event of the same tick
      expect(records.some((r) => r.events.includes(e) && r.events.some((x) => x.type === "choir"))).toBe(true);
    }
    expect(withoutChoir.filter((e) => e.type === "choir").length).toBeGreaterThan(0);
  });
});
