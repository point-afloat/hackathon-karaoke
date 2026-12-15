import { afterEach, describe, expect, it } from "vitest";
import { loadAuthConfig } from "../auth/config";
import type { FetchLike } from "../auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "../auth/session";
import { workerIdFor } from "../hookEvents";
import type { MarketServerOptions } from "../server";
import { startTestMarket } from "../testHelpers";

const settings = loadAuthConfig({
  GITHUB_CLIENT_ID: "id",
  GITHUB_CLIENT_SECRET: "client-secret-value",
  SESSION_SECRET: "a-session-secret-that-is-long-enough!!",
  ALLOWED_GITHUB_USERS: "alice,bob",
  PUBLIC_URL: "http://127.0.0.1:8080",
});
if (!settings.enabled) throw new Error("test config must be valid");
const config = settings.config;

const IDS: Record<string, number> = { alice: 11, bob: 22 };
const fakeGitHub: FetchLike = async (url, init) => {
  if (url.includes("access_token")) {
    const code = new URLSearchParams(String(init?.body)).get("code")!;
    return new Response(JSON.stringify({ access_token: `token-${code}` }));
  }
  const login = String((init?.headers as Record<string, string>)["authorization"]).replace("Bearer token-code-", "");
  return new Response(JSON.stringify({ id: IDS[login], login }));
};

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
afterEach(async () => {
  await started?.market.close();
  started = undefined;
});

async function start(eventLimits?: MarketServerOptions["eventLimits"]) {
  started = await startTestMarket({
    auth: { config, fetch: fakeGitHub, randomState: () => "st" },
    ...(eventLimits ? { eventLimits } : {}),
  });
  return started;
}

async function signIn(s: Started, login: string): Promise<string> {
  const cb = await fetch(`${s.url}/auth/callback?code=code-${login}&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
  return cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
}

const get = (s: Started, cookie?: string) => fetch(`${s.url}/api/preferences`, { headers: cookie ? { cookie } : {} });
const post = (s: Started, body: unknown, cookie?: string, headers: Record<string, string> = {}, raw = false) =>
  fetch(`${s.url}/api/preferences`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers },
    body: raw ? (body as string) : JSON.stringify(body),
  });
const worker = (s: Started, login: string) => s.market.run.state().Workers.find((w) => w.id === workerIdFor(login));

describe("GET /api/preferences", () => {
  it("answers 401 without a session", async () => {
    const s = await start();
    expect((await get(s)).status).toBe(401);
  });

  it("shows a player who has no character yet the defaults", async () => {
    const s = await start();
    const res = await get(s, await signIn(s, "alice"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      player: "alice",
      workerId: workerIdFor("alice"),
      joined: false,
      order: [],
      refused: [],
      coins: 0,
      stamina: 100,
      kinds: ["refill", "polish_stall", "decorate_square", "help_visitor", "pet_cat"],
    });
  });

  it("shows the preferences, coins and stamina of the player's own character", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    await post(s, { order: ["decorate_square"], refused: ["refill"] }, cookie);
    s.time.advance(1000);
    const body = (await (await get(s, cookie)).json()) as any;
    expect(body).toMatchObject({ joined: true, order: ["decorate_square"], refused: ["refill"], coins: 5, workerId: workerIdFor("alice") });
    // another player does not see them
    const bob = (await (await get(s, await signIn(s, "bob"))).json()) as any;
    expect(bob).toMatchObject({ player: "bob", joined: false, order: [], refused: [] });
  });
});

describe("POST /api/preferences", () => {
  it("answers 401 without a session and queues nothing", async () => {
    const s = await start();
    expect((await post(s, { order: [], refused: [] })).status).toBe(401);
    s.time.advance(1000);
    expect(s.market.run.state().Workers).toHaveLength(1); // only the starting worker
  });

  it("queues a join and the preferences of the signed-in player's own character, answering 202", async () => {
    const s = await start();
    const res = await post(s, { order: ["polish_stall", "decorate_square"], refused: ["refill"] }, await signIn(s, "alice"));
    expect(res.status).toBe(202);
    expect(worker(s, "alice")).toBeUndefined(); // applied in the next tick
    s.time.advance(1000);
    expect(worker(s, "alice")?.preferences).toEqual({ order: ["polish_stall", "decorate_square"], refused: ["refill"] });
  });

  it("changes only the own character, whatever name the body carries", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    await post(s, { order: ["polish_stall"], refused: [], player: "bob", workerId: workerIdFor("bob") }, cookie);
    s.time.advance(1000);
    expect(worker(s, "alice")?.preferences).toEqual({ order: ["polish_stall"], refused: [] });
    expect(worker(s, "bob")).toBeUndefined();
  });

  it("replaces earlier preferences and may leave one list out", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    await post(s, { order: ["polish_stall"], refused: ["refill"] }, cookie);
    s.time.advance(1000);
    await post(s, { refused: ["decorate_square"] }, cookie);
    s.time.advance(1000);
    expect(worker(s, "alice")?.preferences).toEqual({ order: [], refused: ["decorate_square"] });
  });

  it("does not add a second character for a player whose hook already joined", async () => {
    const s = await start();
    await fetch(`${s.url}/api/event`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer secret" },
      body: JSON.stringify({ event: "SessionStart", player: "Alice", session: "s1" }),
    });
    await post(s, { order: ["polish_stall"], refused: [] }, await signIn(s, "alice"));
    s.time.advance(1000);
    expect(s.market.run.state().Workers.filter((w) => w.id === workerIdFor("alice"))).toHaveLength(1);
  });

  it.each([
    ["an unknown kind", { order: ["sweep"], refused: [] }],
    ["a repeated kind", { order: ["refill", "refill"], refused: [] }],
    ["a kind that is both ordered and refused", { order: ["refill"], refused: ["refill"] }],
    ["an order that is not a list", { order: "refill", refused: [] }],
    ["a list with a number", { order: [3], refused: [] }],
    ["a body that is an array", [] as unknown],
  ])("answers 400 for %s and queues nothing", async (_name, body) => {
    const s = await start();
    expect((await post(s, body, await signIn(s, "alice"))).status).toBe(400);
    s.time.advance(1000);
    expect(worker(s, "alice")?.preferences).toBeUndefined(); // the elf is there since the sign-in, but nothing was set
  });

  it("answers 400 for a body that is not JSON, 413 for one that is too large and 415 for another type", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    expect((await post(s, "{nope", cookie, {}, true)).status).toBe(400);
    expect((await post(s, JSON.stringify({ order: [], refused: [], pad: "x".repeat(20000) }), cookie, {}, true)).status).toBe(413);
    expect((await post(s, "order=refill", cookie, { "content-type": "text/plain" }, true)).status).toBe(415);
  });

  it("refuses a request from another origin", async () => {
    const s = await start();
    const res = await post(s, { order: ["polish_stall"], refused: [] }, await signIn(s, "alice"), { origin: "https://evil.example" });
    expect(res.status).toBe(403);
    s.time.advance(1000);
    expect(worker(s, "alice")?.preferences).toBeUndefined();
  });

  it("applies the per-player rate limit, answering 429 with Retry-After", async () => {
    const s = await start({ perPlayer: { capacity: 2, perSecond: 1 }, global: { capacity: 100, perSecond: 100 } });
    const cookie = await signIn(s, "alice");
    expect((await post(s, { order: [], refused: [] }, cookie)).status).toBe(202);
    expect((await post(s, { order: [], refused: [] }, cookie)).status).toBe(202);
    const limited = await post(s, { order: [], refused: [] }, cookie);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("1");
    expect((await post(s, { order: [], refused: [] }, await signIn(s, "bob"))).status).toBe(202);
  });
});

describe("without sign-in settings", () => {
  it("has no preference routes", async () => {
    started = await startTestMarket();
    expect((await fetch(`${started.url}/api/preferences`)).status).toBe(404);
  });
});

describe("the snapshot", () => {
  it("carries coins, stamina and preferences of every worker, and nothing secret", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    await post(s, { order: ["decorate_square"], refused: [] }, cookie);
    s.time.advance(1000);
    const snap = (await (await fetch(`${s.url}/api/state`, { headers: { cookie } })).json()) as any;
    const alice = snap.state.Workers.find((w: any) => w.id === workerIdFor("alice"));
    expect(alice.preferences).toEqual({ order: ["decorate_square"], refused: [] });
    expect(JSON.stringify(snap)).not.toContain("client-secret-value");
    expect(JSON.stringify(snap)).not.toContain("a-session-secret");
  });
});

describe("the players list and preferences", () => {
  it("lists a signed-in player who set preferences, once they are known", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    await post(s, { order: ["refill"], refused: [] }, cookie);
    const body = (await (await fetch(`${s.url}/api/players`, { headers: { cookie } })).json()) as { players: { name: string }[] };
    expect(body.players.map((p) => p.name)).toEqual(["alice"]);
  });
});
