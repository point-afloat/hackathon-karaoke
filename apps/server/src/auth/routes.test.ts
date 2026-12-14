import { afterEach, describe, expect, it, vi } from "vitest";
import { sseReader, startTestMarket } from "../testHelpers";
import { loadAuthConfig, type AuthConfig } from "./config";
import type { FetchLike } from "./github";
import { SESSION_COOKIE, STATE_COOKIE, signSession } from "./session";

const SESSION_SECRET = "a-session-secret-that-is-long-enough!!";
const CLIENT_SECRET = "the-client-secret-value";
const TOKEN = "gho_the_access_token_value";
const CODE = "the-authorization-code-123";

const settings = loadAuthConfig({
  GITHUB_CLIENT_ID: "the-client-id",
  GITHUB_CLIENT_SECRET: CLIENT_SECRET,
  SESSION_SECRET,
  ALLOWED_GITHUB_USERS: "Alice,bob",
  PUBLIC_URL: "http://127.0.0.1:8080",
});
if (!settings.enabled) throw new Error("test config must be valid");
const config: AuthConfig = settings.config;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

// A fake GitHub that knows one user per call, set by the test.
function github(login = "alice", options: { codeFails?: boolean } = {}) {
  const calls: string[] = [];
  const fetchFn: FetchLike = async (url) => {
    calls.push(url);
    if (url.includes("access_token")) return options.codeFails ? json({ error: "bad_verification_code" }) : json({ access_token: TOKEN });
    return json({ id: 4242, login, avatar_url: "https://avatars.githubusercontent.com/u/4242" });
  };
  return { fetchFn, calls };
}

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
afterEach(async () => {
  await started?.market.close();
  started = undefined;
  vi.restoreAllMocks();
});

async function start(fake = github(), now = () => Date.now()) {
  started = await startTestMarket({ auth: { config, fetch: fake.fetchFn, now, randomState: () => "fixed-state-value" } });
  return started;
}

const cookieOf = (res: Response, name: string): string | undefined =>
  res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));
const valueOf = (setCookie: string): string => setCookie.split(";")[0]!.split("=").slice(1).join("=");
const get = (url: string, path: string, cookie?: string) =>
  fetch(url + path, { redirect: "manual", headers: cookie ? { cookie } : {} });

// Signs in through the whole flow and gives back the session cookie header.
async function signIn(s: Started): Promise<string> {
  const login = await get(s.url, "/auth/login");
  const state = valueOf(cookieOf(login, STATE_COOKIE)!);
  const cb = await get(s.url, `/auth/callback?code=${CODE}&state=${state}`, `${STATE_COOKIE}=${state}`);
  return `${SESSION_COOKIE}=${valueOf(cookieOf(cb, SESSION_COOKIE)!)}`;
}

describe("sign-in routes", () => {
  it("login redirects to GitHub with the state, and sets the same state in a cookie", async () => {
    const s = await start();
    const res = await get(s.url, "/auth/login");
    expect(res.status).toBe(302);
    const location = new URL(res.headers.get("location")!);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("state")).toBe("fixed-state-value");
    expect(location.searchParams.get("redirect_uri")).toBe("http://127.0.0.1:8080/auth/callback");
    const cookie = cookieOf(res, STATE_COOKIE)!;
    expect(valueOf(cookie)).toBe("fixed-state-value");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/auth");
  });

  it("the happy path: callback starts a session, redirects home, and /api/me answers with the user", async () => {
    const fake = github("Alice");
    const s = await start(fake);
    const cb = await get(s.url, `/auth/callback?code=${CODE}&state=fixed-state-value`, `${STATE_COOKIE}=fixed-state-value`);
    expect(cb.status).toBe(302);
    expect(cb.headers.get("location")).toBe("/");
    const session = cookieOf(cb, SESSION_COOKIE)!;
    expect(session).toContain("HttpOnly");
    expect(session).toContain("SameSite=Lax");
    expect(session).not.toContain("Secure"); // http address
    expect(cookieOf(cb, STATE_COOKIE)).toContain("Max-Age=0"); // the state is used up

    const me = await get(s.url, "/api/me", `${SESSION_COOKIE}=${valueOf(session)}`);
    expect(me.status).toBe(200);
    expect(await me.json()).toEqual({ id: 4242, login: "Alice", avatar: "https://avatars.githubusercontent.com/u/4242" });
  });

  it("refuses a forged state, a missing state cookie and a missing code, without asking GitHub", async () => {
    const fake = github();
    const s = await start(fake);
    for (const [path, cookie] of [
      [`/auth/callback?code=${CODE}&state=forged`, `${STATE_COOKIE}=fixed-state-value`],
      [`/auth/callback?code=${CODE}&state=fixed-state-value`, undefined],
      [`/auth/callback?code=${CODE}`, `${STATE_COOKIE}=fixed-state-value`],
      [`/auth/callback?state=fixed-state-value`, `${STATE_COOKIE}=fixed-state-value`],
      [`/auth/callback?error=access_denied&state=fixed-state-value`, `${STATE_COOKIE}=fixed-state-value`],
      [`/auth/callback?code=${encodeURIComponent("bad code!")}&state=fixed-state-value`, `${STATE_COOKIE}=fixed-state-value`],
    ] as const) {
      const res = await get(s.url, path, cookie);
      expect(res.status).toBe(400);
      expect(cookieOf(res, SESSION_COOKIE)).toBeUndefined();
    }
    expect(fake.calls).toEqual([]);
  });

  it("refuses a stranger with 403 and no session cookie", async () => {
    const s = await start(github("mallory"));
    const res = await get(s.url, `/auth/callback?code=${CODE}&state=fixed-state-value`, `${STATE_COOKIE}=fixed-state-value`);
    expect(res.status).toBe(403);
    expect(cookieOf(res, SESSION_COOKIE)).toBeUndefined();
  });

  it("compares the allowlist without regard to case", async () => {
    for (const login of ["ALICE", "alice", "Bob"]) {
      const s = await start(github(login));
      const res = await get(s.url, `/auth/callback?code=${CODE}&state=fixed-state-value`, `${STATE_COOKIE}=fixed-state-value`);
      expect(res.status).toBe(302);
      expect(cookieOf(res, SESSION_COOKIE)).toBeDefined();
      await s.market.close();
      started = undefined;
    }
  });

  it("answers 502 without a session when GitHub refuses the code", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const s = await start(github("alice", { codeFails: true }));
    const res = await get(s.url, `/auth/callback?code=${CODE}&state=fixed-state-value`, `${STATE_COOKIE}=fixed-state-value`);
    expect(res.status).toBe(502);
    expect(cookieOf(res, SESSION_COOKIE)).toBeUndefined();
  });

  it("/api/me answers 401 with no cookie, a tampered cookie and an expired one", async () => {
    const s = await start();
    expect((await get(s.url, "/api/me")).status).toBe(401);
    const good = (await signIn(s)).split("=").slice(1).join("=");
    const tampered = good.slice(0, 10) + (good[10] === "A" ? "B" : "A") + good.slice(11);
    expect((await get(s.url, "/api/me", `${SESSION_COOKIE}=${tampered}`)).status).toBe(401);
    const expired = signSession({ id: 1, login: "alice", exp: Math.floor(Date.now() / 1000) - 5 }, SESSION_SECRET);
    expect((await get(s.url, "/api/me", `${SESSION_COOKIE}=${expired}`)).status).toBe(401);
  });

  it("a session ends after 12 hours", async () => {
    let now = 1_800_000_000_000;
    const s = await start(github(), () => now);
    const cookie = await signIn(s);
    now += 12 * 3600 * 1000 - 1000;
    expect((await get(s.url, "/api/me", cookie)).status).toBe(200);
    now += 2000;
    expect((await get(s.url, "/api/me", cookie)).status).toBe(401);
  });

  it("logout clears the cookie, and refuses a foreign origin", async () => {
    const s = await start();
    const cookie = await signIn(s);
    const foreign = await fetch(`${s.url}/auth/logout`, { method: "POST", headers: { cookie, origin: "https://evil.example" } });
    expect(foreign.status).toBe(403);
    expect(cookieOf(foreign, SESSION_COOKIE)).toBeUndefined();

    const res = await fetch(`${s.url}/auth/logout`, { method: "POST", headers: { cookie, origin: s.url } });
    expect(res.status).toBe(200);
    expect(cookieOf(res, SESSION_COOKIE)).toContain("Max-Age=0");
    const plain = await fetch(`${s.url}/auth/logout`, { method: "POST", headers: { cookie } }); // no Origin header: allowed
    expect(plain.status).toBe(200);
  });

  it("answers 404 for every sign-in route when sign-in is not configured", async () => {
    started = await startTestMarket();
    for (const [method, path] of [["GET", "/auth/login"], ["GET", "/auth/callback"], ["POST", "/auth/logout"], ["GET", "/api/me"]] as const) {
      const res = await fetch(started.url + path, { method, redirect: "manual" });
      expect(res.status).toBe(404);
    }
  });

  it("leaves the hook endpoint, the stream and the snapshot as they were", async () => {
    const s = await start();
    expect((await fetch(`${s.url}/api/event`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status).toBe(401);
    const ok = await fetch(`${s.url}/api/event`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer secret" },
      body: JSON.stringify({ event: "SessionStart", player: "Annika", session: "abc-123" }),
    });
    expect(ok.status).toBeLessThan(300);
    const controller = new AbortController();
    const stream = await fetch(`${s.url}/api/stream`, { signal: controller.signal, headers: { cookie: await signIn(s) } });
    expect(stream.status).toBe(200);
    expect((await sseReader(stream).next()).event).toBe("snapshot");
    controller.abort();
  });
});
