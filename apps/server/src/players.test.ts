import { afterEach, describe, expect, it } from "vitest";
import { workerIdFor } from "./hookEvents";
import { PlayerRegistry } from "./players";
import { startTestMarket } from "./testHelpers";

describe("PlayerRegistry", () => {
  it("lists a player once under the worker id, whatever the spelling", () => {
    const registry = new PlayerRegistry();
    registry.record("Annika");
    registry.record(" annika ");
    registry.record("ANNIKA");
    expect(registry.list()).toEqual([{ id: workerIdFor("Annika"), name: "Annika" }]);
  });

  it("ignores empty names and stops growing at its limit", () => {
    const registry = new PlayerRegistry(2);
    registry.record("  ");
    registry.record("a");
    registry.record("b");
    registry.record("c");
    registry.record("a");
    expect(registry.list().map((p) => p.name)).toEqual(["a", "b"]);
  });
});

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
afterEach(async () => {
  await started?.market.close();
  started = undefined;
});

const hook = (s: Started, player: string) =>
  fetch(`${s.url}/api/event`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer secret" },
    body: JSON.stringify({ event: "PostToolUse", player, session: "s" }),
  });

describe("GET /api/players", () => {
  it("is empty at first and needs no sign-in", async () => {
    started = await startTestMarket();
    const res = await fetch(`${started.url}/api/players`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ players: [] });
  });

  it("lists the players that sent hook events, with their worker ids", async () => {
    started = await startTestMarket();
    await hook(started, "annika");
    await hook(started, "Gina");
    await hook(started, "ANNIKA");
    const body = (await (await fetch(`${started.url}/api/players`)).json()) as { players: { id: string; name: string }[] };
    expect(body.players.map((p) => p.name)).toEqual(["annika", "Gina"]);
    expect(body.players[0]).toEqual({ id: workerIdFor("annika"), name: "annika" });
  });

  it("is not changed by a rejected event", async () => {
    started = await startTestMarket();
    await fetch(`${started.url}/api/event`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: "SessionStart", player: "mallory", session: "s" }) });
    expect(await (await fetch(`${started.url}/api/players`)).json()).toEqual({ players: [] });
  });

  it("carries only ids and names, and no secrets", async () => {
    started = await startTestMarket();
    await hook(started, "annika");
    const text = await (await fetch(`${started.url}/api/players`)).text();
    expect(text).not.toContain("secret");
    expect(Object.keys(JSON.parse(text).players[0]).sort()).toEqual(["id", "name"]);
  });

  it("answers only GET", async () => {
    started = await startTestMarket();
    expect((await fetch(`${started.url}/api/players`, { method: "POST" })).status).not.toBe(200);
  });
});
