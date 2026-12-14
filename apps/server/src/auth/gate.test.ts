import { afterEach, describe, expect, it } from "vitest";
import { workerIdFor } from "../hookEvents";
import { loadAuthConfig } from "./config";
import type { FetchLike } from "./github";
import { SESSION_COOKIE, STATE_COOKIE } from "./session";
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
  if (url.includes("access_token")) return new Response(JSON.stringify({ access_token: `token-${new URLSearchParams(String(init?.body)).get("code")}` }));
  const login = String((init?.headers as Record<string, string>)["authorization"]).replace("Bearer token-code-", "");
  return new Response(JSON.stringify({ id: IDS[login], login }));
};

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
afterEach(async () => {
  await started?.market.close();
  started = undefined;
});

const withSignIn = async () => (started = await startTestMarket({ auth: { config, fetch: fakeGitHub, randomState: () => "st" } }));
async function signIn(s: Started, login: string): Promise<string> {
  const cb = await fetch(`${s.url}/auth/callback?code=code-${login}&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
  return cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
}
const hook = (s: Started, player: string) =>
  fetch(`${s.url}/api/event`, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer secret" }, body: JSON.stringify({ event: "PostToolUse", player, session: "s" }) });
const ids = (s: Started) => s.market.run.state().Workers.map((w) => w.id);

describe("the market needs a session when sign-in is on", () => {
  it.each(["/api/state", "/api/players"])("answers 401 on %s without a session, with nothing of the market", async (path) => {
    const s = await withSignIn();
    const res = await fetch(`${s.url}${path}`);
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: "not signed in" });
  });

  it("answers 401 on the stream without a session and 200 with one", async () => {
    const s = await withSignIn();
    expect((await fetch(`${s.url}/api/stream`)).status).toBe(401);
    const cookie = await signIn(s, "alice");
    const res = await fetch(`${s.url}/api/stream`, { headers: { cookie } });
    expect(res.status).toBe(200);
    await res.body?.cancel();
  });

  it("answers 200 with the snapshot for a signed-in player", async () => {
    const s = await withSignIn();
    const res = await fetch(`${s.url}/api/state`, { headers: { cookie: await signIn(s, "alice") } });
    expect(res.status).toBe(200);
    expect((await res.json()).state.Workers).toBeDefined();
  });

  it("rejects a forged or expired-looking session", async () => {
    const s = await withSignIn();
    const res = await fetch(`${s.url}/api/state`, { headers: { cookie: `${SESSION_COOKIE}=forged.value` } });
    expect(res.status).toBe(401);
  });

  it("keeps the page, the health check and the sign-in routes public", async () => {
    const s = await withSignIn();
    expect((await fetch(`${s.url}/health`)).status).toBe(200);
    expect((await fetch(`${s.url}/auth/login`, { redirect: "manual" })).status).toBe(302);
    expect((await fetch(`${s.url}/api/me`)).status).toBe(401); // its own answer: the page asks it
    const page = await fetch(`${s.url}/`);
    expect([200, 404]).toContain(page.status); // 404 only when the test has no viewer files
  });

  it("leaves the routes open when sign-in is not configured", async () => {
    started = await startTestMarket();
    expect((await fetch(`${started.url}/api/state`)).status).toBe(200);
    expect((await fetch(`${started.url}/api/players`)).status).toBe(200);
  });
});

describe("a valid session brings the player's elf", () => {
  it("queues one join the first time a session is seen, and none for a second sight", async () => {
    const s = await withSignIn();
    const cookie = await signIn(s, "alice");
    expect(ids(s)).not.toContain(workerIdFor("alice")); // applied in the next tick
    await fetch(`${s.url}/api/me`, { headers: { cookie } });
    s.time.advance(1000);
    expect(ids(s)).toContain(workerIdFor("alice"));
    await fetch(`${s.url}/api/me`, { headers: { cookie } });
    await fetch(`${s.url}/api/state`, { headers: { cookie } });
    s.time.advance(1000);
    expect(ids(s).filter((id) => id === workerIdFor("alice"))).toHaveLength(1);
  });

  it("lists the signed-in player with their picture address", async () => {
    const s = await withSignIn();
    const cookie = await signIn(s, "alice");
    const body = (await (await fetch(`${s.url}/api/players`, { headers: { cookie } })).json()) as { players: { name: string }[] };
    expect(body.players.map((p) => p.name)).toEqual(["alice"]);
  });

  it("does not bring an elf for a failed sign-in", async () => {
    const s = await withSignIn();
    await fetch(`${s.url}/auth/callback?code=code-mallory&state=wrong`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
    s.time.advance(1000);
    expect(ids(s)).toHaveLength(1); // only the starting worker
  });
});

describe("hook events with sign-in on", () => {
  it("accepts an event of a player who has not signed in, but joins nobody and lists nobody", async () => {
    const s = await withSignIn();
    expect((await hook(s, "alice")).status).toBe(202);
    s.time.advance(1000);
    expect(ids(s)).toHaveLength(1); // only the starting worker
    const cookie = await signIn(s, "bob");
    const body = (await (await fetch(`${s.url}/api/players`, { headers: { cookie } })).json()) as { players: { name: string }[] };
    expect(body.players.map((p) => p.name)).toEqual(["bob"]); // alice never signed in
  });

  it("still answers 401 for a missing token and 400 for a broken body", async () => {
    const s = await withSignIn();
    expect((await fetch(`${s.url}/api/event`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status).toBe(401);
    const bad = await fetch(`${s.url}/api/event`, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer secret" }, body: "{nope" });
    expect(bad.status).toBe(400);
  });

  it("brings the elf when the player signs in after the first events", async () => {
    const s = await withSignIn();
    await hook(s, "alice");
    s.time.advance(1000);
    expect(ids(s)).not.toContain(workerIdFor("alice"));
    await signIn(s, "alice").then((cookie) => fetch(`${s.url}/api/me`, { headers: { cookie } }));
    s.time.advance(1000);
    expect(ids(s)).toContain(workerIdFor("alice"));
  });

  it("keeps one elf when a signed-in player's events keep coming, whatever the spelling", async () => {
    const s = await withSignIn();
    await fetch(`${s.url}/api/me`, { headers: { cookie: await signIn(s, "alice") } });
    await hook(s, "Alice");
    await hook(s, "ALICE");
    s.time.advance(1000);
    expect(ids(s).filter((id) => id === workerIdFor("alice"))).toHaveLength(1);
  });

  it("does not release a signed-in player's elf when their session ends", async () => {
    const s = await withSignIn();
    await signIn(s, "alice").then((cookie) => fetch(`${s.url}/api/me`, { headers: { cookie } }));
    await fetch(`${s.url}/api/event`, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer secret" }, body: JSON.stringify({ event: "SessionEnd", player: "alice", session: "s" }) });
    s.time.advance(2000);
    expect(ids(s)).toContain(workerIdFor("alice"));
  });
});

describe("hook events with sign-in off", () => {
  it("join the player as before", async () => {
    started = await startTestMarket();
    await hook(started, "alice");
    started.time.advance(1000);
    expect(ids(started)).toContain(workerIdFor("alice"));
  });
});
