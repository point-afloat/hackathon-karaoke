import { describe, expect, it } from "vitest";
import { MAX_CARDS, cardsOf, nameOfPlayer, parsePlayers, subtitleFor } from "./cards";
import type { TickView } from "./view";

const worker = (n: number, status: "busy" | "idle" | "releasing" = "idle") => ({
  id: `${String(n).padStart(4, "0")}-id`,
  shortId: String(n).padStart(4, "0"),
  status,
  treated: false,
  level: 1,
  coins: 0,
});
const view = (workers: TickView["workers"], tasks: TickView["tasks"] = []): TickView => ({
  tick: 1,
  visitors: 1,
  service: undefined,
  stripes: undefined,
  befana: undefined,
  choir: undefined,
  tree: undefined,
  stalls: [],
  workers,
  tasks,
  events: [],
});
const task = (type: string, assignee: string) => ({ id: "t", shortId: "t", type, stallId: undefined, assignee });

describe("subtitleFor", () => {
  it.each([
    ["busy", "refill", "Refilling a stall"],
    ["busy", "polish_stall", "Polishing a stall"],
    ["busy", "decorate_square", "Decorating the square"],
    ["busy", "help_visitor", "Lending a hand"],
    ["busy", "something_new", "Busy"],
    ["busy", undefined, "Busy"],
    ["idle", undefined, "Looking for work"],
    ["releasing", "refill", "Heading home"],
  ])("says what a %s elf doing %s does", (status, type, text) => {
    expect(subtitleFor(status, type)).toBe(text);
  });
});

describe("cardsOf", () => {
  it("uses the player's name and elf, and what the elf does", () => {
    const w = worker(1, "busy");
    const elf = { look: 2, hat: 1, scarf: 4, coat: 6 };
    const cards = cardsOf(view([w], [task("polish_stall", w.id)]), [{ id: w.id, name: "annika", elf }]);
    expect(cards).toEqual([{ id: w.id, name: "annika", elf, subtitle: "Polishing a stall", active: true, coins: 0 }]);
  });

  it("falls back to the short id for an elf nobody has named, with no avatar", () => {
    const [card] = cardsOf(view([worker(7)]), []);
    expect(card).toMatchObject({ name: "Elf 0007", elf: undefined, subtitle: "Looking for work", active: false });
  });

  it("shows no more than the card limit, in worker order", () => {
    const cards = cardsOf(view(Array.from({ length: 12 }, (_, i) => worker(i + 1))), []);
    expect(cards).toHaveLength(MAX_CARDS);
    expect(cards[0]!.name).toBe("Elf 0001");
  });

  it("has no cards without workers", () => {
    expect(cardsOf(view([]), [])).toEqual([]);
  });
});

describe("parsePlayers", () => {
  it("reads a list and skips broken entries", () => {
    expect(parsePlayers({ players: [{ id: "a", name: "A", elf: { look: 1, hat: 2, scarf: 3, coat: 4 } }, { id: 1, name: "B" }, null, { id: "c", name: "C", elf: { look: 9, hat: 0, scarf: 0, coat: 0 } }] })).toEqual([
      { id: "a", name: "A", elf: { look: 1, hat: 2, scarf: 3, coat: 4 } },
      { id: "c", name: "C" }, // an elf out of range is dropped
    ]);
  });
  it("gives an empty list for anything else", () => {
    for (const bad of [null, undefined, 3, {}, { players: "no" }]) expect(parsePlayers(bad)).toEqual([]);
  });
});

describe("display names", () => {
  const w = worker(1);
  it("shows the display name, else the name, else the short id", () => {
    expect(cardsOf(view([w]), [{ id: w.id, name: "annikaw", displayName: "Annika Weber" }])[0]!.name).toBe("Annika Weber");
    expect(cardsOf(view([w]), [{ id: w.id, name: "annikaw" }])[0]!.name).toBe("annikaw");
    expect(cardsOf(view([w]), [])[0]!.name).toBe("Elf 0001");
  });

  it("reads displayName from the players list and ignores one that is empty or not text", () => {
    const list = parsePlayers({ players: [{ id: "a", name: "x", displayName: "Annika" }, { id: "b", name: "y", displayName: "" }, { id: "c", name: "z", displayName: 5 }] });
    expect(list.map((p) => p.displayName)).toEqual(["Annika", undefined, undefined]);
  });

  it("gives the ticker the shown name of a worker, and nothing for one nobody has named", () => {
    const nameOf = nameOfPlayer([{ id: "a", name: "annikaw", displayName: "Annika Weber" }, { id: "b", name: "bob" }]);
    expect([nameOf("a"), nameOf("b"), nameOf("c")]).toEqual(["Annika Weber", "bob", undefined]);
  });
});

describe("coins on the cards", () => {
  it("carries the whole coins of each elf", () => {
    const view = { workers: [{ id: "a", shortId: "aaaa", status: "idle", treated: false, level: 1, coins: 7.6 }], tasks: [] } as never;
    expect(cardsOf(view, [])[0]!.coins).toBe(7);
  });
});
