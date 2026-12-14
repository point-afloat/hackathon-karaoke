import { afterEach, describe, expect, it, vi } from "vitest";
import { actionFor, describeAnswer, sendDebugAction } from "./debugPanel";

const ID = "aaaa0000-0000-4000-8000-00000000000a";

describe("actionFor", () => {
  it("turns each press into its action", () => {
    expect(actionFor({ kind: "add_worker" })).toEqual({ action: "add_worker" });
    expect(actionFor({ kind: "choir" })).toEqual({ action: "choir" });
    expect(actionFor({ kind: "open_market" })).toEqual({ action: "open_market" });
    expect(actionFor({ kind: "open_first_stall" })).toEqual({ action: "open_first_stall" });
    expect(actionFor({ kind: "befana" })).toEqual({ action: "befana" });
    expect(actionFor({ kind: "musician", stallId: "s1" })).toEqual({ action: "musician", stallId: "s1" });
    expect(actionFor({ kind: "musician", stallId: undefined })).toBeUndefined();
    expect(actionFor({ kind: "stripes" })).toEqual({ action: "stripes" });
    expect(actionFor({ kind: "remove_worker", workerId: ID })).toEqual({ action: "remove_worker", workerId: ID });
    expect(actionFor({ kind: "visitors", delta: -10 })).toEqual({ action: "visitors", delta: -10 });
    expect(actionFor({ kind: "create_task", stallId: ID })).toEqual({ action: "create_task", stallId: ID });
    expect(actionFor({ kind: "boost_stall", stallId: ID })).toEqual({ action: "boost_stall", stallId: ID });
    expect(actionFor({ kind: "weather" })).toEqual({ action: "weather" });
    expect(actionFor({ kind: "treat_worker", workerId: ID })).toEqual({ action: "treat_worker", workerId: ID });
    expect(actionFor({ kind: "add_stall" })).toEqual({ action: "add_stall" });
    expect(actionFor({ kind: "add_stall", stock: 10 })).toEqual({ action: "add_stall", stock: 10 });
  });

  it("gives nothing when the elf or the stall has not been chosen", () => {
    expect(actionFor({ kind: "remove_worker", workerId: undefined })).toBeUndefined();
    expect(actionFor({ kind: "remove_worker", workerId: "" })).toBeUndefined();
    expect(actionFor({ kind: "create_task", stallId: undefined })).toBeUndefined();
    expect(actionFor({ kind: "boost_stall", stallId: undefined })).toBeUndefined();
    expect(actionFor({ kind: "treat_worker", workerId: undefined })).toBeUndefined();
  });
});

describe("describeAnswer", () => {
  it("says when it was accepted and why it was refused", () => {
    expect(describeAnswer(202, {})).toContain("next tick");
    expect(describeAnswer(400, { error: "unknown action" })).toBe("Refused (400): unknown action");
    expect(describeAnswer(404, undefined)).toBe("Refused (404): no reason given");
  });
});

describe("sendDebugAction", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts the action as JSON to /api/debug and reports the answer", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ accepted: true }), { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendDebugAction({ action: "add_worker" })).toContain("Sent");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/debug");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["content-type"]).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ action: "add_worker" });
  });

  it("reports a refusal and a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "nope" }), { status: 403 })));
    expect(await sendDebugAction({ action: "add_worker" })).toBe("Refused (403): nope");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    expect(await sendDebugAction({ action: "add_worker" })).toContain("Could not reach the server");
  });
});
