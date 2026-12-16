import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { inputsToEvents } from "../input/inputsToEvents";
import { nextSimState } from "../loop";
import type { SimState } from "../types/simstate";
import type { WorkerElf } from "../types/Worker";
import { HINT_MAX, HINT_PRICE, whyNoHint } from "./hints";

const A: UUID = "aaaa0000-0000-4000-8000-00000000000a";
const state = (workers: WorkerElf[]): SimState => ({ seed: 1, tick: 5, SimTasks: [], SimEvents: [], Stalls: [], visitors: 0, Workers: workers });
const elf = (st: SimState) => st.Workers.find((w) => w.id === A)!;
const ask = (st: SimState, times = 1) => nextSimState(st, Array.from({ length: times }, () => ({ type: "buy_hint" as const, workerId: A })));

describe("whyNoHint", () => {
  it("is undefined when the elf can pay and has hints left", () => {
    expect(HINT_PRICE).toBe(4);
    expect(HINT_MAX).toBe(3);
    expect(whyNoHint(state([{ id: A, coins: 4 }]), A)).toBeUndefined();
  });
  it("gives the reason of each refusal", () => {
    expect(whyNoHint(state([]), A)).toBe("no elf yet");
    expect(whyNoHint(state([{ id: A, coins: 9, releasing: true }]), A)).toBe("no elf yet");
    expect(whyNoHint(state([{ id: A, coins: 3 }]), A)).toBe("not enough coins");
    expect(whyNoHint(state([{ id: A }]), A)).toBe("not enough coins"); // missing coins mean 0
    expect(whyNoHint(state([{ id: A, coins: 99, hints: 3 }]), A)).toBe("no hints left");
  });
});

describe("buying a hint through the tick", () => {
  it("makes one public event without any text and takes the price", () => {
    const events = inputsToEvents([{ type: "buy_hint", workerId: A }], () => 0.5, state([{ id: A, coins: 10 }]));
    expect(events.map((e) => e.type)).toEqual(["hint_buy"]);
    expect(Object.keys(events[0]!).sort()).toEqual(["id", "type", "workerId"]);
    const { state: next, record } = ask(state([{ id: A, coins: 10 }]));
    expect(record.events.map((e) => e.type)).toContain("hint_buy");
    expect(elf(next)).toMatchObject({ coins: 6, hints: 1 });
  });

  it("makes no event for an invalid request and changes nothing", () => {
    for (const w of [{ id: A, coins: 3 }, { id: A, coins: 9, hints: 3 }, { id: A, coins: 9, releasing: true }]) {
      expect(inputsToEvents([{ type: "buy_hint", workerId: A }], () => 0.5, state([w]))).toEqual([]);
    }
    expect(inputsToEvents([{ type: "buy_hint", workerId: A }], () => 0.5)).toEqual([]); // no state to check against
    expect(elf(ask(state([{ id: A, coins: 3 }])).state)).toMatchObject({ coins: 3 });
    expect(elf(ask(state([{ id: A, coins: 3 }])).state).hints).toBeUndefined();
  });

  it("applies only one of two requests in a tick when the coins are for one", () => {
    expect(elf(ask(state([{ id: A, coins: 5 }]), 2).state)).toMatchObject({ coins: 1, hints: 1 });
  });

  it("stops at the limit: three hints, a fourth is refused", () => {
    let st = state([{ id: A, coins: 20 }]);
    for (let i = 0; i < 4; i++) st = ask(st).state;
    expect(elf(st)).toMatchObject({ hints: 3, coins: 8 });
  });

  it("leaves an older state without the field as it was", () => {
    const next = nextSimState(state([{ id: A, coins: 2 }]), []).state;
    expect(elf(next).hints).toBeUndefined();
    expect(elf(next).coins).toBe(2);
  });
});
