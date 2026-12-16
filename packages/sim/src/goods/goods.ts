import type { UUID } from "node:crypto";
import type { SimState } from "../types/simstate";

// What a player can buy at a stall, with the coins their elf earned. One table, so tuning is one place (like TASK_KINDS).
// Prices follow the task values: a refill pays 1 coin, a help 2, a polish 3, a decoration 5.
export type Good = {
  id: string;
  name: string;
  price: number; // whole coins, 1 to 20
  stockUse?: number; // units of the stall's stock one purchase takes; 1 when left out
  limit?: number; // how many one elf may buy; 1 when left out
} & (
  | { kind: "cosmetic" }
  | {
      kind: "boost";
      staminaNow: number; // stamina gained at once, never above the maximum
      sluggishTicks?: number; // the trade-off: how long the elf's tasks are slowed
      sluggishFactor?: number; // progress per tick while sluggish, above 0 and below 1
      hasteTicks?: number; // the speed-up: how long the elf works twice as fast (the same effect as a treat)
    }
);

export type Goods = { items: readonly Good[]; shelves: readonly (readonly string[])[] };

export const GOODS: Goods = {
  items: [
    { id: "mulled_wine", name: "Mulled wine", price: 4, kind: "boost", staminaNow: 40, sluggishTicks: 300, sluggishFactor: 0.5, limit: 3 },
    { id: "roasted_almonds", name: "Roasted almonds", price: 2, kind: "boost", staminaNow: 15, limit: 5 },
    // a sugar rush: the elf works twice as fast for two minutes (at a tick a second)
    { id: "buche_de_noel", name: "Bûche de Noël", price: 4, kind: "boost", staminaNow: 35, hasteTicks: 120, limit: 3 },
    { id: "cheese", name: "Cheese", price: 3, kind: "boost", staminaNow: 30, limit: 4 },
    { id: "red_scarf", name: "Red scarf", price: 3, kind: "cosmetic" },
    { id: "green_hat", name: "Green hat", price: 3, kind: "cosmetic" },
    { id: "candle_lantern", name: "Candle lantern", price: 3, kind: "cosmetic" },
    { id: "wooden_horse", name: "Wooden horse", price: 4, kind: "cosmetic" }, // a toy rocking horse the elf carries
    { id: "book_of_stars", name: "Book of stars", price: 4, kind: "cosmetic" }, // carried under the arm
    // two real stars, the brightest in the night sky and the one that shows the way north, sold at the two star stalls and worn as a little star over the head
    { id: "sirius", name: "Sirius, the Dog Star", price: 5, kind: "cosmetic" },
    { id: "polaris", name: "Polaris, the North Star", price: 5, kind: "cosmetic" },
  ],
  // Stall number i offers shelf i modulo the number of shelves. The six shelves follow the six stalls of the market in the order of their
  // names in the viewer (Mulled Wine, Gifts & Stars, Bakery, Wood & Toys, Stars & Books, Cheese), so a stall sells what it looks like it sells.
  // every good is sold at exactly one stall, so what a stall sells is its own
  shelves: [
    ["mulled_wine"], // Mulled Wine
    ["sirius", "red_scarf"], // Gifts & Stars
    ["buche_de_noel", "roasted_almonds"], // Bakery
    ["wooden_horse", "candle_lantern", "green_hat"], // Wood & Toys
    ["polaris", "book_of_stars"], // Stars & Books
    ["cheese"], // Cheese
  ],

};

// The mistakes in a catalogue, each naming the item or shelf and the field; empty when it is fine.
export function checkGoods(goods: Goods): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const whole = (n: unknown, min: number, max: number): boolean => typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;
  for (const item of goods.items) {
    const at = `item ${item.id}`;
    if (typeof item.id !== "string" || item.id.trim() === "") problems.push("an item has no id");
    if (ids.has(item.id)) problems.push(`${at}: the id is used twice`);
    ids.add(item.id);
    if (typeof item.name !== "string" || item.name.trim() === "") problems.push(`${at}: name must be a text that is not blank`);
    if (!whole(item.price, 1, 20)) problems.push(`${at}: price must be a whole number from 1 to 20`);
    if (item.stockUse !== undefined && !whole(item.stockUse, 1, 5)) problems.push(`${at}: stockUse must be a whole number from 1 to 5`);
    if (item.limit !== undefined && !whole(item.limit, 1, 10)) problems.push(`${at}: limit must be a whole number from 1 to 10`);
    if (item.kind === "cosmetic") continue;
    if (item.kind !== "boost") {
      problems.push(`${at}: kind must be cosmetic or boost`);
      continue;
    }
    if (!whole(item.staminaNow, 0, 100)) problems.push(`${at}: staminaNow must be a whole number from 0 to 100`);
    if (item.hasteTicks !== undefined && !whole(item.hasteTicks, 1, 3600)) problems.push(`${at}: hasteTicks must be a whole number from 1 to 3600`);
    if ((item.sluggishTicks === undefined) !== (item.sluggishFactor === undefined)) problems.push(`${at}: sluggishTicks and sluggishFactor go together`);
    if (item.sluggishTicks !== undefined && !whole(item.sluggishTicks, 1, 3600)) problems.push(`${at}: sluggishTicks must be a whole number from 1 to 3600`);
    if (item.sluggishFactor !== undefined && !(typeof item.sluggishFactor === "number" && item.sluggishFactor > 0 && item.sluggishFactor < 1)) problems.push(`${at}: sluggishFactor must be above 0 and below 1`);
  }
  if (goods.shelves.length === 0) problems.push("shelves: there must be at least one shelf");
  goods.shelves.forEach((shelf, i) => {
    if (shelf.length === 0) problems.push(`shelf ${i}: must not be empty`);
    for (const id of shelf) if (!ids.has(id)) problems.push(`shelf ${i}: ${id} is not an item`);
  });
  return problems;
}

export const goodById = (id: string, goods: Goods = GOODS): Good | undefined => goods.items.find((g) => g.id === id);

// The goods the stall with this place in the list of stalls sells, the same all day.
export function shelfOf(stallIndex: number, goods: Goods = GOODS): Good[] {
  const shelf = goods.shelves[stallIndex % goods.shelves.length] ?? [];
  return shelf.flatMap((id) => goodById(id, goods) ?? []);
}

export type NoPurchase = "no elf yet" | "not sold here" | "not enough coins" | "sold out" | "already bought";

// Why this elf cannot buy this good at this stall now, or undefined when it can. A stall is in the list of stalls once it is open.
export function whyNot(state: SimState, workerId: UUID, stallId: UUID, itemId: string, goods: Goods = GOODS): NoPurchase | undefined {
  const worker = state.Workers.find((w) => w.id === workerId);
  if (!worker || worker.releasing) return "no elf yet";
  const index = state.Stalls.findIndex((s) => s.id === stallId);
  const good = goodById(itemId, goods);
  if (index < 0 || !good || !shelfOf(index, goods).some((g) => g.id === good.id)) return "not sold here";
  if ((worker.coins ?? 0) < good.price) return "not enough coins";
  if (state.Stalls[index]!.stock < (good.stockUse ?? 1)) return "sold out";
  if (boughtCount(worker.bought, good.id) >= (good.limit ?? 1)) return "already bought";
  return undefined;
}

export type NoWear = "no elf yet" | "not a cosmetic" | "not bought";

// Why this elf cannot put this good on or off now, or undefined when it can: only a cosmetic it has bought.
export function whyNotWorn(state: SimState, workerId: UUID, itemId: string, goods: Goods = GOODS): NoWear | undefined {
  const worker = state.Workers.find((w) => w.id === workerId);
  if (!worker || worker.releasing) return "no elf yet";
  const good = goodById(itemId, goods);
  if (!good || good.kind !== "cosmetic") return "not a cosmetic";
  if (boughtCount(worker.bought, good.id) < 1) return "not bought";
  return undefined;
}

export const boughtCount = (bought: Record<string, number> | undefined, itemId: string): number => bought?.[itemId] ?? 0;
