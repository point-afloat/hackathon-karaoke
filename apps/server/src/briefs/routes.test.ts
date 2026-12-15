import { afterEach, describe, expect, it } from "vitest";
import { loadAuthConfig } from "../auth/config";
import type { FetchLike } from "../auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "../auth/session";
import { startTestMarket } from "../testHelpers";
import { loadPool } from "./pool";
import { createBriefRoutes } from "./routes";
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

async function start(options: Record<string, unknown> = {}, withBriefs = true) {
  store = openBriefStore(":memory:");
  started = await startTestMarket({
    auth: { config, fetch: fakeGitHub, randomState: () => "st" },
    skipIntro: true, // no opening, so no handout: a draw is open
    ...(withBriefs ? { briefs: { store, seed: "test-day", now: () => 5000, ...options } } : {}),
  });
  return started;
}

async function signIn(s: Started, login: string): Promise<string> {
  const cb = await fetch(`${s.url}/auth/callback?code=code-${login}&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
  const cookie = cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!;
  return cookie.split(";")[0]!;
}

// The riddle is written after the answer: wait until the condition holds.
async function until(check: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((r) => setTimeout(r, 10));
  expect(check()).toBe(true);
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
    expect(firstBody.brief.kind).toBe("pool");
    for (const field of ["id", "title", "tagline", "constraint"]) expect(typeof firstBody.brief[field]).toBe("string");
    expect(loadPool().briefs.some((b) => b.id === firstBody.brief.id && b.title === firstBody.brief.title)).toBe(true);
    expect(loadPool().constraints).toContain(firstBody.brief.constraint);
    expect(firstBody.hostingRules).toEqual(loadPool().hostingRules);
    expect(firstBody.rerollsLeft).toBe(3);
    expect(typeof firstBody.riddle).toBe("string");
    const second = await draw(s, cookie);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual(firstBody);
    expect(await (await mine(s, cookie)).json()).toEqual(firstBody);
    expect(store!.riddles()).toHaveLength(1);
  });

  it("gives each player only their own brief, and never the same brief or constraint as another", async () => {
    const s = await start();
    const a = (await (await draw(s, await signIn(s, "alice"))).json()) as any;
    const bobCookie = await signIn(s, "bob");
    const b = (await (await draw(s, bobCookie)).json()) as any;
    expect(a.brief.id).not.toBe(b.brief.id);
    expect(a.brief.constraint).not.toBe(b.brief.constraint);
    expect(((await (await mine(s, await signIn(s, "alice"))).json()) as any).brief).toEqual(a.brief);
    expect(((await (await mine(s, bobCookie)).json()) as any).brief).toEqual(b.brief);
  });

  it("draws the same briefs on the same seed, and others on another seed", async () => {
    const run = async (seed: string) => {
      const s = await start({ seed });
      const got = [(await (await draw(s, await signIn(s, "alice"))).json()) as any, (await (await draw(s, await signIn(s, "bob"))).json()) as any].map((x) => `${x.brief.id}|${x.brief.constraint}`);
      await started?.market.close();
      started = undefined;
      store?.close();
      store = undefined;
      return got;
    };
    const first = await run("fixed-seed");
    expect(await run("fixed-seed")).toEqual(first);
    expect(await run("another-seed")).not.toEqual(first);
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
    const s = await start({}, false);
    expect((await fetch(`${s.url}/api/riddles`)).status).toBe(404);
  });
});

describe("the riddle writer of the draw", () => {
  async function startWith(riddle: (b: unknown) => Promise<string>, extra: Record<string, unknown> = {}) {
    return start({ riddle: riddle as never, ...extra });
  }

  it("stores the riddle of the injected writer, written for the title and tagline of the brief only", async () => {
    const seen: any[] = [];
    const s = await startWith(async (b) => { seen.push(b); return "A riddle from somewhere else"; });
    const body = (await (await draw(s, await signIn(s, "alice"))).json()) as any;
    await until(() => store!.riddles()[0]?.riddle === "A riddle from somewhere else");
    expect(Object.keys(seen[0]).sort()).toEqual(["id", "tagline", "title"]);
    expect(seen[0].title).toBe(body.brief.title);
    expect(((await (await mine(s, await signIn(s, "alice"))).json()) as any).riddle).toBe("A riddle from somewhere else");
    expect(store!.riddles()).toEqual([{ login: "alice", riddle: "A riddle from somewhere else" }]);
  });

  it("two simultaneous draws leave one stored brief and give both callers the same one", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const s = await startWith(async () => {
      await gate;
      return "A slow riddle for everyone";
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

  it("two players drawing at the same moment never get the same brief or constraint", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const s = await startWith(async () => { await gate; return "A slow riddle for everyone"; });
    const alice = await signIn(s, "alice");
    const bob = await signIn(s, "bob");
    const pa = draw(s, alice);
    const pb = draw(s, bob);
    release();
    const [a, b] = (await Promise.all([pa, pb])).map((r) => r.json()) as unknown as Promise<any>[];
    const [x, y] = [await a, await b];
    expect(x.brief.id).not.toBe(y.brief.id);
    expect(x.brief.constraint).not.toBe(y.brief.constraint);
  });

  it("answers at once with a generic riddle while the writer is still working, and keeps it if the writer fails", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const s = await startWith(async () => { await gate; throw new Error("boom"); });
    const body = (await (await draw(s, await signIn(s, "alice"))).json()) as any; // does not wait for the writer
    expect(body.riddle.length).toBeGreaterThan(10);
    release();
    await new Promise((r) => setTimeout(r, 30));
    expect(store!.get(11)!.riddle).toBe(body.riddle);
  });
});

describe("drawing again", () => {
  const reroll = (s: Started, cookie?: string, headers: Record<string, string> = {}) =>
    fetch(`${s.url}/api/brief/reroll`, { method: "POST", headers: { ...(cookie ? { cookie } : {}), ...headers } });

  it("needs a session, a brief and the same origin", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    expect((await reroll(s)).status).toBe(401);
    expect((await reroll(s, cookie)).status).toBe(404);
    await draw(s, cookie);
    expect((await reroll(s, cookie, { origin: "https://evil.example" })).status).toBe(403);
    expect((await reroll(s, cookie)).status).toBe(200);
  });

  it("gives another brief and constraint, counts down and then answers 409 with the brief unchanged", async () => {
    const s = await start({ rerolls: 2 });
    const cookie = await signIn(s, "alice");
    const first = (await (await draw(s, cookie)).json()) as any;
    expect(first.rerollsLeft).toBe(2);
    const second = (await (await reroll(s, cookie)).json()) as any;
    expect(second.rerollsLeft).toBe(1);
    expect(second.brief.id).not.toBe(first.brief.id);
    expect(second.brief.constraint).not.toBe(first.brief.constraint);
    const third = (await (await reroll(s, cookie)).json()) as any;
    expect(third.rerollsLeft).toBe(0);
    const refused = await reroll(s, cookie);
    expect(refused.status).toBe(409);
    expect(((await (await mine(s, cookie)).json()) as any).brief).toEqual(third.brief);
    expect(store!.riddles()).toHaveLength(1);
  });

  it("never takes a brief another player holds, and gives the old one back to the pool", async () => {
    const s = await start({ rerolls: 10 });
    const alice = await signIn(s, "alice");
    const bob = await signIn(s, "bob");
    const bobBrief = ((await (await draw(s, bob)).json()) as any).brief;
    await draw(s, alice);
    for (let i = 0; i < 6; i++) {
      const next = ((await (await reroll(s, alice)).json()) as any).brief;
      expect(next.id).not.toBe(bobBrief.id);
      expect(next.constraint).not.toBe(bobBrief.constraint);
    }
  });

  it("writes the riddle again for the new brief", async () => {
    const titles: string[] = [];
    const s = await start({ riddle: (async (b: any) => { titles.push(b.title); return `A riddle number ${titles.length} for ${b.id.length}`; }) as never });
    const cookie = await signIn(s, "alice");
    await draw(s, cookie);
    const again = (await (await reroll(s, cookie)).json()) as any;
    await until(() => store!.get(11)?.riddle === `A riddle number 2 for ${again.brief.id.length}`);
    expect(titles).toHaveLength(2);
  });

  it("refuses a brief of an older shape", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    store!.save({ userId: 11, login: "alice", brief: { product: "a thing", audience: "ghosts", twist: "bows", articles: ["a", "b"] }, riddle: "an old riddle", drawnAt: 1 });
    expect((await reroll(s, cookie)).status).toBe(409);
  });
});

describe("fresh briefs", () => {
  const fresh = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `fresh-${i}`, title: `Fresh brief ${i}`, tagline: `Tagline ${i}.` }));

  it("are asked for once at the first draw, added to the pool and kept in the store", async () => {
    let calls = 0;
    const s = await start({ fresh: async () => { calls++; return fresh(15); } });
    await draw(s, await signIn(s, "alice"));
    await draw(s, await signIn(s, "bob"));
    expect(calls).toBe(1);
    expect(store!.freshBriefs()).toHaveLength(15);
  });

  it("are fetched ahead by the prefetch, once, so the first draw does not wait", async () => {
    let calls = 0;
    const own = openBriefStore(":memory:");
    const routes = createBriefRoutes({ store: own, seed: "test-day", sessionOf: () => undefined, fresh: async () => { calls++; return fresh(15); } });
    routes.prefetch();
    routes.prefetch();
    await until(() => own.freshBriefs().length === 15);
    expect(calls).toBe(1);
    own.close();
  });

  it("are not asked for by the prefetch when none are given, and a failing prefetch is harmless", () => {
    const own = openBriefStore(":memory:");
    createBriefRoutes({ store: own, seed: "test-day", sessionOf: () => undefined }).prefetch();
    createBriefRoutes({ store: own, seed: "test-day", sessionOf: () => undefined, fresh: async () => { throw new Error("boom"); } }).prefetch();
    expect(own.freshBriefs()).toEqual([]);
    own.close();
  });

  it("can be drawn: with a pool of only fresh ones a player gets one", async () => {
    const s = await start({ pool: { ...loadPool(), briefs: fresh(1).map((b) => ({ ...b })) }, fresh: async () => fresh(0) });
    const body = (await (await draw(s, await signIn(s, "alice"))).json()) as any;
    expect(body.brief.id).toBe("fresh-0");
  });

  it("leave the curated pool when the call fails, and the draw still works", async () => {
    const s = await start({ fresh: async () => { throw new Error("boom"); } });
    const res = await draw(s, await signIn(s, "alice"));
    expect(res.status).toBe(201);
    expect(store!.freshBriefs()).toEqual([]);
  });

  it("are not asked for when none are given (fresh briefs off)", async () => {
    const s = await start();
    expect((await draw(s, await signIn(s, "alice"))).status).toBe(201);
    expect(store!.freshBriefs()).toEqual([]);
  });
});

describe("briefs of the older shapes", () => {
  it("are returned as stored, with the hosting rules for the problem kind and without for the parts kind", async () => {
    const s = await start();
    const cookie = await signIn(s, "alice");
    const old = { product: "a thing", audience: "ghosts", twist: "bows", articles: ["a", "b"] };
    store!.save({ userId: 11, login: "alice", brief: old, riddle: "an old riddle", drawnAt: 1 });
    expect(await (await mine(s, cookie)).json()).toEqual({ brief: old, riddle: "an old riddle", drawnAt: 1 });
    const again = await draw(s, cookie);
    expect(again.status).toBe(200);
    expect(((await again.json()) as any).brief).toEqual(old);
  });
});
