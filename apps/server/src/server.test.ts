import { afterEach, describe, expect, it } from "vitest";
import { sseReader, startTestMarket, waitFor } from "./testHelpers";

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
afterEach(async () => {
  await started?.market.close();
  started = undefined;
});

describe("health and snapshot", () => {
  it("reports the current tick on /health", async () => {
    started = await startTestMarket();
    started.time.advance(3000);
    const res = await fetch(`${started.url}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, tick: 3 });
  });

  it("gives the tick and the state after the latest tick on /api/state", async () => {
    started = await startTestMarket();
    started.time.advance(5000);
    const body = (await (await fetch(`${started.url}/api/state`)).json()) as any;
    expect(body.tick).toBe(5);
    expect(body.state.tick).toBe(5);
    expect(JSON.parse(JSON.stringify(started.market.run.state()))).toEqual(body.state);
  });
});

describe("the clock", () => {
  it("carries the configured start and tick length in the snapshot and in the stream", async () => {
    started = await startTestMarket({ startAt: "2026-12-16T10:00:00.000Z", tickIntervalMs: 500 });
    const body = (await (await fetch(`${started.url}/api/state`)).json()) as any;
    expect(body.clock).toEqual({ startAt: "2026-12-16T10:00:00.000Z", tickMs: 500, tree: { start: "09:00", end: "14:00", slotMinutes: 60, tz: "Europe/Berlin", players: 4 } });

    const controller = new AbortController();
    const first = await sseReader(await fetch(`${started.url}/api/stream`, { signal: controller.signal })).next();
    expect(first.event).toBe("snapshot");
    expect(first.data.clock).toEqual(body.clock);
    controller.abort();
  });

  it("defaults the start to an ISO time and the tick to 1000 ms", async () => {
    started = await startTestMarket();
    const { clock } = (await (await fetch(`${started.url}/api/state`)).json()) as any;
    expect(new Date(clock.startAt).toISOString()).toBe(clock.startAt);
    expect(clock.tickMs).toBe(1000);
  });
});

describe("live stream", () => {
  it("sends the snapshot first, then the next frame with nothing in between", async () => {
    started = await startTestMarket();
    started.time.advance(12_000);

    const controller = new AbortController();
    const res = await fetch(`${started.url}/api/stream`, { signal: controller.signal });
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    const events = sseReader(res);

    const first = await events.next();
    expect(first.event).toBe("snapshot");
    expect(first.data.tick).toBe(12);

    started.time.advance(1000);
    const second = await events.next();
    expect(second.event).toBe("frame");
    expect(second.data.tick).toBe(13);
    controller.abort();
  });

  it("keeps sending every frame to the other client when one disconnects", async () => {
    started = await startTestMarket();
    const a = new AbortController();
    const b = new AbortController();
    const readerA = sseReader(await fetch(`${started.url}/api/stream`, { signal: a.signal }));
    const readerB = sseReader(await fetch(`${started.url}/api/stream`, { signal: b.signal }));
    await readerA.next();
    await readerB.next();
    expect(started.market.clients()).toBe(2);

    started.time.advance(1000);
    expect((await readerA.next()).data.tick).toBe(1);
    expect((await readerB.next()).data.tick).toBe(1);

    a.abort();
    await waitFor(() => started!.market.clients() === 1);

    started.time.advance(2000);
    expect((await readerB.next()).data.tick).toBe(2);
    expect((await readerB.next()).data.tick).toBe(3);
    expect(started.market.run.tick()).toBe(3); // the run carried on
    b.abort();
  });
});
