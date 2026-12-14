import { afterEach, describe, expect, it } from "vitest";
import { loadAuthConfig } from "../auth/config";
import type { FetchLike } from "../auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "../auth/session";
import { startTestMarket } from "../testHelpers";
import { loadGenerator } from "./generator";
import { openBriefStore, type BriefStore } from "./store";

const settings = loadAuthConfig({
  GITHUB_CLIENT_ID: "id",
  GITHUB_CLIENT_SECRET: "client-secret-value",
  SESSION_SECRET: "a-session-secret-that-is-long-enough!!",
  ALLOWED_GITHUB_USERS: "alice,bob",
  PUBLIC_URL: "http://127.0.0.1:8080",
});
if (!settings.enabled) throw new Error("test config must be valid");
const config = settings.config;

// A fake GitHub that signs in whoever is named in the code: "code-alice" is alice.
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
let store: BriefStore | undefined;
afterEach(async () => {
  await started?.market.close();
  started = undefined;
  store?.close();
  store = undefined;
});

async function start(random?: () => number, withBriefs = true) {
  store = openBriefStore(":memory:");
  started = await startTestMarket({
    auth: { config, fetch: fakeGitHub, randomState: () => "st" },
    ...(withBriefs ? { briefs: { store, ...(random ? { random } : {}), now: () => 5000 } } : {}),
  });
  return started;
}

async function signIn(s: Started, login: string): Promise<string> {
  const cb = await fetch(`${s.url}/auth/callback?code=code-${login}&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
  const cookie = cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!;
  return cookie.split(";")[0]!;
}

const draw = (s: Started, cookie?: string, headers: Record<string, string> = {}) =>
  fetch(`${s.url}/api/brief`, { method: "POST", headers: { ...(cookie ? { cookie } : {}), ...headers } });
const mine = (s: Started, cookie?: string) => fetch(`${s.url}/api/brief`, { headers: cookie ? { cookie } : {} });

describe("brief routes", () => {
  it("needs a session to read or draw", async () => {
    const s = await start();
    expect((await mine(s)).status).toBe(401);
    expect((await draw(s)).status).toBe(401);
  });

  it("answers 404 before drawing, 201 on the draw, then 200 with the very same brief", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    expect((await mine(s, cookie)).status).toBe(404);
    const first = await draw(s, cookie);
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as any;
    expect(firstBody.brief.kind).toBe("problem");
    for (const field of ["service", "item", "verb", "tech", "title", "problem", "question"]) expect(typeof firstBody.brief[field]).toBe("string");
    expect(firstBody.brief.absurd).toHaveLength(2);
    expect(firstBody.brief.constraints).toHaveLength(3);
    expect(firstBody.hostingRules).toEqual(loadGenerator().hostingRules);
    expect(typeof firstBody.riddle).toBe("string");
    const second = await draw(s, cookie);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual(firstBody);
    expect(await (await mine(s, cookie)).json()).toEqual(firstBody);
    expect(store!.riddles()).toHaveLength(1);
  });

  it("gives each player only their own brief", async () => {
    // alice draws with all 0s, bob with values near 1: different briefs
    let value = 0;
    const s = await start(() => value);
    const alice = await signIn(s, "alice");
    const bob = await signIn(s, "bob");
    const a = (await (await draw(s, alice)).json()) as any;
    value = 0.99;
    const b = (await (await draw(s, bob)).json()) as any;
    expect(a.brief).not.toEqual(b.brief);
    expect(((await (await mine(s, alice)).json()) as any).brief).toEqual(a.brief);
    expect(((await (await mine(s, bob)).json()) as any).brief).toEqual(b.brief);
  });

  it("refuses a draw from a foreign origin and leaves nothing stored", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    expect((await draw(s, cookie, { origin: "https://evil.example" })).status).toBe(403);
    expect((await draw(s, cookie, { origin: "not a url" })).status).toBe(403);
    expect((await mine(s, cookie)).status).toBe(404);
    expect((await draw(s, cookie, { origin: s.url })).status).toBe(201);
  });

  it("is never cached", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    for (const res of [await draw(s, cookie), await mine(s, cookie), await fetch(`${s.url}/api/riddles`), await mine(s)]) {
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("lists the riddles of everyone with only login and riddle, and needs no session", async () => {
    const s = await start();
    await draw(s, await signIn(s, "alice"));
    await draw(s, await signIn(s, "bob"));
    const res = await fetch(`${s.url}/api/riddles`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { riddles: Record<string, unknown>[] };
    expect(body.riddles.map((r) => r["login"])).toEqual(["alice", "bob"]);
    for (const entry of body.riddles) expect(Object.keys(entry).sort()).toEqual(["login", "riddle"]);
  });

  it("answers 404 for all brief routes when sign-in is off", async () => {
    started = await startTestMarket();
    for (const [method, path] of [["GET", "/api/brief"], ["POST", "/api/brief"], ["GET", "/api/riddles"]] as const) {
      expect((await fetch(started.url + path, { method })).status).toBe(404);
    }
  });

  it("answers 404 when sign-in is on but no brief store is given", async () => {
    const s = await start(undefined, false);
    expect((await fetch(`${s.url}/api/riddles`)).status).toBe(404);
  });
});

const text = (riddle: string) => ({ title: "A title", problem: "One thing. Another thing.", question: "How might we x?", constraints: ["c1", "c2", "c3"], riddle });

describe("the writer of the draw", () => {
  async function startWith(stitch: (i: unknown) => Promise<ReturnType<typeof text>>) {
    store = openBriefStore(":memory:");
    started = await startTestMarket({
      auth: { config, fetch: fakeGitHub, randomState: () => "st" },
      briefs: { store, stitch: stitch as never },
    });
    return started;
  }

  it("stores the text and the riddle of the injected writer, and gives the drawn ingredients to it", async () => {
    const seen: any[] = [];
    const s = await startWith(async (i) => { seen.push(i); return text("A riddle from somewhere else"); });
    const body = (await (await draw(s, await signIn(s, "alice"))).json()) as any;
    expect(body.riddle).toBe("A riddle from somewhere else");
    expect(body.brief).toMatchObject({ kind: "problem", title: "A title", service: seen[0].service, item: seen[0].item, verb: seen[0].verb });
    expect(store!.riddles()).toEqual([{ login: "alice", riddle: "A riddle from somewhere else" }]);
  });

  it("two simultaneous draws leave one stored brief and give both callers the same one", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const s = await startWith(async () => {
      await gate;
      return text("A slow riddle for everyone");
    });
    const cookie = await signIn(s, "alice");
    const a = draw(s, cookie);
    const b = draw(s, cookie);
    release();
    const [ra, rb] = await Promise.all([a, b]);
    expect([ra.status, rb.status].sort()).toEqual([200, 201]);
    expect(((await ra.json()) as any).brief).toEqual(((await rb.json()) as any).brief);
    expect(store!.riddles()).toHaveLength(1);
  });

  it("returns a brief stored in the old shape as it is, without hosting rules, and never draws a new one over it", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    const old = { product: "a thing", audience: "ghosts", twist: "bows", articles: ["a", "b"] };
    store!.save({ userId: 11, login: "alice", brief: old, riddle: "an old riddle", drawnAt: 1 });
    const got = (await (await mine(s, cookie)).json()) as any;
    expect(got).toEqual({ brief: old, riddle: "an old riddle", drawnAt: 1 });
    const again = await draw(s, cookie);
    expect(again.status).toBe(200);
    expect(((await again.json()) as any).brief).toEqual(old);
  });
});
