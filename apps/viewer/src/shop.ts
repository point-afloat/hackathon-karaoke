// The goods of a stall, for the panel inside it: what the server lists (GET /api/goods), which rows this viewer sees and what they say, and the
// purchase itself (POST /api/purchase). Pure, so it is tested without a page; the sim decides whether a purchase counts.
export type Good = {
  id: string;
  name: string;
  price: number;
  stockUse?: number;
  limit?: number;
  kind: "cosmetic" | "boost";
  staminaNow?: number;
  sluggishTicks?: number;
  sluggishFactor?: number;
  hasteTicks?: number;
};
export type Goods = { items: Good[]; shelves: string[][] };

type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, "ok" | "status" | "json">>;

const text = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function parseGood(raw: unknown): Good | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const g = raw as Record<string, unknown>;
  if (!text(g["id"]) || !text(g["name"]) || !num(g["price"]) || (g["kind"] !== "cosmetic" && g["kind"] !== "boost")) return undefined;
  const optional = (key: string): number | undefined => (num(g[key]) ? (g[key] as number) : undefined);
  const stockUse = optional("stockUse");
  const limit = optional("limit");
  const staminaNow = optional("staminaNow");
  const sluggishTicks = optional("sluggishTicks");
  const sluggishFactor = optional("sluggishFactor");
  const hasteTicks = optional("hasteTicks");
  return {
    id: g["id"],
    name: g["name"],
    price: g["price"],
    kind: g["kind"],
    ...(stockUse !== undefined ? { stockUse } : {}),
    ...(limit !== undefined ? { limit } : {}),
    ...(staminaNow !== undefined ? { staminaNow } : {}),
    ...(sluggishTicks !== undefined ? { sluggishTicks } : {}),
    ...(sluggishFactor !== undefined ? { sluggishFactor } : {}),
    ...(hasteTicks !== undefined ? { hasteTicks } : {}),
  };
}

// The catalogue as the server sends it; items it cannot read are left out, and nothing at all when the shape is wrong.
export function parseGoods(body: unknown): Goods | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const { items, shelves } = body as Record<string, unknown>;
  if (!Array.isArray(items) || !Array.isArray(shelves)) return undefined;
  const good = items.flatMap((i) => parseGood(i) ?? []);
  const shelf = shelves.map((s) => (Array.isArray(s) ? s.filter(text) : []));
  return { items: good, shelves: shelf };
}

export async function loadGoods(fetchFn: FetchLike): Promise<Goods | undefined> {
  try {
    const response = await fetchFn("/api/goods");
    return response.ok ? parseGoods(await response.json().catch(() => undefined)) : undefined;
  } catch {
    return undefined;
  }
}

// What the stall with this place in the list of stalls sells: shelf i modulo the number of shelves, the same all day (as in the sim).
export function shelfOf(goods: Goods, stallIndex: number): Good[] {
  if (goods.shelves.length === 0) return [];
  const shelf = goods.shelves[stallIndex % goods.shelves.length] ?? [];
  return shelf.flatMap((id) => goods.items.find((g) => g.id === id) ?? []);
}

// One line on what a good does, from its numbers (ticks are seconds at one tick a second).
export function effectLine(good: Good): string {
  if (good.kind === "cosmetic") return "Something to wear";
  const parts: string[] = [];
  if (good.staminaNow) parts.push(`+${good.staminaNow} stamina`);
  if (good.hasteTicks !== undefined) parts.push(`twice as fast for ${Math.round(good.hasteTicks / 60)} min`);
  if (good.sluggishTicks !== undefined && good.sluggishFactor !== undefined) {
    parts.push(`but slow for ${Math.round(good.sluggishTicks / 60)} min (${Math.round(good.sluggishFactor * 100)}% speed)`);
  }
  return parts.join(", ") || "A little pick-me-up";
}

export type Me = { workerId: string; coins: number; bought: Record<string, number> };
export type ShopRow = { id: string; name: string; price: number; effect: string; button: "buy" | "none" | { disabled: string } };

// The rows of the panel. A viewer who is not signed in sees the goods and prices and no button; one without an elf cannot buy yet.
export function shopRows(goods: Goods, stallIndex: number, stock: number, signedIn: boolean, me: Me | undefined): ShopRow[] {
  return shelfOf(goods, stallIndex).map((good) => {
    const row = { id: good.id, name: good.name, price: good.price, effect: effectLine(good) };
    if (!signedIn) return { ...row, button: "none" as const };
    if (!me) return { ...row, button: { disabled: "no elf yet" } };
    if ((me.bought[good.id] ?? 0) >= (good.limit ?? 1)) return { ...row, button: { disabled: "already bought" } };
    if (me.coins < good.price) return { ...row, button: { disabled: "not enough coins" } };
    if (stock < (good.stockUse ?? 1)) return { ...row, button: { disabled: "sold out" } };
    return { ...row, button: "buy" as const };
  });
}

export type Bought = { ok: true; coins: number } | { ok: false; reason: string };

export async function buyGood(fetchFn: FetchLike, stallId: string, itemId: string): Promise<Bought> {
  try {
    const response = await fetchFn("/api/purchase", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ stallId, itemId }) });
    const body = (await response.json().catch(() => undefined)) as Record<string, unknown> | undefined;
    if (response.ok && typeof body?.["coins"] === "number") return { ok: true, coins: body["coins"] };
    return { ok: false, reason: typeof body?.["error"] === "string" ? body["error"] : response.status === 429 ? "too many requests, wait a moment" : "that did not work" };
  } catch {
    return { ok: false, reason: "the market cannot be reached" };
  }
}

export const boughtMessage = (name: string): string => `You bought ${name.toLowerCase()}`;
export const refusedMessage = (reason: string): string => `Not bought: ${reason}`;

// The wardrobe in the elf customizer: the cosmetics this elf has bought, each ticked while worn. `pending` holds a choice the player made that the
// frames have not shown yet, so a box does not jump back while the sim catches up.
export type WardrobeRow = { id: string; name: string; worn: boolean };

export function wardrobeRows(goods: Goods, bought: Record<string, number>, wears: readonly string[], pending: ReadonlyMap<string, boolean> = new Map()): WardrobeRow[] {
  return goods.items
    .filter((g) => g.kind === "cosmetic" && (bought[g.id] ?? 0) > 0)
    .map((g) => ({ id: g.id, name: g.name, worn: pending.get(g.id) ?? wears.includes(g.id) }));
}

export type Worn = { ok: true; wears: string[] } | { ok: false; reason: string };

// Puts a cosmetic the player has bought on or off (POST /api/wear); the server speaks for the player's own elf only.
export async function setWorn(fetchFn: FetchLike, itemId: string, on: boolean): Promise<Worn> {
  try {
    const response = await fetchFn("/api/wear", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ itemId, on }) });
    const body = (await response.json().catch(() => undefined)) as Record<string, unknown> | undefined;
    const wears = body?.["wears"];
    if (response.ok && Array.isArray(wears) && wears.every((w) => typeof w === "string")) return { ok: true, wears: wears as string[] };
    return { ok: false, reason: typeof body?.["error"] === "string" ? body["error"] : response.status === 429 ? "too many requests, wait a moment" : "that did not work" };
  } catch {
    return { ok: false, reason: "the market cannot be reached" };
  }
}

export const NOTHING_OWNED = "You own nothing to wear yet: goods are bought at the stalls.";

// The picture of a good, from assets/build_items.py. A good this viewer has no picture for (one of a newer game) is shown without it.
export const itemIconUrl = (id: string): string => `/assets/ui/item_${encodeURIComponent(id)}.png`;
