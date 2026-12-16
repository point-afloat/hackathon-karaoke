import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { isPoolBrief, isProblemBrief, openBriefStore, type StoredBrief } from "./store";

const entry = (userId: number, login: string, product = "a thing"): StoredBrief => ({
  userId,
  login,
  brief: { product, audience: "ghosts", twist: "bows", articles: ["a", "b"] },
  riddle: `riddle of ${login}`,
  drawnAt: 1000 + userId,
  rerolls: 0,
});

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("the brief store", () => {
  it("saves a brief and reads it back", () => {
    const store = openBriefStore(":memory:");
    expect(store.get(1)).toBeUndefined();
    expect(store.save(entry(1, "alice"))).toEqual(entry(1, "alice"));
    expect(store.get(1)).toEqual(entry(1, "alice"));
    expect(store.get(2)).toBeUndefined();
    store.close();
  });

  it("keeps the first brief when a player saves again, and gives it back", () => {
    const store = openBriefStore(":memory:");
    store.save(entry(1, "alice", "first"));
    const second = store.save(entry(1, "alice", "second"));
    expect((second.brief as { product: string }).product).toBe("first");
    expect((store.get(1)!.brief as { product: string }).product).toBe("first");
    expect(store.riddles()).toHaveLength(1);
    store.close();
  });

  it("lists only login and riddle, in the order of drawing", () => {
    const store = openBriefStore(":memory:");
    store.save(entry(2, "bob"));
    store.save(entry(1, "alice"));
    expect(store.riddles()).toEqual([
      { login: "alice", riddle: "riddle of alice" },
      { login: "bob", riddle: "riddle of bob" },
    ]);
    expect(JSON.stringify(store.riddles())).not.toContain("ghosts");
    store.close();
  });

  it("creates missing directories and keeps briefs across a reopen of the file", () => {
    const dir = mkdtempSync(join(tmpdir(), "briefs-"));
    dirs.push(dir);
    const path = join(dir, "deep", "er", "briefs.db");
    const first = openBriefStore(path);
    first.save(entry(7, "carol"));
    first.close();
    const again = openBriefStore(path);
    expect(again.get(7)).toEqual(entry(7, "carol"));
    expect((again.save(entry(7, "carol", "other")).brief as { product: string }).product).toBe("a thing");
    again.close();
  });

  it("saves and reads back a brief of the new kind", () => {
    const store = openBriefStore(":memory:");
    const brief = { kind: "problem" as const, service: "Uber", item: "mugs", verb: "rate", tech: "t", absurd: ["a", "b"] as [string, string], title: "Mugs", problem: "One. Two.", question: "How might we x?", constraints: ["c1", "c2", "c3"] };
    const saved = store.save({ userId: 3, login: "dora", brief, riddle: "a riddle", drawnAt: 5 });
    expect(saved.brief).toEqual(brief);
    expect(isProblemBrief(saved.brief)).toBe(true);
    expect(JSON.stringify(store.riddles())).not.toContain("Uber");
    store.close();
  });

  it("reads a row written in the old shape unchanged", () => {
    const dir = mkdtempSync(join(tmpdir(), "briefs-"));
    dirs.push(dir);
    const path = join(dir, "old.db");
    const raw = new DatabaseSync(path);
    raw.exec("create table briefs (user_id integer primary key, login text not null, brief text not null, riddle text not null, drawn_at integer not null)");
    const oldBrief = { product: "a thing", audience: "ghosts", twist: "bows", articles: ["a", "b"] };
    raw.prepare("insert into briefs values (?, ?, ?, ?, ?)").run(9, "erin", JSON.stringify(oldBrief), "old riddle", 7);
    raw.close();
    const store = openBriefStore(path);
    const got = store.get(9)!;
    expect(got.brief).toEqual(oldBrief);
    expect(isProblemBrief(got.brief)).toBe(false);
    expect(store.save({ userId: 9, login: "erin", brief: oldBrief, riddle: "x", drawnAt: 1 }).riddle).toBe("old riddle");
    store.close();
  });

  it("keeps a brief of the pool with its re-rolls, tells what others hold, replaces it and keeps the riddle only for the same brief", () => {
    const store = openBriefStore(":memory:");
    const pick = (id: string, constraint: string) => ({ kind: "pool" as const, id, title: `T ${id}`, tagline: "x", constraint });
    store.save({ userId: 1, login: "a", brief: pick("b1", "c1"), riddle: "r1", drawnAt: 1, rerolls: 0 });
    store.save({ userId: 2, login: "b", brief: pick("b2", "c2"), riddle: "r2", drawnAt: 2 });
    expect(store.get(2)!.rerolls).toBe(0);
    expect(isPoolBrief(store.get(1)!.brief)).toBe(true);
    expect(store.held()).toEqual({ briefIds: new Set(["b1", "b2"]), constraints: new Set(["c1", "c2"]) });
    expect(store.held(1)).toEqual({ briefIds: new Set(["b2"]), constraints: new Set(["c2"]) });
    store.replace(1, pick("b3", "c3"), "r3", 1);
    expect(store.get(1)).toMatchObject({ brief: pick("b3", "c3"), riddle: "r3", rerolls: 1 });
    store.setRiddle(1, "b1", "stale riddle"); // the player holds b3 now
    expect(store.get(1)!.riddle).toBe("r3");
    store.setRiddle(1, "b3", "new riddle");
    expect(store.get(1)!.riddle).toBe("new riddle");
    store.close();
  });

  it("keeps the fresh briefs across a reopen, without duplicates", () => {
    const dir = mkdtempSync(join(tmpdir(), "briefs-"));
    dirs.push(dir);
    const path = join(dir, "fresh.db");
    const first = openBriefStore(path);
    first.saveFresh([{ id: "f1", title: "One", tagline: "t1" }, { id: "f2", title: "Two", tagline: "t2" }]);
    first.saveFresh([{ id: "f1", title: "One again", tagline: "x" }]);
    first.close();
    const again = openBriefStore(path);
    expect(again.freshBriefs()).toEqual([{ id: "f1", title: "One", tagline: "t1" }, { id: "f2", title: "Two", tagline: "t2" }]);
    again.close();
  });

  it("adds the re-roll column to a database from before it, and its rows stay as they were", () => {
    const dir = mkdtempSync(join(tmpdir(), "briefs-"));
    dirs.push(dir);
    const path = join(dir, "older.db");
    const raw = new DatabaseSync(path);
    raw.exec("create table briefs (user_id integer primary key, login text not null, brief text not null, riddle text not null, drawn_at integer not null)");
    const kept = { kind: "problem", service: "Uber", item: "mugs", verb: "rate", tech: "t", absurd: ["a", "b"], title: "T", problem: "P. Q.", question: "How might we x?", constraints: ["1", "2", "3"] };
    raw.prepare("insert into briefs values (?, ?, ?, ?, ?)").run(4, "dan", JSON.stringify(kept), "r", 9);
    raw.close();
    const store = openBriefStore(path);
    expect(store.get(4)).toMatchObject({ brief: kept, riddle: "r", drawnAt: 9, rerolls: 0 });
    expect(store.held()).toEqual({ briefIds: new Set(), constraints: new Set() });
    store.close();
  });

  it("keeps the hints of a player by brief and number, across a reopen, and counts all of them", () => {
    const dir = mkdtempSync(join(tmpdir(), "briefs-"));
    dirs.push(dir);
    const path = join(dir, "hints.db");
    const first = openBriefStore(path);
    expect(first.hintCount(1)).toBe(0);
    expect(first.hintsOf(1, "b1")).toEqual([]);
    expect(first.saveHint(1, "b1", "first idea")).toBe(1);
    expect(first.saveHint(1, "b1", "second idea")).toBe(2);
    expect(first.saveHint(1, "b2", "an idea for another brief")).toBe(3);
    expect(first.saveHint(2, "b1", "someone else's idea")).toBe(1);
    first.close();
    const again = openBriefStore(path);
    expect(again.hintsOf(1, "b1")).toEqual(["first idea", "second idea"]);
    expect(again.hintsOf(1, "b2")).toEqual(["an idea for another brief"]);
    expect(again.hintsOf(2, "b2")).toEqual([]);
    expect(again.hintCount(1)).toBe(3);
    expect(again.hintCount(2)).toBe(1);
    again.close();
  });
});
