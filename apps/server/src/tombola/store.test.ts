import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Card } from "./card";
import { openTombolaStore } from "./store";

const card: Card = [[1, 2, 3, 4, 5], [11, 12, 13, 14, 15], [21, 22, 23, 24, 25]];
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

describe("the tombola store", () => {
  it("keeps draws in order and refuses a number twice", () => {
    const store = openTombolaStore(":memory:");
    expect(store.addDraw(42, 1)).toBe(1);
    expect(store.addDraw(7, 2)).toBe(2);
    expect(store.draws()).toEqual([42, 7]);
    expect(() => store.addDraw(42, 3)).toThrow();
    expect(store.draws()).toEqual([42, 7]);
    store.close();
  });

  it("keeps the first card of a player", () => {
    const store = openTombolaStore(":memory:");
    expect(store.getCard(1)).toBeUndefined();
    store.saveCard({ userId: 1, login: "alice", card });
    const other: Card = [[6, 7, 8, 9, 10], [16, 17, 18, 19, 20], [26, 27, 28, 29, 30]];
    expect(store.saveCard({ userId: 1, login: "alice", card: other }).card).toEqual(card);
    store.saveCard({ userId: 2, login: "bob", card: other });
    expect(store.cards().map((c) => c.login)).toEqual(["alice", "bob"]);
    store.close();
  });

  it("awards a tier only once, and lists awards in tier order", () => {
    const store = openTombolaStore(":memory:");
    expect(store.saveAward({ tier: "terno", userId: 1, login: "alice", seq: 5 })).toBe(true);
    expect(store.saveAward({ tier: "ambo", userId: 2, login: "bob", seq: 3, amendment: "Add a tiny hat" })).toBe(true);
    expect(store.saveAward({ tier: "ambo", userId: 1, login: "alice", seq: 4 })).toBe(false);
    expect(store.awards()).toEqual([
      { tier: "ambo", userId: 2, login: "bob", seq: 3, amendment: "Add a tiny hat" },
      { tier: "terno", userId: 1, login: "alice", seq: 5 },
    ]);
    store.close();
  });

  it("creates directories and keeps everything across a reopen", () => {
    const dir = mkdtempSync(join(tmpdir(), "tombola-"));
    dirs.push(dir);
    const path = join(dir, "a", "b", "tombola.db");
    const first = openTombolaStore(path);
    first.addDraw(9, 1);
    first.saveCard({ userId: 1, login: "alice", card });
    first.saveAward({ tier: "ambo", userId: 1, login: "alice", seq: 1, amendment: "x" });
    first.close();
    const again = openTombolaStore(path);
    expect(again.draws()).toEqual([9]);
    expect(again.getCard(1)!.card).toEqual(card);
    expect(again.awards()).toHaveLength(1);
    expect(again.addDraw(10, 2)).toBe(2);
    again.close();
  });
});
