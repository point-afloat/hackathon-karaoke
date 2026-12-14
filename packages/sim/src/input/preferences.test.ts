import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createInitialState, nextSimState } from "../loop";
import { validPreferences } from "../types/taskKinds";
import type { TaskKind } from "../types/taskKinds";
import type { SimInput } from "./SimInput";
import { inputsToEvents } from "./inputsToEvents";

const ADA: UUID = "aaaa0000-0000-4000-8000-00000000000a";
const prefer = (order: TaskKind[], refused: TaskKind[], workerId: UUID = ADA): SimInput => ({
  type: "set_preferences",
  workerId,
  order,
  refused,
});
const withAda = () => ({ ...createInitialState(1729), Workers: [{ id: ADA }] });

describe("validPreferences", () => {
  it("accepts known kinds, in any number, also none", () => {
    expect(validPreferences([], [])).toBe(true);
    expect(validPreferences(["decorate_square", "polish_stall"], ["refill"])).toBe(true);
  });

  it("rejects an unknown kind, a repeat, and a kind both ordered and refused", () => {
    expect(validPreferences(["sweep"], [])).toBe(false);
    expect(validPreferences([], ["sweep"])).toBe(false);
    expect(validPreferences(["refill", "refill"], [])).toBe(false);
    expect(validPreferences([], ["refill", "refill"])).toBe(false);
    expect(validPreferences(["refill"], ["refill"])).toBe(false);
    expect(validPreferences([3], [])).toBe(false);
  });
});

describe("set_preferences", () => {
  it("makes one preferences_set event with the lists, in order", () => {
    const events = inputsToEvents([prefer(["decorate_square", "polish_stall"], ["refill"])], () => 0.3);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "preferences_set",
      workerId: ADA,
      order: ["decorate_square", "polish_stall"],
      refused: ["refill"],
    });
  });

  it("makes no event for invalid wishes, and the other inputs still make theirs", () => {
    const events = inputsToEvents(
      [prefer(["refill"], ["refill"]), { type: "weather" }, prefer(["nope" as TaskKind], [])],
      () => 0.3,
    );
    expect(events.map((e) => e.type)).toEqual(["weather"]);
  });

  it("copies the lists, so the input cannot change the event later", () => {
    const order: TaskKind[] = ["polish_stall"];
    const [event] = inputsToEvents([prefer(order, [])], () => 0.3);
    order.push("refill");
    expect(event).toMatchObject({ order: ["polish_stall"] });
  });

  it("replaces the wishes of the worker in the next state, and the tick record has the event", () => {
    const first = nextSimState(withAda(), [prefer(["decorate_square"], ["refill"])]);
    expect(first.state.Workers[0]!.preferences).toEqual({ order: ["decorate_square"], refused: ["refill"] });
    expect(first.record.events.filter((e) => e.type === "preferences_set")).toHaveLength(1);

    const second = nextSimState(first.state, [prefer(["polish_stall"], [])]);
    expect(second.state.Workers[0]!.preferences).toEqual({ order: ["polish_stall"], refused: [] });
  });

  it("changes nothing for invalid wishes", () => {
    const start = withAda();
    const result = nextSimState(start, [prefer(["refill"], ["refill"])]);
    expect(result.state.Workers[0]!.preferences).toBeUndefined();
    expect(result.record.events.some((e) => e.type === "preferences_set")).toBe(false);
  });

  it("changes no worker for an unknown one, and keeps the other workers' wishes", () => {
    const other: UUID = "bbbb0000-0000-4000-8000-00000000000b";
    const start = { ...createInitialState(1729), Workers: [{ id: ADA, preferences: { order: [], refused: ["refill" as const] } }] };
    const result = nextSimState(start, [prefer(["polish_stall"], [], other)]);
    expect(result.state.Workers).toEqual([{ id: ADA, preferences: { order: [], refused: ["refill"] } }]);
  });

  it("does not change the previous state", () => {
    const start = withAda();
    const snapshot = structuredClone(start);
    nextSimState(start, [prefer(["polish_stall"], [])]);
    expect(start).toEqual(snapshot);
  });

  it("applies after the join of the same tick's inputs", () => {
    const start = createInitialState(1729);
    const result = nextSimState(start, [{ type: "worker_join", workerId: ADA }, prefer(["polish_stall"], [])]);
    expect(result.state.Workers.find((w) => w.id === ADA)?.preferences).toEqual({ order: ["polish_stall"], refused: [] });
  });
});
