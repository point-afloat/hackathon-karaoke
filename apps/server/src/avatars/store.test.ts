import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openAvatarStore } from "./store";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const a = { look: 1, hat: 3, scarf: 0, coat: 5 };

describe("the avatar store", () => {
  it("saves an avatar and reads it back", () => {
    const store = openAvatarStore(":memory:");
    expect(store.get(1)).toBeUndefined();
    expect(store.save(1, "alice", a, 1000)).toEqual(a);
    expect(store.get(1)).toEqual(a);
    expect(store.get(2)).toBeUndefined();
    store.close();
  });

  it("replaces an earlier avatar of the same player, by user id", () => {
    const store = openAvatarStore(":memory:");
    store.save(1, "alice", a, 1000);
    expect(store.save(1, "Alice", { look: 3, hat: 7, scarf: 7, coat: 7 }, 2000)).toEqual({ look: 3, hat: 7, scarf: 7, coat: 7 });
    expect(store.all().size).toBe(1);
    store.close();
  });

  it("lists every avatar by lower-cased login, and nothing else", () => {
    const store = openAvatarStore(":memory:");
    store.save(1, "Alice", a, 1);
    store.save(2, "bob", { look: 0, hat: 0, scarf: 0, coat: 0 }, 2);
    expect([...store.all().keys()].sort()).toEqual(["alice", "bob"]);
    expect(Object.keys(store.all().get("alice")!)).toEqual(["look", "hat", "scarf", "coat"]);
    store.close();
  });

  it("keeps the avatars across a restart and creates its directories", () => {
    const dir = mkdtempSync(join(tmpdir(), "avatars-"));
    dirs.push(dir);
    const path = join(dir, "nested", "avatars.db");
    const first = openAvatarStore(path);
    first.save(7, "carol", a, 1);
    first.close();
    const second = openAvatarStore(path);
    expect(second.get(7)).toEqual(a);
    second.close();
  });
});
