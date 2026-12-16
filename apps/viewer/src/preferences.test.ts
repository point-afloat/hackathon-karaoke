import { describe, expect, it } from "vitest";
import { KIND_LABELS, draftFrom, loadPreferences, move, savePreferences, toRequest, toggleNever, type Draft } from "./preferences";

const KINDS = ["refill", "polish_stall", "decorate_square"];
const body = (extra: Record<string, unknown> = {}) => ({ kinds: KINDS, order: [], refused: [], coins: 12.7, stamina: 80.4, ...extra });
const names = (d: Draft) => d.rows.map((r) => (r.never ? `!${r.kind}` : r.kind));

describe("labels", () => {
  it("name the new kinds", () => {
    expect(KIND_LABELS["pet_cat"]).toBe("Pet a cat");
    expect(KIND_LABELS["help_visitor"]).toBe("Help a visitor");
  });
});

describe("draftFrom", () => {
  it("starts with the more valuable kinds first when nothing is set", () => {
    const d = draftFrom(body())!;
    expect(names(d)).toEqual(["decorate_square", "polish_stall", "refill"]);
    expect([d.coins, d.stamina]).toEqual([12, 80]);
  });

  it("puts the player's own order first, the rest by value, and refused kinds last as never", () => {
    const d = draftFrom(body({ order: ["refill"], refused: ["decorate_square"] }))!;
    expect(names(d)).toEqual(["refill", "polish_stall", "!decorate_square"]);
  });

  it("ignores kinds it does not know and repeated ones", () => {
    const d = draftFrom(body({ order: ["nope", "refill"], refused: ["refill", "polish_stall"] }))!;
    expect(names(d)).toEqual(["refill", "decorate_square", "!polish_stall"]);
  });

  it("gives nothing for a broken answer", () => {
    for (const bad of [null, 3, {}, { kinds: [] }]) expect(draftFrom(bad)).toBeUndefined();
  });
});

describe("ordering", () => {
  const d = draftFrom(body())!;
  it("moves a row up and down", () => {
    expect(names(move(d, "refill", -1))).toEqual(["decorate_square", "refill", "polish_stall"]);
    expect(names(move(d, "decorate_square", 1))).toEqual(["polish_stall", "decorate_square", "refill"]);
  });
  it("keeps the ends and unknown kinds where they are", () => {
    expect(move(d, "decorate_square", -1)).toBe(d);
    expect(move(d, "refill", 1)).toBe(d);
    expect(move(d, "x", 1)).toBe(d);
  });
  it("does not change the draft it was given", () => {
    move(d, "refill", -1);
    expect(names(d)).toEqual(["decorate_square", "polish_stall", "refill"]);
  });
});

describe("never", () => {
  const d = draftFrom(body())!;
  it("moves a kind out of the order to the end, and back", () => {
    const never = toggleNever(d, "decorate_square");
    expect(names(never)).toEqual(["polish_stall", "refill", "!decorate_square"]);
    expect(names(toggleNever(never, "decorate_square"))).toEqual(["polish_stall", "refill", "decorate_square"]);
  });
  it("can refuse everything", () => {
    const all = toggleNever(toggleNever(toggleNever(d, "refill"), "polish_stall"), "decorate_square");
    expect(toRequest(all)).toEqual({ order: [], refused: ["refill", "polish_stall", "decorate_square"] });
  });
});

describe("toRequest", () => {
  it("lists the kinds to take in order, and the refused ones", () => {
    const d = toggleNever(move(draftFrom(body())!, "refill", -1), "decorate_square");
    expect(toRequest(d)).toEqual({ order: ["refill", "polish_stall"], refused: ["decorate_square"] });
  });
});

const answer = (status: number, json: unknown) => async () => ({ status, ok: status >= 200 && status < 300, json: async () => json });

describe("loadPreferences", () => {
  it("is signed out on 401", async () => {
    expect(await loadPreferences(answer(401, { error: "not signed in" }))).toEqual({ kind: "signed-out" });
  });
  it("is ready with a draft on 200", async () => {
    const s = await loadPreferences(answer(200, body()));
    expect(s.kind).toBe("ready");
  });
  it("is unavailable on other answers, a broken body or a network error", async () => {
    expect(await loadPreferences(answer(404, {}))).toEqual({ kind: "unavailable" });
    expect(await loadPreferences(answer(200, { nope: 1 }))).toEqual({ kind: "unavailable" });
    expect(await loadPreferences(async () => { throw new Error("down"); })).toEqual({ kind: "unavailable" });
  });
});

describe("savePreferences", () => {
  const d = draftFrom(body())!;
  it("posts the order and the refused kinds as JSON", async () => {
    let seen: { url: string; init: RequestInit | undefined } | undefined;
    const result = await savePreferences(async (url, init) => { seen = { url, init }; return { status: 202, ok: true, json: async () => ({}) }; }, toggleNever(d, "refill"));
    expect(result.ok).toBe(true);
    expect(seen!.url).toBe("/api/preferences");
    expect(seen!.init!.method).toBe("POST");
    expect(JSON.parse(seen!.init!.body as string)).toEqual({ order: ["decorate_square", "polish_stall"], refused: ["refill"] });
  });
  it("shows the server's message for a refused save", async () => {
    expect(await savePreferences(answer(429, { error: "too many requests" }), d)).toEqual({ ok: false, message: "Not saved: too many requests" });
  });
  it("falls back to the status when the answer has no message", async () => {
    expect(await savePreferences(async () => ({ status: 500, ok: false, json: async () => { throw new Error("x"); } }), d)).toEqual({ ok: false, message: "Not saved: status 500" });
  });
  it("says so when the server cannot be reached", async () => {
    expect((await savePreferences(async () => { throw new Error("down"); }, d)).message).toMatch(/could not be reached/);
  });
});
