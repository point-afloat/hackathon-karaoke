import { describe, expect, it } from "vitest";
import { cardCells, drawNext, loadTombolaState, parseMine, parsePublic, prizeLine } from "./tombola";

const reply = (status: number, body?: unknown) => async () => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => {
    if (body === undefined) throw new Error("no body");
    return body;
  },
});
const ROUTES = (map: Record<string, ReturnType<typeof reply>>) => (url: string, init?: RequestInit) => (map[`${init?.method ?? "GET"} ${url}`] ?? reply(404))();
const PUBLIC = { draws: [5, 9], prizes: [{ tier: "ambo", login: "bob", seq: 2 }] };
const MINE = { organizer: true, card: [[1, 5, 9, 20, 30], [2, 3, 4, 6, 7], [8, 10, 11, 12, 13]], prizes: [{ tier: "ambo", seq: 2, amendment: "Add a hat" }] };

describe("loadTombolaState", () => {
  it("is off when the server does not offer the tombola or cannot be reached", async () => {
    expect(await loadTombolaState(ROUTES({}), true)).toEqual({ kind: "off" });
    expect(await loadTombolaState(async () => { throw new Error("x"); }, false)).toEqual({ kind: "off" });
    expect(await loadTombolaState(ROUTES({ "GET /api/tombola/public": reply(200, { nonsense: 1 }) }), false)).toEqual({ kind: "off" });
  });

  it("shows only the public part to someone signed out, without asking for a card", async () => {
    const asked: string[] = [];
    const fetchFn = (url: string) => { asked.push(url); return reply(200, PUBLIC)(); };
    expect(await loadTombolaState(fetchFn, false)).toEqual({ kind: "ready", draws: [5, 9], prizes: PUBLIC.prizes });
    expect(asked).toEqual(["/api/tombola/public"]);
  });

  it("adds the card, prizes and organizer flag for a signed-in player", async () => {
    const state = await loadTombolaState(ROUTES({ "GET /api/tombola/public": reply(200, PUBLIC), "GET /api/tombola": reply(200, MINE) }), true);
    expect(state).toMatchObject({ kind: "ready", mine: { organizer: true, prizes: [{ tier: "ambo", seq: 2, amendment: "Add a hat" }] } });
  });

  it("still shows the public part when the player's part fails", async () => {
    const state = await loadTombolaState(ROUTES({ "GET /api/tombola/public": reply(200, PUBLIC), "GET /api/tombola": reply(500) }), true);
    expect(state).toEqual({ kind: "ready", draws: [5, 9], prizes: PUBLIC.prizes });
  });
});

describe("parsing", () => {
  it("rejects bad shapes and drops bad prizes", () => {
    expect(parsePublic({ draws: ["x"], prizes: [] })).toBeUndefined();
    expect(parsePublic({ draws: [], prizes: [{ tier: 1 }, null, { tier: "ambo", login: "a", seq: 1 }] })?.prizes).toHaveLength(1);
    expect(parseMine({ card: [[1, "x"]], prizes: [] })).toBeUndefined();
    expect(parseMine({ card: [[1]], prizes: [], organizer: "yes" })?.organizer).toBe(false);
  });
});

describe("drawNext", () => {
  it("says what happened", async () => {
    expect(await drawNext(ROUTES({ "POST /api/tombola/draw": reply(200, { number: 42, seq: 3, prizes: [] }) }))).toBe("Drew 42.");
    expect(await drawNext(ROUTES({ "POST /api/tombola/draw": reply(409, { error: "all numbers are drawn" }) }))).toBe("Not drawn: all numbers are drawn");
    expect(await drawNext(ROUTES({ "POST /api/tombola/draw": reply(500) }))).toBe("Not drawn (500).");
    expect(await drawNext(async () => { throw new Error("x"); })).toBe("Could not reach the server.");
  });
});

describe("card and prize lines", () => {
  it("marks the drawn numbers", () => {
    expect(cardCells([[1, 5], [9, 20]], [5, 9]).map((r) => r.map((c) => c.marked))).toEqual([[false, true], [true, false]]);
  });

  it("names the winner and says only that an envelope flew", () => {
    expect(prizeLine({ tier: "ambo", login: "bob", seq: 2 })).toBe("Ambo: a sealed envelope flew to the stall of bob (draw 2)");
  });
});
