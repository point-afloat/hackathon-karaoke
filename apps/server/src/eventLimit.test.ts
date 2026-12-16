import { afterEach, describe, expect, it } from "vitest";
import { sseReader, startTestMarket } from "./testHelpers";

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
afterEach(async () => {
  await started?.market.close();
  started = undefined;
});

const post = (s: Started, body: unknown, token: string | null = "secret", raw = false) =>
  fetch(`${s.url}/api/event`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: raw ? (body as string) : JSON.stringify(body),
  });

const tool = (player: string, session = "s1") => ({ event: "PostToolUse", player, session });
const small = { perPlayer: { capacity: 3, perSecond: 1 }, global: { capacity: 100, perSecond: 100 } };

describe("POST /api/event: rate limit", () => {
  it("answers 429 with Retry-After after a burst from one player, and others are unaffected", async () => {
    started = await startTestMarket({ eventLimits: small });
    for (let i = 0; i < 3; i++) expect((await post(started, tool("Annika"))).status).toBe(202);
    const limited = await post(started, tool("Annika"));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("1");
    expect(limited.headers.get("cache-control")).toBe("no-store");
    expect(await limited.json()).toEqual({ error: "too many events" });
    expect((await post(started, tool("Bruno"))).status).toBe(202);
  });

  it("does not let a limited call reach the sim", async () => {
    started = await startTestMarket({ eventLimits: small });
    const events = sseReader(await fetch(`${started.url}/api/stream`));
    await events.next(); // snapshot
    for (let i = 0; i < 3; i++) await post(started, tool("Annika")); // each joins Annika's character
    expect((await post(started, { event: "SessionStart", player: "Annika", session: "late" })).status).toBe(429);
    started.time.advance(1000); // the next tick takes the inputs
    const frame = (await events.next()).data;
    expect(frame.events.filter((e: any) => e.type === "worker_join")).toHaveLength(3); // not 4
    expect(started.market.run.state().Workers).toHaveLength(2); // the starting worker and Annika
  });

  it("accepts calls again when time has passed", async () => {
    started = await startTestMarket({ eventLimits: small });
    for (let i = 0; i < 4; i++) await post(started, tool("Annika"));
    expect((await post(started, tool("Annika"))).status).toBe(429);
    started.time.advance(1000);
    expect((await post(started, tool("Annika"))).status).toBe(202);
  });

  it("treats player names that differ in case as one player", async () => {
    started = await startTestMarket({ eventLimits: small });
    for (const name of ["annika", "ANNIKA", "Annika"]) expect((await post(started, tool(name))).status).toBe(202);
    expect((await post(started, tool("aNNika"))).status).toBe(429);
  });

  it("refuses a flood across all players before reading the body", async () => {
    started = await startTestMarket({ eventLimits: { global: { capacity: 2, perSecond: 1 } } });
    expect((await post(started, tool("A"))).status).toBe(202);
    expect((await post(started, tool("B"))).status).toBe(202);
    // not even valid JSON: the global cap answers first, so it is 429 and not 400
    expect((await post(started, "{nope", "secret", true)).status).toBe(429);
  });

  it("counts a bad body against the global cap only", async () => {
    started = await startTestMarket({ eventLimits: { ...small, global: { capacity: 100, perSecond: 100 } } });
    for (let i = 0; i < 5; i++) expect((await post(started, "{nope", "secret", true)).status).toBe(400);
    for (let i = 0; i < 3; i++) expect((await post(started, tool("Annika"))).status).toBe(202);
  });

  it("answers 401 for a wrong token without using any allowance", async () => {
    started = await startTestMarket({ eventLimits: { global: { capacity: 1, perSecond: 1 }, perPlayer: small.perPlayer } });
    for (let i = 0; i < 5; i++) expect((await post(started, tool("Annika"), "wrong")).status).toBe(401);
    expect((await post(started, tool("Annika"))).status).toBe(202); // the one global token is still there
  });

  it("answers 429 for a new player when too many players are tracked", async () => {
    started = await startTestMarket({ eventLimits: { ...small, maxPlayers: 2 } });
    expect((await post(started, tool("A"))).status).toBe(202);
    expect((await post(started, tool("B"))).status).toBe(202);
    expect((await post(started, tool("C"))).status).toBe(429);
    expect((await post(started, tool("A"))).status).toBe(202);
  });

  it("has defaults that let a busy team through", async () => {
    started = await startTestMarket();
    for (let i = 0; i < 30; i++) expect((await post(started, tool("Annika"))).status).toBe(202);
    expect((await post(started, tool("Annika"))).status).toBe(429);
  });
});
