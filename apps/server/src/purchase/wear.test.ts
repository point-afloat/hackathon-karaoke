import { createServer, type Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import type { SimInput } from "../../../../packages/sim/src/input/SimInput";
import type { SimState } from "../../../../packages/sim/src/types/simstate";
import { workerIdFor } from "../hookEvents";
import { createPurchaseRoutes } from "./routes";

const alice = workerIdFor("alice");
const servers: Server[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) s.close();
});

async function start(options: { signedIn?: boolean; allowed?: number; elf?: boolean; bought?: Record<string, number>; wears?: string[] } = {}) {
  const pushed: SimInput[] = [];
  const state = {
    seed: 1, tick: 1, SimTasks: [], SimEvents: [], visitors: 0, Stalls: [],
    Workers: options.elf === false ? [] : [{ id: alice, coins: 5, bought: options.bought ?? { red_scarf: 1, green_hat: 1, mulled_wine: 1 }, wears: options.wears ?? ["red_scarf"] }],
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
    if (routes.matches(req.method!, url.pathname)) void routes.handle(req, res, req.method!, url.pathname);
    else { res.writeHead(404); res.end(); }
  });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = (body: unknown, headers: Record<string, string> = {}, raw = false) =>
    fetch(`${base}/api/wear`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: raw ? (body as string) : JSON.stringify(body) });
  return { post, pushed };
}

describe("POST /api/wear", () => {
  it("pushes set_worn for the signed-in player's own elf and answers what the elf will wear", async () => {
    const r = await start();
    const off = await r.post({ itemId: "red_scarf", on: false, workerId: "someone-else", player: "bob" });
    expect(off.status).toBe(200);
    expect(await off.json()).toEqual({ wears: [] });
    const on = await r.post({ itemId: "green_hat", on: true });
    expect(await on.json()).toEqual({ wears: ["red_scarf", "green_hat"] });
    expect(r.pushed).toEqual([
      { type: "set_worn", workerId: alice, itemId: "red_scarf", on: false },
      { type: "set_worn", workerId: alice, itemId: "green_hat", on: true },
    ]);
  });

  it("answers 401 without a session, 403 from another origin, 415 for a wrong type, 429 past the limit, 400 for a bad body, and pushes nothing", async () => {
    expect((await (await start({ signedIn: false })).post({ itemId: "red_scarf", on: false })).status).toBe(401);
    const r = await start({ allowed: 10 });
    expect((await r.post({ itemId: "red_scarf", on: false }, { origin: "http://evil.example" })).status).toBe(403);
    expect((await r.post("x", { "content-type": "text/plain" }, true)).status).toBe(415);
    expect((await r.post("{nope", {}, true)).status).toBe(400);
    expect((await r.post({ itemId: "red_scarf" })).status).toBe(400);
    expect((await r.post({ itemId: 4, on: true })).status).toBe(400);
    expect(r.pushed).toEqual([]);
    const limited = await start({ allowed: 1 });
    expect((await limited.post({ itemId: "red_scarf", on: false })).status).toBe(200);
    const res = await limited.post({ itemId: "red_scarf", on: true });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("3");
  });

  it.each([
    ["not bought", { bought: { green_hat: 1 } }, "red_scarf"],
    ["not a cosmetic", {}, "mulled_wine"],
    ["not a cosmetic", {}, "unknown_thing"],
    ["no elf yet", { elf: false }, "red_scarf"],
  ])("answers 409 %s and pushes nothing", async (reason, options, itemId) => {
    const r = await start(options);
    const res = await r.post({ itemId, on: true });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: reason });
    expect(r.pushed).toEqual([]);
  });
});
