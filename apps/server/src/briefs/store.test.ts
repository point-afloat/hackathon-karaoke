import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { isProblemBrief, openBriefStore, type StoredBrief } from "./store";

const entry = (userId: number, login: string, product = "a thing"): StoredBrief => ({
  userId,
  login,
  brief: { product, audience: "ghosts", twist: "bows", articles: ["a", "b"] },
  riddle: `riddle of ${login}`,
  drawnAt: 1000 + userId,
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
});
