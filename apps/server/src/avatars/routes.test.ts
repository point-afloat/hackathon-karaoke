import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadAuthConfig } from "../auth/config";
import type { FetchLike } from "../auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "../auth/session";
import { workerIdFor } from "../hookEvents";
import type { MarketServerOptions } from "../server";
import { startTestMarket } from "../testHelpers";
import { openAvatarStore, type AvatarStore } from "./store";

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
  if (url.includes("access_token")) return new Response(JSON.stringify({ access_token: `token-${new URLSearchParams(String(init?.body)).get("code")}` }));
  const login = String((init?.headers as Record<string, string>)["authorization"]).replace("Bearer token-code-", "");
  return new Response(JSON.stringify({ id: IDS[login], login }));
};

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
let store: AvatarStore | undefined;
const dirs: string[] = [];
afterEach(async () => {
  await started?.market.close();
  store?.close();
  started = undefined;
  store = undefined;
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function start(extra: Partial<MarketServerOptions> = {}, path = ":memory:") {
  store = openAvatarStore(path);
  started = await startTestMarket({ auth: { config, fetch: fakeGitHub, randomState: () => "st" }, avatars: { store }, ...extra });
  return started;
}
async function signIn(s: Started, login: string): Promise<string> {
  const cb = await fetch(`${s.url}/auth/callback?code=code-${login}&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
  return cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
}
const get = (s: Started, cookie?: string) => fetch(`${s.url}/api/avatar`, { headers: cookie ? { cookie } : {} });
const post = (s: Started, body: unknown, cookie?: string, headers: Record<string, string> = {}, raw = false) =>
  fetch(`${s.url}/api/avatar`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers },
    body: raw ? (body as string) : JSON.stringify(body),
  });
const mine = { look: 1, hat: 3, scarf: 0, coat: 5 };

describe("GET /api/avatar", () => {
  it("answers 401 without a session", async () => {
    const s = await start();
    expect((await get(s)).status).toBe(401);
  });

  it("answers 404 for a player without an avatar and 200 with it after a save", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    expect((await get(s, cookie)).status).toBe(404);
    await post(s, mine, cookie);
    const res = await get(s, cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(mine);
  });
});

describe("POST /api/avatar", () => {
  it("answers 401 without a session and stores nothing", async () => {
    const s = await start();
    expect((await post(s, mine)).status).toBe(401);
    expect(store!.all().size).toBe(0);
  });

  it("stores a valid avatar for the signed-in player and answers 200 with it", async () => {
    const s = await start();
    const res = await post(s, mine, await signIn(s, "alice"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(mine);
    expect(store!.get(11)).toEqual(mine);
  });

  it("replaces an earlier avatar", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    await post(s, mine, cookie);
    const next = { look: 3, hat: 7, scarf: 7, coat: 2 };
    expect(await (await post(s, next, cookie)).json()).toEqual(next);
    expect(store!.all().size).toBe(1);
  });

  it("stores only the signed-in player's own, whatever the body names", async () => {
    const s = await start();
    const res = await post(s, { ...mine, login: "bob", userId: 22, id: 22, player: "bob" }, await signIn(s, "alice"));
    expect(res.status).toBe(200);
    expect(store!.get(11)).toEqual(mine);
    expect(store!.get(22)).toBeUndefined();
    expect(Object.keys(await res.json())).toEqual(["look", "hat", "scarf", "coat"]);
  });

  it.each([
    ["look 4", { look: 4, hat: 0, scarf: 0, coat: 0 }],
    ["a colour 8", { look: 0, hat: 8, scarf: 0, coat: 0 }],
    ["a fraction", { look: 0, hat: 1.5, scarf: 0, coat: 0 }],
    ["a string", { look: 0, hat: "1", scarf: 0, coat: 0 }],
    ["a missing field", { look: 0, hat: 0, scarf: 0 }],
    ["an array", []],
    ["null", null],
  ])("answers 400 for %s and stores nothing", async (_name, body) => {
    const s = await start();
    const res = await post(s, body, await signIn(s, "alice"));
    expect(res.status).toBe(400);
    expect(store!.all().size).toBe(0);
  });

  it("answers 400 for a body that is not JSON, 413 for one that is too large and 415 for another type", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    expect((await post(s, "{nope", cookie, {}, true)).status).toBe(400);
    expect((await post(s, JSON.stringify({ ...mine, pad: "x".repeat(20000) }), cookie, {}, true)).status).toBe(413);
    expect((await post(s, "look=1", cookie, { "content-type": "text/plain" }, true)).status).toBe(415);
    expect(store!.all().size).toBe(0);
  });

  it("refuses a request from another origin", async () => {
    const s = await start();
    const res = await post(s, mine, await signIn(s, "alice"), { origin: "https://evil.example" });
    expect(res.status).toBe(403);
    expect(store!.all().size).toBe(0);
  });

  it("applies the per-player rate limit, answering 429 with Retry-After", async () => {
    const s = await start({ eventLimits: { perPlayer: { capacity: 2, perSecond: 1 }, global: { capacity: 100, perSecond: 100 } } });
    const cookie = await signIn(s, "alice");
    expect((await post(s, mine, cookie)).status).toBe(200);
    expect((await post(s, mine, cookie)).status).toBe(200);
    const limited = await post(s, mine, cookie);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("1");
    expect((await post(s, mine, await signIn(s, "bob"))).status).toBe(200);
  });

  it("keeps the avatars across a restart", async () => {
    const dir = mkdtempSync(join(tmpdir(), "avatar-routes-"));
    dirs.push(dir);
    const path = join(dir, "avatars.db");
    const first = await start({}, path);
    await post(first, mine, await signIn(first, "alice"));
    await first.market.close();
    store!.close();
    const second = await start({}, path);
    expect(await (await get(second, await signIn(second, "alice"))).json()).toEqual(mine);
  });
});

describe("the players list and avatars", () => {
  it("carries the avatar of a player who saved one, with its four numbers and nothing else", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    await post(s, mine, cookie);
    const body = (await (await fetch(`${s.url}/api/players`, { headers: { cookie } })).json()) as { players: Record<string, unknown>[] };
    const alice = body.players.find((p) => p.name === "alice")!;
    expect(alice["elf"]).toEqual(mine);
    expect(alice["id"]).toBe(workerIdFor("alice"));
    expect(Object.keys(alice["elf"] as object)).toEqual(["look", "hat", "scarf", "coat"]);
  });

  it("has no elf for a player without an avatar", async () => {
    const s = await start();
    const cookie = await signIn(s, "bob");
    const body = (await (await fetch(`${s.url}/api/players`, { headers: { cookie } })).json()) as { players: Record<string, unknown>[] };
    expect(body.players.find((p) => p.name === "bob")).not.toHaveProperty("elf");
  });

  it("leaks no secrets", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    await post(s, mine, cookie);
    const text = await (await fetch(`${s.url}/api/players`, { headers: { cookie } })).text();
    expect(text).not.toContain("client-secret-value");
    expect(text).not.toContain("a-session-secret");
  });
});

describe("without an avatar store", () => {
  it("has no avatar routes", async () => {
    started = await startTestMarket({ auth: { config, fetch: fakeGitHub, randomState: () => "st" } });
    const cookie = await signIn(started, "alice");
    expect((await get(started, cookie)).status).toBe(404);
  });
});
