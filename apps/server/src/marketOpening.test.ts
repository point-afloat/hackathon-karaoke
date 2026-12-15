import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadAuthConfig } from "./auth/config";
import type { FetchLike } from "./auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "./auth/session";
import { parseDebugAction } from "./debugActions";
import { loadMarketSettings } from "./marketSettings";
import { startTestMarket } from "./testHelpers";
import { loadTreeSettings } from "./treeSettings";

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

describe("loadMarketSettings", () => {
  it("has 4 players and 5, 15, 30, 50, 80 by default", () => {
    expect(loadMarketSettings({})).toEqual({ ok: true, settings: { players: 4, playersFrom: "default", stallThresholds: [5, 15, 30, 50, 80] } });
  });
  it("reads MARKET_PLAYERS, and TREE_PLAYERS as the old name when it is not set", () => {
    expect(loadMarketSettings({ MARKET_PLAYERS: "6" })).toMatchObject({ ok: true, settings: { players: 6, playersFrom: "MARKET_PLAYERS" } });
    expect(loadMarketSettings({ TREE_PLAYERS: "3" })).toMatchObject({ ok: true, settings: { players: 3, playersFrom: "TREE_PLAYERS" } });
    expect(loadMarketSettings({ MARKET_PLAYERS: "2", TREE_PLAYERS: "7" })).toMatchObject({ ok: true, settings: { players: 2 } });
  });
  it("shares the number with the tree", () => {
    expect(loadTreeSettings({ MARKET_PLAYERS: "5" })).toMatchObject({ ok: true, settings: { players: 5 } });
    expect(loadTreeSettings({ TREE_PLAYERS: "3" })).toMatchObject({ ok: true, settings: { players: 3 } });
  });
  it.each([
    [{ MARKET_PLAYERS: "0" }, /MARKET_PLAYERS/],
    [{ MARKET_PLAYERS: "9" }, /MARKET_PLAYERS/],
    [{ MARKET_PLAYERS: "x" }, /MARKET_PLAYERS/],
    [{ TREE_PLAYERS: "0" }, /TREE_PLAYERS/],
    [{ MARKET_STALL_THRESHOLDS: "5,5" }, /MARKET_STALL_THRESHOLDS/],
    [{ MARKET_STALL_THRESHOLDS: "10,5" }, /MARKET_STALL_THRESHOLDS/],
    [{ MARKET_STALL_THRESHOLDS: "1,2,3,4,5,6" }, /MARKET_STALL_THRESHOLDS/],
    [{ MARKET_STALL_THRESHOLDS: "a,b" }, /MARKET_STALL_THRESHOLDS/],
    [{ MARKET_STALL_THRESHOLDS: "0,3" }, /MARKET_STALL_THRESHOLDS/],
  ])("names a wrong setting %#", (env, name) => {
    const result = loadMarketSettings(env);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(name);
  });
  it("accepts a short list", () => {
    expect(loadMarketSettings({ MARKET_STALL_THRESHOLDS: " 3, 9 " })).toMatchObject({ ok: true, settings: { stallThresholds: [3, 9] } });
  });
});

describe("the debug action", () => {
  it("open_market becomes the input", () => {
    expect(parseDebugAction({ action: "open_market" })).toEqual({ ok: true, input: { type: "open_market" } });
    expect(parseDebugAction({ action: "open_first_stall" })).toEqual({ ok: true, input: { type: "open_first_stall" } });
    expect(parseDebugAction({ action: "open_first_stall_now" }).ok).toBe(false);
    expect(parseDebugAction("open_first_stall").ok).toBe(false);
    expect(parseDebugAction({ action: "befana" })).toEqual({ ok: true, input: { type: "call_befana" } });
    const stallId = "5555aaaa-0000-4000-8000-000000000005";
    expect(parseDebugAction({ action: "musician", stallId })).toEqual({ ok: true, input: { type: "boost_stall", stallId, reason: "street_musician" } });
    expect(parseDebugAction({ action: "musician" }).ok).toBe(false);
  });
});

describe("a market that waits for its players", () => {
  const settings = loadAuthConfig({
    GITHUB_CLIENT_ID: "id",
    GITHUB_CLIENT_SECRET: "client-secret-value",
    SESSION_SECRET: "a-session-secret-that-is-long-enough!!",
    ALLOWED_GITHUB_USERS: "ann,ben,cy",
    PUBLIC_URL: "http://127.0.0.1:8080",
  });
  if (!settings.enabled) throw new Error("test config must be valid");
  let started: Awaited<ReturnType<typeof startTestMarket>> | undefined;
  afterEach(async () => {
    await started?.market.close();
    started = undefined;
  });

  const start = async (players = 2) => {
    let login = "ann";
    const github: FetchLike = async (url) => (url.includes("access_token") ? json({ access_token: "t" }) : json({ id: 1000 + login.length * 7 + login.charCodeAt(0), login }));
    started = await startTestMarket({ tree: { start: "09:00", end: "14:00", slotMinutes: 60, tz: "Europe/Berlin", players }, auth: { config: settings.config, fetch: github, randomState: () => "st" } });
    const signIn = async (who: string) => {
      login = who;
      const cb = await fetch(`${started!.url}/auth/callback?code=c&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
      return cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
    };
    const ready = (cookie: string, method = "POST", headers: Record<string, string> = {}) => fetch(`${started!.url}/api/ready`, { method, headers: { cookie, ...headers } });
    const state = async (cookie: string) => ((await (await fetch(`${started!.url}/api/state`, { headers: { cookie } })).json()) as { state: { Stalls: unknown[]; market?: { open: boolean; opened: number }; befana?: { startTick: number; endTick?: number } } }).state;
    return { signIn, ready, state };
  };

  it("starts with no stall and a closed market, and keeps a resumed or signed-out-free start as it was", async () => {
    const { signIn, state } = await start();
    const cookie = await signIn("ann");
    const s = await state(cookie);
    expect(s.Stalls).toEqual([]);
    expect(s.market).toEqual({ open: false, opened: 0, tasksDone: 0, started: false });
  });

  it("counts each player once, and the last press calls La Befana and leaves the market closed", async () => {
    const { signIn, ready, state } = await start(2);
    const ann = await signIn("ann");
    const ben = await signIn("ben");
    expect(await (await ready(ann, "GET")).json()).toEqual({ needed: 2, ready: 0, you: false, open: false });
    expect(await (await ready(ann)).json()).toEqual({ needed: 2, ready: 1, you: true, open: false });
    expect(await (await ready(ann)).json()).toEqual({ needed: 2, ready: 1, you: true, open: false });
    started!.time.advance(1000);
    expect((await state(ann)).market?.open).toBe(false);
    expect(await (await ready(ben)).json()).toMatchObject({ ready: 2, you: true, open: true });
    started!.time.advance(1000);
    const s = await state(ann);
    expect(s.market).toMatchObject({ open: false, opened: 0 });
    expect(s.Stalls).toHaveLength(0);
    expect(s.befana).toMatchObject({ startTick: expect.any(Number) });
    expect(s.befana?.endTick).toBeUndefined();
    // a later press changes nothing, and she is not called again
    await ready(ann);
    started!.time.advance(1000);
    expect((await state(ann)).Stalls).toHaveLength(0);
    expect(await (await ready(ben, "GET")).json()).toMatchObject({ open: true });
  });

  it("answers 401 without a session, 403 for another site, and tells nothing about other players", async () => {
    const { signIn, ready } = await start(3);
    const ann = await signIn("ann");
    expect((await ready("", "GET")).status).toBe(401);
    expect((await ready("", "POST")).status).toBe(401);
    expect((await ready(ann, "POST", { origin: "https://evil.example" })).status).toBe(403);
    expect(await (await ready(ann, "GET")).json()).toEqual({ needed: 3, ready: 0, you: false, open: false });
    const body = JSON.stringify(await (await ready(ann)).json());
    expect(body).not.toMatch(/ben|cy/);
  });

  it("answers 404 when sign-in is off, and starts open", async () => {
    started = await startTestMarket();
    expect((await fetch(`${started.url}/api/ready`)).status).toBe(404);
    expect((await fetch(`${started.url}/api/ready`, { method: "POST" })).status).toBe(404);
    const state = ((await (await fetch(`${started.url}/api/state`)).json()) as { state: { Stalls: unknown[]; market?: unknown } }).state;
    expect(state.Stalls).toHaveLength(1);
    expect(state.market).toBeUndefined();
  });

  it("goes on with the opening when the server restarts on the day file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "opening-"));
    const dayFile = join(dir, "day.jsonl");
    try {
      const github: FetchLike = async (url) => (url.includes("access_token") ? json({ access_token: "t" }) : json({ id: 77, login: "ann" }));
      const auth = { config: settings.config, fetch: github, randomState: () => "st" };
      const tree = { start: "09:00", end: "14:00", slotMinutes: 60, tz: "Europe/Berlin", players: 1 };
      const first = await startTestMarket({ dayFile, tree, auth });
      const cb = await fetch(`${first.url}/auth/callback?code=c&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
      const cookie = cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
      await fetch(`${first.url}/api/ready`, { method: "POST", headers: { cookie } });
      first.time.advance(3000);
      await first.market.close();

      started = await startTestMarket({ dayFile, resume: true, tree, auth });
      const cb2 = await fetch(`${started.url}/auth/callback?code=c&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
      const cookie2 = cb2.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
      const snapshot = (await (await fetch(`${started.url}/api/state`, { headers: { cookie: cookie2 } })).json()) as { state: { Stalls: unknown[]; market?: { open: boolean }; befana?: unknown } };
      expect(snapshot.state.market?.open).toBe(false);
      expect(snapshot.state.befana).toBeDefined(); // she is still there
      expect(await (await fetch(`${started.url}/api/ready`, { headers: { cookie: cookie2 } })).json()).toMatchObject({ open: true });
      // the ready set is gone, so the waits decide: the market opens, then its first stall
      const stateOf = async () => ((await (await fetch(`${started!.url}/api/state`, { headers: { cookie: cookie2 } })).json()) as { state: { Stalls: unknown[]; market?: { open: boolean; started?: boolean } } }).state;
      started.time.advance(302_000);
      expect((await stateOf()).market).toMatchObject({ open: true, started: false });
      expect((await stateOf()).Stalls).toHaveLength(0);
      started.time.advance(302_000);
      expect((await stateOf()).market).toMatchObject({ open: true, started: true });
      expect((await stateOf()).Stalls.length).toBeGreaterThanOrEqual(1); // the first is released; the elves' busy work may already have opened more
    } finally {
      await started?.market.close();
      started = undefined;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
