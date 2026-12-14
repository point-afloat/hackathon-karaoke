import { afterEach, describe, expect, it } from "vitest";
import { workerIdFor } from "./hookEvents";
import { MAX_BODY_BYTES } from "./server";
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

const start = (session = "s1", player = "Annika") => ({ event: "SessionStart", player, session });
const end = (session = "s1", player = "Annika") => ({ event: "SessionEnd", player, session });
const workerIds = (s: Started) => s.market.run.state().Workers.map((w) => w.id);

describe("POST /api/event: auth and validation", () => {
  it("answers 401 for a missing or wrong token and applies nothing", async () => {
    started = await startTestMarket();
    expect((await post(started, start(), null)).status).toBe(401);
    expect((await post(started, start(), "wrong")).status).toBe(401);
    started.time.advance(1000);
    expect(workerIds(started)).toHaveLength(1); // only the starting worker
  });

  it.each([
    ["not JSON", "{nope", true],
    ["missing player", { event: "SessionStart", session: "s" }, false],
    ["an unknown event", { event: "Explode", player: "A", session: "s" }, false],
    ["too large", JSON.stringify({ ...start(), pad: "x".repeat(MAX_BODY_BYTES + 100) }), true],
  ])("answers 400 for a body that is %s and applies nothing", async (_name, body, raw) => {
    started = await startTestMarket();
    expect((await post(started, body, "secret", raw as boolean)).status).toBe(400);
    started.time.advance(1000);
    expect(workerIds(started)).toHaveLength(1);
  });

  it("answers 202 for an accepted event", async () => {
    started = await startTestMarket();
    expect((await post(started, start())).status).toBe(202);
  });

  it("answers 202 for Stop, and the player's character joins", async () => {
    started = await startTestMarket();
    const res = await post(started, { event: "Stop", player: "Annika", session: "s1" });
    expect(res.status).toBe(202);
    started.time.advance(1000);
    expect(workerIds(started)).toHaveLength(2); // the starting worker and Annika
    expect(workerIds(started)).toContain(workerIdFor("Annika"));
  });

  it("uses a generated token when none is given and the hook works with it", async () => {
    started = await startTestMarket({ token: undefined as unknown as string });
    expect(started.market.tokenWasGenerated).toBe(true);
    expect(started.market.token).toMatch(/^[0-9a-f]{32}$/);
    expect((await post(started, start(), "secret")).status).toBe(401);
    expect((await post(started, start(), started.market.token)).status).toBe(202);
  });
});

describe("a player's day", () => {
  it("lets the character join in the next tick, and a session ending releases nobody", async () => {
    started = await startTestMarket();
    const events = sseReader(await fetch(`${started.url}/api/stream`));
    await events.next(); // snapshot
    started.time.advance(3000);
    for (let i = 0; i < 3; i++) await events.next();

    await post(started, start());
    expect(workerIds(started)).toHaveLength(1); // not applied before the next tick
    started.time.advance(1000);
    const joinFrame = (await events.next()).data;
    expect(joinFrame.tick).toBe(4);
    expect(joinFrame.events.some((e: any) => e.type === "worker_join")).toBe(true);
    const id = workerIdFor("Annika");
    expect(workerIds(started)).toContain(id);
    expect(workerIds(started)).toHaveLength(2);

    expect((await post(started, end())).status).toBe(202);
    started.time.advance(1000);
    const after = (await events.next()).data;
    expect(after.events.some((e: any) => e.type === "worker_release")).toBe(false);
    expect(workerIds(started)).toContain(id); // still there
    expect(workerIds(started)).toHaveLength(2);
  });

  it("keeps one worker for several sessions and events of a player", async () => {
    started = await startTestMarket();
    await post(started, start("s1"));
    await post(started, start("s1"));
    await post(started, start("s2"));
    await post(started, { event: "PostToolUse", player: "annika", session: "s2" });
    await post(started, end("s1"));
    await post(started, start("s3"));
    started.time.advance(1000);
    expect(workerIds(started)).toHaveLength(2);
    expect(workerIds(started).filter((id) => id === workerIdFor("Annika"))).toHaveLength(1);
  });

  it("gives two players two workers", async () => {
    started = await startTestMarket();
    await post(started, start("s1"));
    await post(started, start("s2", "Gina"));
    started.time.advance(1000);
    expect(workerIds(started)).toHaveLength(3);
  });

  it("never stores or sends on the session id", async () => {
    started = await startTestMarket();
    await post(started, start("my-secret-session"));
    started.time.advance(1000);
    expect(JSON.stringify(started.market.run.state())).not.toContain("secret");
  });
});
