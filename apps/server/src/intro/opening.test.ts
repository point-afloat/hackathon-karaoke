import { afterEach, describe, expect, it } from "vitest";
import { loadAuthConfig } from "../auth/config";
import type { FetchLike } from "../auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "../auth/session";
import { openAvatarStore, type AvatarStore } from "../avatars/store";
import { openBriefStore, type BriefStore } from "../briefs/store";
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
const github: FetchLike = async (url, init) => {
  if (url.includes("access_token")) return new Response(JSON.stringify({ access_token: `token-${new URLSearchParams(String(init?.body)).get("code")}` }));
  const login = String((init?.headers as Record<string, string>)["authorization"]).replace("Bearer token-code-", "");
  return new Response(JSON.stringify({ id: IDS[login], login }));
};

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
let briefs: BriefStore | undefined;
let avatars: AvatarStore | undefined;
afterEach(async () => {
  await started?.market.close();
  briefs?.close();
  avatars?.close();
  started = briefs = avatars = undefined;
});

async function start(seed?: (briefs: BriefStore, avatars: AvatarStore) => void, skipIntro = false) {
  briefs = openBriefStore(":memory:");
  avatars = openAvatarStore(":memory:");
  seed?.(briefs, avatars);
  started = await startTestMarket({
    tree: { start: "09:00", end: "14:00", slotMinutes: 60, tz: "Europe/Berlin", players: 2 },
    auth: { config, fetch: github, randomState: () => "st" },
    briefs: { store: briefs, now: () => 5000 },
    avatars: { store: avatars },
    ...(skipIntro ? { skipIntro: true } : {}),
  });
  const s = started;
  const signIn = async (login: string) => {
    const cb = await fetch(`${s.url}/auth/callback?code=code-${login}&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
    return cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
  };
  const post = (path: string, cookie: string, body?: unknown) =>
    fetch(`${s.url}${path}`, { method: "POST", headers: { cookie, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const state = async (cookie: string) =>
    ((await (await fetch(`${s.url}/api/state`, { headers: { cookie } })).json()) as { state: { Stalls: unknown[]; visitors: number; market?: { open: boolean; started?: boolean }; befana?: { endTick?: number } } }).state;
  const tick = (n = 1) => s.time.advance(1000 * n);
  return { signIn, post, state, tick };
}
const ELF = { look: 0, hat: 1, scarf: 2, coat: 3 };

describe("the opening of a day", () => {
  it("goes in order: closed, La Befana, briefs, market open with closed stalls, elves, first stall", async () => {
    const { signIn, post, state, tick } = await start();
    const alice = await signIn("alice");
    const bob = await signIn("bob");

    tick(5);
    const closed = await state(alice);
    expect(closed).toMatchObject({ visitors: 0, market: { open: false } });
    expect(closed.befana).toBeUndefined();

    await post("/api/ready", alice);
    await post("/api/ready", bob);
    tick(2);
    let s = await state(alice);
    expect(s.befana).toBeDefined();
    expect(s.market?.open).toBe(false);

    await post("/api/brief", alice);
    await post("/api/brief/continue", alice);
    tick(40);
    expect((await state(alice)).market?.open).toBe(false); // bob has not come to her yet
    await post("/api/brief", bob);
    tick(5);
    expect((await state(alice)).market?.open).toBe(false); // he has taken it but is still reading
    await post("/api/brief/continue", bob);
    tick(2);
    s = await state(alice);
    expect(s.market).toMatchObject({ open: true, started: false });
    expect(s.Stalls).toHaveLength(0);
    expect(s.befana?.endTick).toBeDefined(); // she says goodbye

    await post("/api/avatar", alice, ELF);
    tick(80);
    expect((await state(alice)).Stalls).toHaveLength(0); // bob has no elf yet
    await post("/api/avatar", bob, ELF);
    tick(2);
    s = await state(alice);
    expect(s.market).toMatchObject({ open: true, started: true });
    expect(s.Stalls).toHaveLength(1);
  });

  it("makes returning players, who already have a brief and an elf, come to La Befana too, and gives the elves a little time", async () => {
    const { signIn, post, state, tick } = await start((b, a) => {
      for (const [login, id] of Object.entries(IDS)) {
        b.save({ userId: id, login, brief: { articles: [] } as never, riddle: "r", drawnAt: 1 });
        a.save(id, login, ELF, 1);
      }
    });
    const alice = await signIn("alice");
    const bob = await signIn("bob");
    await post("/api/ready", alice);
    await post("/api/ready", bob);
    tick(5);
    let s = await state(alice);
    expect(s.befana).toBeDefined();
    expect(s.market?.open).toBe(false); // an old brief does not count: they have not come to her
    await post("/api/brief", alice);
    await post("/api/brief", bob);
    await post("/api/brief/continue", alice);
    await post("/api/brief/continue", bob);
    tick(10);
    expect((await state(alice)).market?.open).toBe(false); // she stays and calls for a while: the surprises come at tick 30
    tick(20);
    s = await state(alice);
    expect(s.market).toMatchObject({ open: true, started: false });
    expect(s.Stalls).toHaveLength(0);
    tick(5);
    expect((await state(alice)).Stalls).toHaveLength(0); // the elves can be changed first
    tick(40);
    s = await state(alice);
    expect(s.market).toMatchObject({ open: true, started: true });
    expect(s.Stalls).toHaveLength(1);
  });

  it("opens the market after the fallback when a player never takes their brief", async () => {
    const { signIn, post, state, tick } = await start();
    const alice = await signIn("alice");
    const bob = await signIn("bob");
    await post("/api/ready", alice);
    await post("/api/ready", bob);
    await post("/api/brief", alice);
    tick(40);
    expect((await state(alice)).market?.open).toBe(false);
    tick(15);
    expect((await state(alice)).market?.open).toBe(true);
  });
});

describe("SKIP_INTRO", () => {
  it("starts the day with the market open and the first stall opening at once, with no Befana and nobody ready", async () => {
    const { signIn, state, tick } = await start(undefined, true);
    const alice = await signIn("alice");
    tick(3);
    const s = await state(alice);
    expect(s.market).toMatchObject({ open: true, started: true });
    expect(s.befana).toBeUndefined();
    expect(s.Stalls.length).toBeGreaterThanOrEqual(1);
    const ready = (await (await fetch(`${started!.url}/api/ready`, { headers: { cookie: alice } })).json()) as { open: boolean };
    expect(ready.open).toBe(true);
  });
});

describe("drawing a brief again", () => {
  it("is possible from the first opening of the brief, until La Befana leaves", async () => {
    const { signIn, post, state, tick } = await start();
    const alice = await signIn("alice");
    const bob = await signIn("bob");
    const reroll = async (c: string) => (await post("/api/brief/reroll", c)).status;
    const left = async (c: string) => ((await (await fetch(`${started!.url}/api/brief`, { headers: { cookie: c } })).json()) as { rerollsLeft: number }).rerollsLeft;
    await post("/api/ready", alice);
    await post("/api/ready", bob);
    tick(5);
    await post("/api/brief", alice);
    expect(await left(alice)).toBeGreaterThan(0); // open at once with the first brief
    expect(await reroll(alice)).toBe(200);
    tick(30);
    await post("/api/brief", bob);
    await post("/api/brief/continue", alice);
    await post("/api/brief/continue", bob);
    tick(3);
    expect((await state(alice)).market?.open).toBe(true); // everyone has pressed continue: she sets off
    expect(await reroll(alice)).toBe(200); // she is still there for a few ticks
    tick(10);
    expect(await reroll(alice)).toBe(409); // and now she has gone
    expect(await left(alice)).toBe(0);
  });
});

describe("pressing continue", () => {
  it("needs a session and a brief, and only counts the one who pressed", async () => {
    const { signIn, post } = await start();
    const alice = await signIn("alice");
    expect((await fetch(`${started!.url}/api/brief/continue`, { method: "POST" })).status).toBe(401);
    expect((await post("/api/brief/continue", alice)).status).toBe(409); // no brief yet
    await post("/api/brief", alice);
    expect((await post("/api/brief/continue", alice)).status).toBe(200);
  });
});
