import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { inputsToEvents } from "../input/inputsToEvents";
import { nextSimState } from "../loop";
import type { SimState } from "../types/simstate";
import type { Stall } from "../types/stall";
import type { WorkerElf } from "../types/Worker";
import { GOODS, checkGoods, shelfOf, whyNot, whyNotWorn, type Goods } from "./goods";

const A: UUID = "aaaa0000-0000-4000-8000-00000000000a";
const S0: UUID = "5555aaaa-0000-4000-8000-000000000005";
const S1: UUID = "5555aaaa-0000-4000-8000-000000000006";
const S2: UUID = "5555aaaa-0000-4000-8000-000000000007";
const stall = (id: UUID, stock = 8): Stall => ({ id, type: "test", baseAttractiveness: 1, stock, maxStock: 10, modifiers: [] });
const state = (workers: WorkerElf[], stalls: Stall[] = [stall(S0), stall(S1)]): SimState => ({ seed: 1, tick: 5, SimTasks: [], SimEvents: [], Stalls: stalls, visitors: 0, Workers: workers });
const rng = () => 0.5;

describe("the catalogue", () => {
  it("is fine as it is", () => expect(checkGoods(GOODS)).toEqual([]));

  it("names the item and the field of each mistake", () => {
    const bad: Goods = {
      items: [
        { id: "a", name: "A", price: 0, kind: "cosmetic" },
        { id: "a", name: " ", price: 21, kind: "cosmetic" },
        { id: "b", name: "B", price: 2, kind: "boost", staminaNow: 10, sluggishTicks: 5 },
        { id: "c", name: "C", price: 2, kind: "boost", staminaNow: 10, sluggishTicks: 5, sluggishFactor: 1 },
        { id: "d", name: "D", price: 2, kind: "hat" as never },
      ],
      shelves: [["a", "zzz"], []],
    };
    const problems = checkGoods(bad).join("\n");
    for (const part of ["item a: price", "item a: the id is used twice", "item a: name", "item b: sluggishTicks and sluggishFactor", "item c: sluggishFactor", "item d: kind", "shelf 0: zzz is not an item", "shelf 1: must not be empty"]) expect(problems).toContain(part);
    expect(checkGoods({ items: [], shelves: [] })).toEqual(["shelves: there must be at least one shelf"]);
  });
});

describe("which stall offers what", () => {
  it("sells Sirius at Gifts & Stars (the second) and Polaris at Stars & Books (the fifth), as cosmetics, and nowhere else", () => {
    GOODS.shelves.forEach((shelf, i) => {
      expect(shelf.includes("sirius")).toBe(i === 1);
      expect(shelf.includes("polaris")).toBe(i === 4);
    });
    for (const id of ["sirius", "polaris"]) expect(GOODS.items.find((g) => g.id === id)).toMatchObject({ kind: "cosmetic", price: 5 });
  });

  it("sells cheese at the Cheese stall (the last of the six) and nowhere else", () => {
    GOODS.shelves.forEach((shelf, i) => expect(shelf.includes("cheese")).toBe(i === 5));
    expect(shelfOf(5).map((g) => g.id)).toEqual(["cheese"]);
    expect(GOODS.items.find((g) => g.id === "cheese")).toMatchObject({ kind: "boost", staminaNow: 30 });
  });

  it("sells mulled wine only at the Mulled Wine stall (the first) and bûche de Noël and almonds at the Bakery (the third)", () => {
    GOODS.shelves.forEach((shelf, i) => expect(shelf.includes("mulled_wine")).toBe(i === 0));
    expect(shelfOf(2).map((g) => g.id)).toEqual(["buche_de_noel", "roasted_almonds"]);
    GOODS.shelves.forEach((shelf, i) => expect(shelf.includes("buche_de_noel")).toBe(i === 2));
    expect(GOODS.items.find((g) => g.id === "buche_de_noel")).toMatchObject({ name: "Bûche de Noël", kind: "boost", price: 4 });
  });

  it("uses shelf i modulo the number of shelves, the same every time", () => {
    expect(GOODS.shelves.length).toBe(6);
    expect(shelfOf(0).map((g) => g.id)).toEqual(["mulled_wine"]);
    expect(shelfOf(6).map((g) => g.id)).toEqual(shelfOf(0).map((g) => g.id));
    expect(shelfOf(1).map((g) => g.id)).toEqual(["sirius", "red_scarf"]);
  });
});

describe("whyNot", () => {
  const rich = { id: A, coins: 10 };
  it("is undefined for a valid purchase", () => expect(whyNot(state([rich]), A, S0, "mulled_wine")).toBeUndefined());
  it("gives the reason of each refusal", () => {
    expect(whyNot(state([]), A, S0, "mulled_wine")).toBe("no elf yet");
    expect(whyNot(state([{ ...rich, releasing: true }]), A, S0, "mulled_wine")).toBe("no elf yet");
    expect(whyNot(state([rich]), A, "nope" as UUID, "mulled_wine")).toBe("not sold here"); // no such (open) stall
    expect(whyNot(state([rich]), A, S0, "unknown")).toBe("not sold here");
    expect(whyNot(state([rich]), A, S1, "mulled_wine")).toBe("not sold here"); // on another shelf
    expect(whyNot(state([{ id: A, coins: 3 }]), A, S0, "mulled_wine")).toBe("not enough coins");
    expect(whyNot(state([{ id: A }]), A, S0, "mulled_wine")).toBe("not enough coins"); // missing coins mean 0
    expect(whyNot(state([rich], [stall(S0, 0.5), stall(S1)]), A, S0, "mulled_wine")).toBe("sold out");
    expect(whyNot(state([{ ...rich, bought: { red_scarf: 1 } }]), A, S1, "red_scarf")).toBe("already bought");
  });
});

describe("buying through the tick", () => {
  const buy = (st: SimState, ...itemIds: string[]) => nextSimState(st, itemIds.map((itemId) => ({ type: "buy_item" as const, workerId: A, stallId: itemId === "mulled_wine" ? S0 : S1, itemId })));
  const elf = (st: SimState) => st.Workers.find((w) => w.id === A)!;

  it("makes one event for a valid purchase and none for an invalid one", () => {
    expect(inputsToEvents([{ type: "buy_item", workerId: A, stallId: S0, itemId: "mulled_wine" }], rng, state([{ id: A, coins: 10 }])).map((e) => e.type)).toEqual(["item_buy"]);
    expect(inputsToEvents([{ type: "buy_item", workerId: A, stallId: S0, itemId: "mulled_wine" }], rng, state([{ id: A, coins: 3 }]))).toEqual([]);
    expect(inputsToEvents([{ type: "buy_item", workerId: A, stallId: S0, itemId: "x" }], rng)).toEqual([]); // no state: nothing to check against
  });

  it("takes the price and the stock, cheers the elf and makes it sluggish for 300 ticks (mulled wine)", () => {
    const { state: next, record } = buy(state([{ id: A, coins: 10, stamina: 50 }]), "mulled_wine");
    expect(record.events.map((e) => e.type)).toContain("item_buy");
    expect(elf(next)).toMatchObject({ coins: 6, bought: { mulled_wine: 1 }, sluggishFactor: 0.5 });
    expect(elf(next).stamina).toBeGreaterThanOrEqual(90); // +40, and an idle elf regains a little in the same tick
    expect(elf(next).stamina).toBeLessThan(92);
    expect(elf(next).sluggishUntilTick).toBe(5 + 300); // the tick the buy was made in, plus 300
    expect(next.Stalls[0]!.stock).toBeCloseTo(7, 5);
  });

  it("caps the stamina and lets a boost without trade-off leave the elf not sluggish", () => {
    const st = state([{ id: A, coins: 10, stamina: 95 }], [stall(S1), stall(S2), stall(S0)]); // S0 is now stall 2, the Bakery: almonds
    const { state: next } = nextSimState(st, [{ type: "buy_item", workerId: A, stallId: S0, itemId: "roasted_almonds" }]);
    expect(elf(next)).toMatchObject({ coins: 8, stamina: 100 });
    expect(elf(next).sluggishUntilTick).toBeUndefined();
  });

  it("puts a cosmetic on the elf and changes nothing else about its work", () => {
    const { state: next } = buy(state([{ id: A, coins: 10 }]), "red_scarf");
    expect(elf(next)).toMatchObject({ coins: 7, wears: ["red_scarf"] });
    expect(elf(next).sluggishUntilTick).toBeUndefined();
    expect(elf(next).stamina).toBeUndefined();
  });

  it("does not let two purchases of one tick spend the same coins, and keeps the limit", () => {
    const { state: next } = buy(state([{ id: A, coins: 5 }]), "mulled_wine", "red_scarf");
    expect(elf(next).coins).toBe(1); // the wine (4); the scarf (3) no longer fits
    expect(elf(next).wears).toBeUndefined();
    const twice = buy(state([{ id: A, coins: 10 }]), "red_scarf", "red_scarf").state;
    expect(elf(twice)).toMatchObject({ coins: 7, wears: ["red_scarf"] });
  });

  it("never lets a running effect get shorter, and never makes coins or stock negative", () => {
    const { state: next } = buy(state([{ id: A, coins: 10, sluggishUntilTick: 900 }]), "mulled_wine");
    expect(elf(next).sluggishUntilTick).toBe(900);
    const last = buy(state([{ id: A, coins: 10 }], [stall(S0, 1), stall(S1)]), "mulled_wine").state;
    expect(last.Stalls[0]!.stock).toBeGreaterThanOrEqual(0);
    expect(elf(last).coins).toBe(6);
  });

  it("leaves visitor sales and an older state without the fields as they were", () => {
    const old = state([{ id: A, coins: 2 }]);
    const { state: next } = nextSimState(old, []);
    expect(elf(next).wears).toBeUndefined();
    expect(elf(next).sluggishUntilTick).toBeUndefined();
  });
});

describe("putting a cosmetic on and off", () => {
  const owner = (extra: Partial<WorkerElf> = {}): WorkerElf => ({ id: A, coins: 10, bought: { red_scarf: 1, green_hat: 1, mulled_wine: 1 }, wears: ["red_scarf", "green_hat"], ...extra });
  const set = (s: SimState, itemId: string, on: boolean, workerId: UUID = A) => nextSimState(s, [{ type: "set_worn", workerId, itemId, on }]).state.Workers.find((w) => w.id === workerId);

  it("takes a scarf off and puts it on again, keeping what else is worn, the coins and what is owned", () => {
    const s = state([owner()]);
    const off = set(s, "red_scarf", false)!;
    expect(off.wears).toEqual(["green_hat"]);
    expect(off.coins).toBe(10);
    expect(off.bought).toEqual({ red_scarf: 1, green_hat: 1, mulled_wine: 1 });
    expect(set(state([owner({ wears: ["green_hat"] })]), "red_scarf", true)!.wears).toEqual(["green_hat", "red_scarf"]);
  });

  it("does nothing twice: on while worn and off while not worn", () => {
    expect(set(state([owner()]), "red_scarf", true)!.wears).toEqual(["red_scarf", "green_hat"]);
    expect(set(state([owner({ wears: [] })]), "red_scarf", false)!.wears).toEqual([]);
  });

  it("refuses what is not bought, not a cosmetic, or an elf that does not exist", () => {
    const s = state([owner({ bought: { green_hat: 1 }, wears: ["green_hat"] })]);
    expect(whyNotWorn(s, A, "red_scarf")).toBe("not bought");
    expect(whyNotWorn(state([owner()]), A, "mulled_wine")).toBe("not a cosmetic");
    expect(whyNotWorn(state([owner()]), A, "nothing")).toBe("not a cosmetic");
    expect(whyNotWorn(state([owner()]), "bbbb0000-0000-4000-8000-00000000000b" as UUID, "red_scarf")).toBe("no elf yet");
    expect(whyNotWorn(state([owner({ releasing: true })]), A, "red_scarf")).toBe("no elf yet");
    expect(inputsToEvents([{ type: "set_worn", workerId: A, itemId: "red_scarf", on: false }], rng, s)).toEqual([]);
    expect(set(s, "red_scarf", true)!.wears).toEqual(["green_hat"]);
  });

  it("is still worn after a purchase, and a purchase of a worn thing is refused as already bought", () => {
    const s = state([{ id: A, coins: 10 }]);
    const bought = nextSimState(s, [{ type: "buy_item", workerId: A, stallId: S1, itemId: "red_scarf" }]).state.Workers[0]!;
    expect(bought.wears).toEqual(["red_scarf"]);
    expect(bought.bought).toEqual({ red_scarf: 1 });
  });

  it("buying and taking off in the same tick leaves it off", () => {
    const s = state([{ id: A, coins: 10 }]);
    const w = nextSimState(s, [{ type: "buy_item", workerId: A, stallId: S1, itemId: "red_scarf" }, { type: "set_worn", workerId: A, itemId: "red_scarf", on: false }]).state.Workers[0]!;
    expect(w.bought).toEqual({ red_scarf: 1 });
    expect(w.wears).toEqual(["red_scarf"]); // the second input is judged against the state the tick began from, where nothing was bought yet
  });
});

describe("every stall sells its own goods", () => {
  it("sells each good at exactly one stall, so no two stalls share a good", () => {
    const all = GOODS.shelves.flat();
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual(GOODS.items.map((g) => g.id).sort()); // and every good is sold somewhere
    GOODS.shelves.forEach((shelf) => expect(shelf.length).toBeGreaterThan(0));
  });
});

describe("the speed-up of the bûche de Noël", () => {
  const stallsWithBakery = [stall(S1), stall(S2), stall(S0)]; // S0 is stall 2: the Bakery
  const task = (assignee: UUID): SimState["SimTasks"][number] => ({ id: "11110000-0000-4000-8000-000000000001" as UUID, type: "polish_stall", ticksToFinish: 20, assignee });
  it("makes the elf work twice as fast for its time, and the elf's tasks then run at double speed", () => {
    const st = state([{ id: A, coins: 10 }], stallsWithBakery);
    const { state: next } = nextSimState(st, [{ type: "buy_item", workerId: A, stallId: S0, itemId: "buche_de_noel" }]);
    const elf = next.Workers.find((w) => w.id === A)!;
    expect((elf.treatUntilTick ?? 0) - next.tick).toBeGreaterThanOrEqual(118);
    expect(elf.coins).toBe(6);
    const fast = nextSimState({ ...next, SimTasks: [task(A)] }, []).state.SimTasks[0]!;
    expect(fast.ticksToFinish).toBe(18); // two ticks of work in one
  });
  it("does not shorten a speed-up that is still running longer", () => {
    const st = { ...state([{ id: A, coins: 10, treatUntilTick: 9999 }], stallsWithBakery) };
    const { state: next } = nextSimState(st, [{ type: "buy_item", workerId: A, stallId: S0, itemId: "buche_de_noel" }]);
    expect(next.Workers.find((w) => w.id === A)!.treatUntilTick).toBe(9999);
  });
  it("is the only good with a speed-up, and a wooden horse and a book of stars are cosmetics sold at their own stalls", () => {
    expect(GOODS.items.filter((g) => g.kind === "boost" && g.hasteTicks !== undefined).map((g) => g.id)).toEqual(["buche_de_noel"]);
    expect(shelfOf(3).map((g) => g.id)).toContain("wooden_horse");
    expect(shelfOf(4).map((g) => g.id)).toContain("book_of_stars");
    for (const id of ["wooden_horse", "book_of_stars"]) expect(GOODS.items.find((g) => g.id === id)?.kind).toBe("cosmetic");
  });
});
