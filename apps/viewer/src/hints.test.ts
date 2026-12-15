import { describe, expect, it } from "vitest";
import { askForHint, hintOffer, loadHints, parseHints } from "./hints";

const reply = (status: number, body: unknown) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const GOOD = { hints: ["Try the boring part first."], left: 2, price: 4 };

describe("parseHints", () => {
  it("reads the hints, how many are left and the price", () => {
    expect(parseHints(GOOD)).toEqual(GOOD);
    expect(parseHints({ hints: [], left: 3 })).toEqual({ hints: [], left: 3, price: 4 });
  });
  it("refuses a wrong shape", () => {
    for (const bad of [undefined, null, 4, {}, { hints: "x", left: 1 }, { hints: [1], left: 1 }, { hints: [" "], left: 1 }, { hints: [], left: -1 }, { hints: [], left: 1.5 }, { hints: [] }]) {
      expect(parseHints(bad)).toBeUndefined();
    }
  });
});

describe("loadHints and askForHint", () => {
  it("load from GET /api/hint, and give nothing on a failure", async () => {
    let seen: string | undefined;
    expect(await loadHints(async (url) => { seen = url; return { ok: true, status: 200, json: async () => GOOD }; })).toEqual(GOOD);
    expect(seen).toBe("/api/hint");
    expect(await loadHints(reply(500, GOOD))).toBeUndefined();
    expect(await loadHints(async () => { throw new Error("offline"); })).toBeUndefined();
  });
  it("ask posts JSON and give the hints, or the reason of the refusal", async () => {
    let init: RequestInit | undefined;
    const got = await askForHint(async (_url, i) => { init = i; return { ok: true, status: 200, json: async () => GOOD }; });
    expect(got).toEqual({ ok: true, ...GOOD });
    expect(init!.method).toBe("POST");
    expect((init!.headers as Record<string, string>)["content-type"]).toBe("application/json");
    expect(await askForHint(reply(409, { error: "not enough coins" }))).toEqual({ ok: false, reason: "not enough coins" });
    expect(await askForHint(reply(429, {}))).toEqual({ ok: false, reason: "too many requests, wait a moment" });
    expect(await askForHint(reply(200, { nonsense: true }))).toEqual({ ok: false, reason: "that did not work" });
    expect(await askForHint(async () => { throw new Error("offline"); })).toEqual({ ok: false, reason: "the market cannot be reached" });
  });
});

describe("hintOffer", () => {
  it("offers nothing to a viewer who is not signed in", () => expect(hintOffer(false, true, { coins: 9, hints: 0 })).toBeUndefined());
  it("offers a hint with the price and the number left when it can be bought", () => {
    expect(hintOffer(true, true, { coins: 9, hints: 1 })).toEqual({ label: "Ask for a hint (4 coins, 2 left)" });
  });
  it("says why when it cannot", () => {
    expect(hintOffer(true, false, { coins: 9, hints: 0 })?.reason).toBe("no brief yet");
    expect(hintOffer(true, true, undefined)?.reason).toBe("no elf yet");
    expect(hintOffer(true, true, { coins: 9, hints: 3 })).toEqual({ label: "Ask for a hint (4 coins, 0 left)", reason: "no hints left" });
    expect(hintOffer(true, true, { coins: 3, hints: 0 })?.reason).toBe("not enough coins");
  });
});
