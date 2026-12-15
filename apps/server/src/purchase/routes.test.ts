import { createServer, type Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { GOODS } from "../../../../packages/sim/src/goods/goods";
import type { SimInput } from "../../../../packages/sim/src/input/SimInput";
import type { SimState } from "../../../../packages/sim/src/types/simstate";
import { loadAuthConfig } from "../auth/config";
import type { FetchLike } from "../auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "../auth/session";
import { workerIdFor } from "../hookEvents";
import { startTestMarket } from "../testHelpers";
import { createPurchaseRoutes } from "./routes";

const S0 = "5555aaaa-0000-4000-8000-000000000005";
const S1 = "5555aaaa-0000-4000-8000-000000000006";

// The route on its own, with a state we set and a session that is alice (or none).
const servers: Server[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) s.close();
});
async function startRoute(options: { coins?: number; signedIn?: boolean; allowed?: number } = {}) {
  const pushed: SimInput[] = [];
  const alice = workerIdFor("alice");
  const state = {
    seed: 1, tick: 1, SimTasks: [], SimEvents: [], visitors: 0,
    Stalls: [S0, S1].map((id) => ({ id, type: "test", baseAttractiveness: 1, stock: 8, maxStock: 10, modifiers: [] })),
    Workers: [{ id: alice, coins: options.coins ?? 10 }],
  } as unknown as SimState;
  let taken = 0;
  const routes = createPurchaseRoutes({
    sessionOf: () => (options.signedIn === false ? undefined : ({ id: 11, login: "Alice" } as never)),
    state: () => state,
    push: (input) => pushed.push(input),
    take: () => (++taken <= (options.allowed ?? 100) ? { ok: true } : { ok: false, retryAfterMs: 2500 }) as never,
    readBody: async (req) => { let t = ""; for await (const c of req) t += c; return t; },
  });
  const server = createServer((req, res) => {
    const url = new URL(req.url!, "http://x");
    if (routes.matches(req.method!, url.pathname)) void routes.handle(req, res, req.method!);
    else { res.writeHead(404); res.end(); }
  });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = (body: unknown, headers: Record<string, string> = {}, raw = false) =>
    fetch(`${base}/api/purchase`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: raw ? (body as string) : JSON.stringify(body) });
  return { base, post, pushed, alice };
}

describe("GET /api/goods", () => {
  it("lists the catalogue to anyone", async () => {
    const r = await startRoute({ signedIn: false });
    const res = await fetch(`${r.base}/api/goods`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(JSON.parse(JSON.stringify(GOODS)));
  });
});

describe("POST /api/purchase", () => {
  it("pushes a buy_item input for the signed-in player's own elf and answers the coins left", async () => {
    const r = await startRoute({ coins: 10 });
    const res = await r.post({ stallId: S0, itemId: "mulled_wine", workerId: "someone-else", player: "bob" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ coins: 6 });
    expect(r.pushed).toEqual([{ type: "buy_item", workerId: r.alice, stallId: S0, itemId: "mulled_wine" }]);
  });

  it("answers 401 without a session, 403 from another origin, 415 for a wrong type, and pushes nothing", async () => {
    expect((await (await startRoute({ signedIn: false })).post({ stallId: S0, itemId: "candle_lantern" })).status).toBe(401);
    const r = await startRoute();
    expect((await r.post({ stallId: S0, itemId: "candle_lantern" }, { origin: "http://evil.example" })).status).toBe(403);
    expect((await r.post("x", { "content-type": "text/plain" }, true)).status).toBe(415);
    expect(r.pushed).toEqual([]);
  });

  it("answers 429 with a retry hint past the rate limit", async () => {
    const r = await startRoute({ allowed: 1 });
    expect((await r.post({ stallId: S0, itemId: "candle_lantern" })).status).toBe(200);
    const res = await r.post({ stallId: S0, itemId: "candle_lantern" });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("3");
    expect(r.pushed).toHaveLength(1);
  });

  it("answers 400 for a body that is not JSON or lacks the texts", async () => {
    const r = await startRoute();
    expect((await r.post("{nope", {}, true)).status).toBe(400);
    for (const body of [[], null, {}, { stallId: S0 }, { stallId: 1, itemId: "candle_lantern" }]) expect((await r.post(body)).status).toBe(400);
    expect(r.pushed).toEqual([]);
  });

  it.each([
    ["not enough coins", { coins: 3 }, { stallId: S0, itemId: "mulled_wine" }],
    ["not sold here", {}, { stallId: S1, itemId: "mulled_wine" }],
    ["not sold here", {}, { stallId: "nope", itemId: "mulled_wine" }],
    ["not sold here", {}, { stallId: S0, itemId: "unknown" }],
  ])("answers 409 %s and pushes nothing", async (reason, options, body) => {
    const r = await startRoute(options);
    const res = await r.post(body);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: reason });
    expect(r.pushed).toEqual([]);
  });
});

// Through the real server: sign-in, the real state and the real queue.
const settings = loadAuthConfig({
  GITHUB_CLIENT_ID: "id", GITHUB_CLIENT_SECRET: "client-secret-value", SESSION_SECRET: "a-session-secret-that-is-long-enough!!",
  ALLOWED_GITHUB_USERS: "alice", PUBLIC_URL: "http://127.0.0.1:8080",
});
if (!settings.enabled) throw new Error("test config must be valid");
const github: FetchLike = async (url, init) => {
  if (url.includes("access_token")) return new Response(JSON.stringify({ access_token: "token-code-alice" }));
  void init;
  return new Response(JSON.stringify({ id: 11, login: "alice" }));
};

describe("through the market server", () => {
  it("is signed-in only, refuses an elf that does not exist or has too few coins, and serves the goods", async () => {
    const started = await startTestMarket({ auth: { config: settings.config, fetch: github, randomState: () => "st" }, skipIntro: true });
    try {
      const url = started.url;
      expect((await fetch(`${url}/api/goods`)).status).toBe(200);
      expect((await fetch(`${url}/api/purchase`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status).toBe(401);
      const cb = await fetch(`${url}/auth/callback?code=code-alice&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
      const cookie = cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
      started.time.advance(2000); // the first stall opens at once in this market
      const stall = started.market.run.state().Stalls[0]!;
      const buy = () => fetch(`${url}/api/purchase`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ stallId: stall.id, itemId: "mulled_wine" }) });
      expect(await (await buy()).json()).toEqual({ error: "no elf yet" });
      await fetch(`${url}/api/preferences`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ order: [], refused: [] }) });
      started.time.advance(1000);
      expect((await buy()).status).toBe(200); // a new elf starts with 5 coins, the wine costs 4
      started.time.advance(1000);
      const res = await buy(); // 1 coin is left
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: "not enough coins" });
    } finally {
      await started.market.close();
    }
  });
});
