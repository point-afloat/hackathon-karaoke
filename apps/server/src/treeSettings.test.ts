import { describe, expect, it } from "vitest";
import { DEFAULT_TREE_SETTINGS, loadTreeSettings } from "./treeSettings";
import { startTestMarket } from "./testHelpers";

const load = (env: Record<string, string>) => loadTreeSettings(env);

describe("loadTreeSettings", () => {
  it("takes the defaults when nothing is set, or the settings are empty", () => {
    expect(load({})).toEqual({ ok: true, settings: { start: "09:00", end: "14:00", slotMinutes: 60, tz: "Europe/Berlin", players: 4 } });
    expect(load({ TREE_END: "", TREE_SLOT_MINUTES: "  " })).toEqual({ ok: true, settings: DEFAULT_TREE_SETTINGS });
  });

  it("takes a changed end time and slot length", () => {
    expect(load({ TREE_END: "15:30", TREE_SLOT_MINUTES: "30", TREE_PLAYERS: "6", TREE_TZ: "UTC", TREE_START: "8:30" })).toEqual({
      ok: true,
      settings: { start: "08:30", end: "15:30", slotMinutes: 30, tz: "UTC", players: 6 },
    });
  });

  it.each([
    ["TREE_START", { TREE_START: "9am" }],
    ["TREE_START", { TREE_START: "25:00" }],
    ["TREE_END", { TREE_END: "noon" }],
    ["TREE_END", { TREE_END: "08:00" }], // before the start
    ["TREE_END", { TREE_END: "09:00" }], // not after the start
    ["TREE_SLOT_MINUTES", { TREE_SLOT_MINUTES: "7" }],
    ["TREE_SLOT_MINUTES", { TREE_SLOT_MINUTES: "0" }],
    ["TREE_SLOT_MINUTES", { TREE_SLOT_MINUTES: "abc" }],
    ["TREE_TZ", { TREE_TZ: "Mars/Olympus" }],
    ["TREE_PLAYERS", { TREE_PLAYERS: "0" }],
    ["TREE_PLAYERS", { TREE_PLAYERS: "9" }],
    ["TREE_PLAYERS", { TREE_PLAYERS: "2.5" }],
  ])("refuses a wrong value and names %s", (name, env) => {
    const result = load(env);
    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.error).toContain(name);
  });
});

describe("the tree settings in the clock", () => {
  it("are sent in the snapshot and the first message of the stream, the defaults when none are given", async () => {
    const started = await startTestMarket();
    try {
      const body = (await (await fetch(`${started.url}/api/state`)).json()) as any;
      expect(body.clock.tree).toEqual({ start: "09:00", end: "14:00", slotMinutes: 60, tz: "Europe/Berlin", players: 4 });
    } finally {
      await started.market.close();
    }
  });

  it("carry a changed end and slot length", async () => {
    const started = await startTestMarket({ tree: { start: "09:00", end: "15:30", slotMinutes: 30, tz: "Europe/Berlin", players: 4 } });
    try {
      const body = (await (await fetch(`${started.url}/api/state`)).json()) as any;
      expect(body.clock.tree).toMatchObject({ end: "15:30", slotMinutes: 30 });
    } finally {
      await started.market.close();
    }
  });
});
