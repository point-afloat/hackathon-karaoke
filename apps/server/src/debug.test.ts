import { afterEach, describe, expect, it } from "vitest";
import { createMarketServer } from "./server";
import { sseReader, startTestMarket } from "./testHelpers";

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
afterEach(async () => {
  await started?.market.close();
  started = undefined;
});

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${url}/api/debug`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

// The events of the next tick.
async function nextTickEvents(s: Started) {
  const controller = new AbortController();
  const reader = sseReader(await fetch(`${s.url}/api/stream`, { signal: controller.signal }));
  await reader.next(); // snapshot
  s.time.advance(1000);
  const frame = await reader.next();
  controller.abort();
  return frame.data;
}

describe("debug actions", () => {
  it("add_worker answers 202 with the id and the next tick has the join", async () => {
    started = await startTestMarket({ debug: true });
    const res = await post(started.url, { action: "add_worker" });
    expect(res.status).toBe(202);
    const { workerId } = (await res.json()) as any;
    const frame = await nextTickEvents(started);
    expect(frame.events).toContainEqual(expect.objectContaining({ type: "worker_join", workerId }));
    expect(frame.state.Workers.map((w: any) => w.id)).toContain(workerId);
  });

  it("visitors, create_task and remove_worker each reach the next tick as their event", async () => {
    started = await startTestMarket({ debug: true });
    const state = started.market.run.state();
    const stallId = state.Stalls[0]!.id;
    const workerId = state.Workers[0]!.id;
    expect((await post(started.url, { action: "visitors", delta: 7 })).status).toBe(202);
    expect((await post(started.url, { action: "create_task", stallId })).status).toBe(202);
    expect((await post(started.url, { action: "remove_worker", workerId })).status).toBe(202);
    const frame = await nextTickEvents(started);
    const types = frame.events.map((e: any) => e.type);
    expect(types).toEqual(expect.arrayContaining(["visitor_change", "task_create", "worker_release"]));
    expect(frame.events).toContainEqual(expect.objectContaining({ type: "visitor_change", delta: 7 }));
  });

  it("choir reaches the next tick as a choir with its boosts, and the state keeps it", async () => {
    started = await startTestMarket({ debug: true });
    expect((await post(started.url, { action: "choir" })).status).toBe(202);
    const frame = await nextTickEvents(started);
    expect(frame.events).toContainEqual(expect.objectContaining({ type: "choir" }));
    expect(frame.events).toContainEqual(expect.objectContaining({ type: "stall_boost", reason: "choir_nearby" }));
    expect(frame.state.choir).toMatchObject({ startTick: 0 });
    expect(frame.state.choir.endTick).toBeGreaterThan(frame.state.choir.startTick);
  });

  it("choir is refused without test mode", async () => {
    started = await startTestMarket();
    expect((await post(started.url, { action: "choir" })).status).toBe(404);
    const frame = await nextTickEvents(started);
    expect(frame.events.some((e: any) => e.type === "choir")).toBe(false);
  });

  it("answers 404 and queues nothing when test mode is off", async () => {
    started = await startTestMarket();
    const res = await post(started.url, { action: "visitors", delta: 5 });
    expect(res.status).toBe(404);
    const frame = await nextTickEvents(started);
    expect(frame.events.some((e: any) => e.delta === 5)).toBe(false);
  });

  it("answers 400 for a bad action or body", async () => {
    started = await startTestMarket({ debug: true });
    expect((await post(started.url, { action: "explode" })).status).toBe(400);
    expect((await post(started.url, "{oops")).status).toBe(400);
    expect((await post(started.url, { action: "visitors", delta: 5000 })).status).toBe(400);
  });

  it("answers 413 for a body over the limit", async () => {
    started = await startTestMarket({ debug: true });
    const res = await post(started.url, { action: "add_worker", pad: "x".repeat(9000) });
    expect(res.status).toBe(413);
  });

  it("answers 415 for another content type", async () => {
    started = await startTestMarket({ debug: true });
    const res = await post(started.url, { action: "add_worker" }, { "content-type": "text/plain" });
    expect(res.status).toBe(415);
  });

  it("answers 403 to another origin and to a foreign host name, and queues nothing", async () => {
    started = await startTestMarket({ debug: true });
    expect((await post(started.url, { action: "visitors", delta: 5 }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await post(started.url, { action: "visitors", delta: 5 }, { origin: "http://evil.example:80" })).status).toBe(403);
    const frame = await nextTickEvents(started);
    expect(frame.events.some((e: any) => e.delta === 5)).toBe(false);
  });

  it("accepts the server's own origin and a call without an origin", async () => {
    started = await startTestMarket({ debug: true });
    const own = new URL(started.url).host;
    expect((await post(started.url, { action: "add_worker" }, { origin: `http://${own}` })).status).toBe(202);
    expect((await post(started.url, { action: "add_worker" })).status).toBe(202);
  });

  it("refuses a Host header that is not a loopback name (DNS rebinding)", async () => {
    started = await startTestMarket({ debug: true });
    const { port } = new URL(started.url);
    const { request } = await import("node:http");
    const status = await new Promise<number>((resolve, reject) => {
      const req = request(
        { host: "127.0.0.1", port, path: "/api/debug", method: "POST", headers: { host: `attacker.example:${port}`, origin: `http://attacker.example:${port}`, "content-type": "application/json" } },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on("error", reject);
      req.end(JSON.stringify({ action: "add_worker" }));
    });
    expect(status).toBe(403);
  });
});

describe("add_stall", () => {
  it("answers 202 and the next tick has the stall_add event and one more stall", async () => {
    started = await startTestMarket({ debug: true });
    const before = started.market.run.state().Stalls.length;
    expect((await post(started.url, { action: "add_stall", stock: 10 })).status).toBe(202);
    const frame = await nextTickEvents(started);
    expect(frame.events).toContainEqual(expect.objectContaining({ type: "stall_add", stock: 10 }));
    expect(frame.state.Stalls).toHaveLength(before + 1);
  });

  it("answers 400 for a bad stock", async () => {
    started = await startTestMarket({ debug: true });
    expect((await post(started.url, { action: "add_stall", stock: 500 })).status).toBe(400);
  });
});

describe("cozy events", () => {
  it("each answers 202 and arrives as its event in the next tick", async () => {
    started = await startTestMarket({ debug: true });
    const state = started.market.run.state();
    expect((await post(started.url, { action: "boost_stall", stallId: state.Stalls[0]!.id })).status).toBe(202);
    expect((await post(started.url, { action: "weather" })).status).toBe(202);
    expect((await post(started.url, { action: "treat_worker", workerId: state.Workers[0]!.id })).status).toBe(202);
    const frame = await nextTickEvents(started);
    const types = frame.events.map((e: any) => e.type);
    expect(types).toEqual(expect.arrayContaining(["stall_boost", "weather", "worker_treat"]));
  });

  it("answers 400 for a boost without a stall id", async () => {
    started = await startTestMarket({ debug: true });
    expect((await post(started.url, { action: "boost_stall" })).status).toBe(400);
  });
});

describe("test mode switch", () => {
  it("puts the flag in the snapshot only when on", async () => {
    started = await startTestMarket({ debug: true });
    expect(((await (await fetch(`${started.url}/api/state`)).json()) as any).debug).toBe(true);
    await started.market.close();
    started = await startTestMarket();
    expect("debug" in ((await (await fetch(`${started.url}/api/state`)).json()) as any)).toBe(false);
  });

  it("refuses to start on a non-loopback host, and allows the loopback names", () => {
    expect(() => createMarketServer({ seed: 1, debug: true, host: "0.0.0.0" })).toThrow(/loopback/);
    expect(() => createMarketServer({ seed: 1, debug: true, host: "192.168.1.5" })).toThrow(/loopback/);
    for (const host of ["127.0.0.1", "localhost", "::1"]) {
      const m = createMarketServer({ seed: 1, debug: true, host });
      m.run.stop();
    }
    // without test mode any host is fine
    createMarketServer({ seed: 1, host: "0.0.0.0" }).run.stop();
  });
});
