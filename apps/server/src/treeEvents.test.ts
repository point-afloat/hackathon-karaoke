import { afterEach, describe, expect, it } from "vitest";
import { loadAuthConfig } from "./auth/config";
import type { FetchLike } from "./auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "./auth/session";
import { treeBin, workerIdFor } from "./hookEvents";
import { startTestMarket } from "./testHelpers";
import { DEFAULT_TREE_SETTINGS } from "./treeSettings";

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
afterEach(async () => {
  await started?.market.close();
  started = undefined;
});

// 16 December 2026 in Berlin is UTC+1, so 08:04 UTC is 09:04 there
const at = (hhmm: string) => Date.parse(`2026-12-16T${hhmm}:00Z`);
const post = (s: Started, body: unknown, token: string | null = "secret") =>
  fetch(`${s.url}/api/event`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
const event = (name: string, player = "Annika", extra: object = {}) => ({ event: name, player, session: "s1", ...extra });
const tree = (s: Started) => s.market.run.state().tree;

describe("treeBin", () => {
  it("is the 5-minute part of the day on the wall clock of the time zone", () => {
    expect(treeBin(at("08:00"), "Europe/Berlin")).toBe(108); // 09:00
    expect(treeBin(at("08:04"), "Europe/Berlin")).toBe(108); // 09:04
    expect(treeBin(at("08:05"), "Europe/Berlin")).toBe(109); // 09:05
    expect(treeBin(at("22:59"), "Europe/Berlin")).toBe(287); // 23:59
    expect(treeBin(at("23:00"), "Europe/Berlin")).toBe(0); // 00:00 the next day
  });

  it("follows the time zone, and uses Berlin when none is given", () => {
    expect(treeBin(at("08:04"), "UTC")).toBe(96);
    expect(treeBin(at("08:04"))).toBe(108);
  });
});

describe("Commit, Stop and SubagentStop", () => {
  it("lights the tree in the bin of the server's clock, once per Commit", async () => {
    started = await startTestMarket({ wallNow: () => at("08:04") });
    expect((await post(started, event("Commit"))).status).toBe(202);
    expect((await post(started, event("Commit"))).status).toBe(202);
    started.time.advance(1000);
    expect(tree(started)?.commits).toEqual({ [workerIdFor("Annika")]: { 108: 2 } });
  });

  it("takes the bin from the server, never from the request", async () => {
    started = await startTestMarket({ wallNow: () => at("08:04") });
    await post(started, event("Commit", "Annika", { bin: 200, time: "2026-12-16T20:00:00Z" }));
    started.time.advance(1000);
    expect(tree(started)?.commits).toEqual({ [workerIdFor("Annika")]: { 108: 1 } });
  });

  it("uses the configured time zone", async () => {
    started = await startTestMarket({ wallNow: () => at("08:04"), tree: { ...DEFAULT_TREE_SETTINGS, tz: "UTC" } });
    await post(started, event("Commit"));
    started.time.advance(1000);
    expect(tree(started)?.commits).toEqual({ [workerIdFor("Annika")]: { 96: 1 } });
  });

  it("hangs an ornament naming the player for Stop and SubagentStop", async () => {
    started = await startTestMarket();
    await post(started, event("Stop", "Annika"));
    await post(started, event("SubagentStop", "Ben"));
    started.time.advance(1000);
    expect(tree(started)?.ornaments).toEqual([workerIdFor("Annika"), workerIdFor("Ben")]);
    expect(tree(started)?.commits).toEqual({});
  });

  it("changes nothing on the tree for the other events, which still join the player", async () => {
    started = await startTestMarket();
    for (const name of ["SessionStart", "UserPromptSubmit", "PostToolUse", "Notification", "StopFailure", "SubagentStart", "SessionEnd"]) {
      expect((await post(started, event(name))).status).toBe(202);
    }
    started.time.advance(1000);
    expect(tree(started)).toBeUndefined();
    expect(started.market.run.state().Workers.map((w) => w.id)).toContain(workerIdFor("Annika"));
  });

  it("changes nothing for a wrong token or a 429", async () => {
    started = await startTestMarket({ wallNow: () => at("08:04"), eventLimits: { perPlayer: { capacity: 1, perSecond: 0.001 } } });
    expect((await post(started, event("Commit"), "wrong")).status).toBe(401);
    expect((await post(started, event("Commit"), null)).status).toBe(401);
    expect((await post(started, event("Commit"))).status).toBe(202);
    expect((await post(started, event("Commit"))).status).toBe(429);
    started.time.advance(1000);
    expect(tree(started)?.commits).toEqual({ [workerIdFor("Annika")]: { 108: 1 } });
  });

  it("answers 400 and changes nothing for a bad body", async () => {
    started = await startTestMarket();
    expect((await post(started, { event: "Commit", session: "s" })).status).toBe(400);
    started.time.advance(1000);
    expect(tree(started)).toBeUndefined();
  });
});

describe("Commit and Stop with sign-in on", () => {
  const settings = loadAuthConfig({
    GITHUB_CLIENT_ID: "id",
    GITHUB_CLIENT_SECRET: "client-secret-value",
    SESSION_SECRET: "a-session-secret-that-is-long-enough!!",
    ALLOWED_GITHUB_USERS: "alice,bob",
    PUBLIC_URL: "http://127.0.0.1:8080",
  });
  if (!settings.enabled) throw new Error("test config must be valid");
  const fakeGitHub: FetchLike = async (url, init) => {
    if (url.includes("access_token")) return new Response(JSON.stringify({ access_token: `token-${new URLSearchParams(String(init?.body)).get("code")}` }));
    const login = String((init?.headers as Record<string, string>)["authorization"]).replace("Bearer token-code-", "");
    return new Response(JSON.stringify({ id: login === "alice" ? 11 : 22, login }));
  };
  const signIn = async (s: Started, login: string) => {
    const cb = await fetch(`${s.url}/auth/callback?code=code-${login}&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
    const cookie = cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
    await fetch(`${s.url}/api/state`, { headers: { cookie } }); // the first request with a session brings the player in
  };

  it("counts only a signed-in player, and answers 202 to the other", async () => {
    started = await startTestMarket({ wallNow: () => at("08:04"), auth: { config: settings.config, fetch: fakeGitHub, randomState: () => "st" } });
    await signIn(started, "alice");
    expect((await post(started, event("Commit", "alice"))).status).toBe(202);
    expect((await post(started, event("Stop", "alice"))).status).toBe(202);
    expect((await post(started, event("Commit", "bob"))).status).toBe(202); // has not signed in
    expect((await post(started, event("Stop", "bob"))).status).toBe(202);
    started.time.advance(1000);
    expect(tree(started)).toEqual({ commits: { [workerIdFor("alice")]: { 108: 1 } }, ornaments: [workerIdFor("alice")] });
  });
});
