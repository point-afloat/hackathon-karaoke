import { createServer, type Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import type { SimInput } from "../../../../packages/sim/src/input/SimInput";
import type { SimState } from "../../../../packages/sim/src/types/simstate";
import { workerIdFor } from "../hookEvents";
import { createHintRoutes } from "./hintRoutes";
import { loadPool } from "./pool";
import { openBriefStore, type BriefStore } from "./store";

const pool = loadPool();
const pick = (id: string) => ({ kind: "pool" as const, id, title: `Title ${id}`, tagline: "tag", constraint: "a constraint" });
const alice = workerIdFor("alice");

const servers: Server[] = [];
const stores: BriefStore[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) s.close();
  for (const s of stores.splice(0)) s.close();
});

// The route with a fake sim: `takes` says whether a pushed buy_hint is applied (the coins are taken and the counter rises) after `delayMs`.
async function start(options: { coins?: number; hints?: number; brief?: boolean; signedIn?: boolean; takes?: boolean; delayMs?: number; allowed?: number; write?: (n: number, have: string[]) => Promise<string>; waitMs?: number } = {}) {
  const store = openBriefStore(":memory:");
  stores.push(store);
  if (options.brief !== false) store.save({ userId: 11, login: "alice", brief: pick("b1"), riddle: "r", drawnAt: 1, rerolls: 0 });
  const worker = { id: alice, coins: options.coins ?? 10, hints: options.hints ?? 0 } as { id: string; coins: number; hints: number };
  const state = { seed: 1, tick: 1, SimTasks: [], SimEvents: [], Stalls: [], visitors: 0, Workers: [worker] } as unknown as SimState;
  const pushed: SimInput[] = [];
  let taken = 0;
  const routes = createHintRoutes({
    sessionOf: () => (options.signedIn === false ? undefined : ({ id: 11, login: "Alice" } as never)),
    store,
    pool,
    state: () => state,
    push: (input) => {
      pushed.push(input);
      if (options.takes !== false) setTimeout(() => { worker.coins -= 4; worker.hints += 1; }, options.delayMs ?? 5);
    },
    take: () => (++taken <= (options.allowed ?? 100) ? { ok: true } : { ok: false, retryAfterMs: 2500 }) as never,
    readBody: async (req) => { let t = ""; for await (const c of req) t += c; return t; },
    ...(options.write ? { write: async (_b, _u, n, have) => options.write!(n, have) } : {}),
    waitMs: options.waitMs ?? 400,
    pollMs: 5,
  });
  const server = createServer((req, res) => {
    const url = new URL(req.url!, "http://x");
    if (routes.matches(req.method!, url.pathname)) void routes.handle(req, res, req.method!);
    else { res.writeHead(404); res.end(); }
  });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = (body: unknown = {}, headers: Record<string, string> = {}) =>
    fetch(`${base}/api/hint`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
  const get = () => fetch(`${base}/api/hint`);
  return { post, get, pushed, store, worker };
}

describe("POST /api/hint", () => {
  it("takes the coins through the sim, writes and keeps the hint, and answers it with how many are left", async () => {
    const r = await start();
    const res = await r.post({ userId: 99, player: "bob", workerId: "someone-else" }); // nothing in the body counts
    expect(res.status).toBe(200);
    const body = (await res.json()) as { hints: string[]; left: number; price: number };
    expect(body.hints).toHaveLength(1);
    expect(pool.hintFallbacks).toContain(body.hints[0]);
    expect(body).toMatchObject({ left: 2, price: 4 });
    expect(r.pushed).toEqual([{ type: "buy_hint", workerId: alice }]);
    expect(r.store.hintsOf(11, "b1")).toEqual(body.hints);
    expect(r.worker).toMatchObject({ coins: 6, hints: 1 });
  });

  it("uses the writer for the text, gives it the number and the hints held, and keeps a fallback when it throws", async () => {
    const seen: [number, string[]][] = [];
    const r = await start({ write: async (n, have) => { seen.push([n, have]); return `hint number ${n} for you`; } });
    await r.post();
    await r.post();
    expect(seen).toEqual([[1, []], [2, ["hint number 1 for you"]]]);
    const broken = await start({ write: async () => { throw new Error("boom"); } });
    const body = (await (await broken.post()).json()) as { hints: string[] };
    expect(pool.hintFallbacks).toContain(body.hints[0]);
  });

  it("answers 401 without a session, 403 from another origin, 415 for a wrong type, 429 past the limit, and pushes nothing", async () => {
    expect((await (await start({ signedIn: false })).post()).status).toBe(401);
    const r = await start({ allowed: 1 });
    expect((await r.post({}, { origin: "http://evil.example" })).status).toBe(403);
    expect((await r.post("x", { "content-type": "text/plain" })).status).toBe(415);
    expect(r.pushed).toEqual([]);
    const limited = await start({ allowed: 1 });
    expect((await limited.post()).status).toBe(200);
    const res = await limited.post();
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("3");
  });

  it.each([
    ["no brief yet", { brief: false }, 0],
    ["not enough coins", { coins: 3 }, 0],
    ["no hints left", { hints: 3 }, 3], // three bought and three kept
  ])("answers 409 %s, pushes nothing and takes no coins", async (reason, options, kept) => {
    const r = await start(options);
    for (let i = 0; i < kept; i++) r.store.saveHint(11, "b1", `kept ${i}`);
    const res = await r.post();
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: reason });
    expect(r.pushed).toEqual([]);
    expect(r.store.hintCount(11)).toBe(kept);
  });

  it("answers 409 and delivers nothing when the sim does not take the coins in time", async () => {
    const r = await start({ takes: false, waitMs: 60 });
    const res = await r.post();
    expect(res.status).toBe(409);
    expect(r.pushed).toHaveLength(1);
    expect(r.store.hintCount(11)).toBe(0);
  });

  it("lets one request run at a time for a player", async () => {
    const r = await start({ delayMs: 80 });
    const [first, second] = await Promise.all([r.post(), (async () => { await new Promise((x) => setTimeout(x, 20)); return r.post(); })()]);
    expect([first.status, second.status].sort()).toEqual([200, 409]);
    expect(((await (first.status === 409 ? first : second).json()) as { error: string }).error).toBe("busy");
    expect(r.pushed).toHaveLength(1);
    expect(r.worker.hints).toBe(1);
  });

  it("stops at the limit of three over repeated purchases", async () => {
    const r = await start({ coins: 40 });
    for (let i = 0; i < 3; i++) expect((await r.post()).status).toBe(200);
    expect((await r.post()).status).toBe(409);
    expect(r.store.hintsOf(11, "b1")).toHaveLength(3);
    expect(new Set(r.store.hintsOf(11, "b1")).size).toBe(3);
  });
});

describe("a hint that was paid for and not kept", () => {
  it("is delivered by the next request without charging again (POST)", async () => {
    const r = await start({ hints: 1 }); // the sim shows 1 paid, the store holds none
    const res = await r.post();
    expect(res.status).toBe(200);
    expect(r.pushed).toEqual([]);
    expect(r.store.hintsOf(11, "b1")).toHaveLength(1);
    expect(r.worker.coins).toBe(10);
  });

  it("is delivered when the page looks (GET)", async () => {
    const r = await start({ hints: 2 });
    const body = (await (await r.get()).json()) as { hints: string[]; left: number };
    expect(r.pushed).toEqual([]);
    expect(body.left).toBe(1);
    expect(body.hints).toHaveLength(1); // one hint is delivered per look; the next look delivers the other
    expect(((await (await r.get()).json()) as { hints: string[] }).hints).toHaveLength(2);
  });
});

describe("GET /api/hint", () => {
  it("answers 401 without a session", async () => {
    expect((await (await start({ signedIn: false })).get()).status).toBe(401);
  });
  it("shows the owner the hints of the brief held now and how many are left, and none for a player without a brief", async () => {
    const r = await start({ hints: 1 });
    r.store.saveHint(11, "b1", "kept hint one");
    expect(await (await r.get()).json()).toEqual({ hints: ["kept hint one"], left: 2, price: 4 });
    const none = await start({ brief: false });
    expect(await (await none.get()).json()).toEqual({ hints: [], left: 3, price: 4 });
  });
  it("keeps the hints after a re-roll but shows only those of the brief held, and does not reset the limit", async () => {
    const r = await start({ hints: 1 });
    r.store.saveHint(11, "b1", "hint for the first brief");
    r.store.replace(11, pick("b2"), "r2", 1);
    expect(await (await r.get()).json()).toEqual({ hints: [], left: 2, price: 4 });
    expect(r.store.hintsOf(11, "b1")).toEqual(["hint for the first brief"]);
    const res = await r.post();
    const body = (await res.json()) as { hints: string[]; left: number };
    expect(body.hints).toHaveLength(1);
    expect(body.left).toBe(1);
  });
});
