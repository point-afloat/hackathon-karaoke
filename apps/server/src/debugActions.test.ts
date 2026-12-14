import { describe, expect, it } from "vitest";
import { MAX_VISITOR_DELTA, parseDebugAction } from "./debugActions";

const ID = "aaaa0000-0000-4000-8000-00000000000a";
const NEW = "bbbb0000-0000-4000-8000-00000000000b";

describe("parseDebugAction", () => {
  it("add_worker makes a join with a fresh id and returns that id", () => {
    expect(parseDebugAction({ action: "add_worker" }, () => NEW)).toEqual({
      ok: true,
      input: { type: "worker_join", workerId: NEW },
      workerId: NEW,
    });
  });

  it("add_worker gets a real UUID by default, different each time", () => {
    const a = parseDebugAction({ action: "add_worker" });
    const b = parseDebugAction({ action: "add_worker" });
    expect(a.ok && a.workerId).toMatch(/^[0-9a-f-]{36}$/);
    expect(a.ok && b.ok && a.workerId !== b.workerId).toBe(true);
  });

  it("remove_worker makes a release for the id", () => {
    expect(parseDebugAction({ action: "remove_worker", workerId: ID })).toEqual({
      ok: true,
      input: { type: "worker_release", workerId: ID },
    });
  });

  it("visitors makes a visitor change, up or down", () => {
    expect(parseDebugAction({ action: "visitors", delta: 5 })).toEqual({ ok: true, input: { type: "visitor_change", delta: 5 } });
    expect(parseDebugAction({ action: "visitors", delta: -MAX_VISITOR_DELTA })).toMatchObject({ ok: true });
  });

  it("create_task makes a task input for the stall", () => {
    expect(parseDebugAction({ action: "create_task", stallId: ID })).toEqual({
      ok: true,
      input: { type: "create_task", stallId: ID },
    });
  });

  it.each([
    ["an unknown action", { action: "explode" }],
    ["no action", {}],
    ["a non-object", "add_worker"],
    ["an array", []],
    ["null", null],
    ["a remove without an id", { action: "remove_worker" }],
    ["a remove with a non-UUID", { action: "remove_worker", workerId: "w1" }],
    ["a task with a non-UUID", { action: "create_task", stallId: "stall" }],
    ["a fractional delta", { action: "visitors", delta: 1.5 }],
    ["a zero delta", { action: "visitors", delta: 0 }],
    ["a delta over the limit", { action: "visitors", delta: MAX_VISITOR_DELTA + 1 }],
    ["a negative delta over the limit", { action: "visitors", delta: -MAX_VISITOR_DELTA - 1 }],
    ["a string delta", { action: "visitors", delta: "5" }],
    ["a missing delta", { action: "visitors" }],
  ])("rejects %s", (_name, body) => {
    expect(parseDebugAction(body)).toMatchObject({ ok: false });
  });
});

describe("parseDebugAction: add_stall", () => {
  it("makes an add_stall input, with the stock when given", () => {
    expect(parseDebugAction({ action: "add_stall" })).toEqual({ ok: true, input: { type: "add_stall" } });
    expect(parseDebugAction({ action: "add_stall", stock: 10 })).toEqual({ ok: true, input: { type: "add_stall", stock: 10 } });
    expect(parseDebugAction({ action: "add_stall", stock: 0 })).toMatchObject({ ok: true });
    expect(parseDebugAction({ action: "add_stall", stock: 100 })).toMatchObject({ ok: true });
  });

  it.each([1.5, -1, 101, "10", null, NaN])("rejects the stock %s", (stock) => {
    expect(parseDebugAction({ action: "add_stall", stock })).toMatchObject({ ok: false });
  });
});

describe("parseDebugAction: cozy events", () => {
  it("makes the three inputs", () => {
    expect(parseDebugAction({ action: "boost_stall", stallId: ID })).toEqual({ ok: true, input: { type: "boost_stall", stallId: ID } });
    expect(parseDebugAction({ action: "weather" })).toEqual({ ok: true, input: { type: "weather" } });
    expect(parseDebugAction({ action: "choir" })).toEqual({ ok: true, input: { type: "choir" } });
    expect(parseDebugAction({ action: "treat_worker", workerId: ID })).toEqual({ ok: true, input: { type: "treat_worker", workerId: ID } });
  });

  it("needs a UUID for the boost and the treat", () => {
    expect(parseDebugAction({ action: "boost_stall" })).toMatchObject({ ok: false });
    expect(parseDebugAction({ action: "boost_stall", stallId: "stall" })).toMatchObject({ ok: false });
    expect(parseDebugAction({ action: "treat_worker" })).toMatchObject({ ok: false });
    expect(parseDebugAction({ action: "treat_worker", workerId: 5 })).toMatchObject({ ok: false });
  });
});
