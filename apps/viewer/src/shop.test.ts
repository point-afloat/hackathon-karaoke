import { describe, expect, it } from "vitest";
import { boughtMessage, buyGood, itemIconUrl, effectLine, loadGoods, parseGoods, refusedMessage, shelfOf, shopRows, setWorn, wardrobeRows, type Goods } from "./shop";

const GOODS: Goods = {
  items: [
    { id: "mulled_wine", name: "Mulled wine", price: 4, kind: "boost", staminaNow: 40, sluggishTicks: 300, sluggishFactor: 0.5, limit: 3 },
    { id: "red_scarf", name: "Red scarf", price: 3, kind: "cosmetic" },
    { id: "roasted_almonds", name: "Roasted almonds", price: 2, kind: "boost", staminaNow: 15, limit: 5 },
  ],
  shelves: [["mulled_wine", "red_scarf"], ["roasted_almonds"]],
};
const reply = (status: number, body: unknown) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });

describe("parseGoods", () => {
  it("reads what the server sends and leaves out items it cannot read", () => {
    expect(parseGoods(JSON.parse(JSON.stringify(GOODS)))).toEqual(GOODS);
    const some = parseGoods({ items: [{ id: "a", name: "A", price: 1, kind: "cosmetic" }, { id: "b", price: 1, kind: "cosmetic" }, null, { id: "c", name: "C", price: "x", kind: "boost" }], shelves: [["a", 7, ""]] });
    expect(some).toEqual({ items: [{ id: "a", name: "A", price: 1, kind: "cosmetic" }], shelves: [["a"]] });
  });
  it("gives nothing for a wrong shape", () => {
    for (const bad of [undefined, null, 4, {}, { items: [] }, { items: {}, shelves: [] }]) expect(parseGoods(bad)).toBeUndefined();
  });
  it("loads from /api/goods and gives nothing on a failure", async () => {
    expect(await loadGoods(reply(200, GOODS))).toEqual(GOODS);
    expect(await loadGoods(reply(500, GOODS))).toBeUndefined();
    expect(await loadGoods(async () => { throw new Error("offline"); })).toBeUndefined();
  });
});

describe("shelfOf and effectLine", () => {
  it("takes shelf i modulo the number of shelves", () => {
    expect(shelfOf(GOODS, 0).map((g) => g.id)).toEqual(["mulled_wine", "red_scarf"]);
    expect(shelfOf(GOODS, 3).map((g) => g.id)).toEqual(["roasted_almonds"]);
    expect(shelfOf({ items: [], shelves: [] }, 2)).toEqual([]);
  });
  it("says what a good does", () => {
    expect(effectLine(GOODS.items[0]!)).toBe("+40 stamina, but slow for 5 min (50% speed)");
    expect(effectLine(GOODS.items[1]!)).toBe("Something to wear");
    expect(effectLine(GOODS.items[2]!)).toBe("+15 stamina");
  });
});

describe("shopRows", () => {
  const me = (coins: number, bought: Record<string, number> = {}) => ({ workerId: "w", coins, bought });
  it("shows prices and no button to a viewer who is not signed in", () => {
    const rows = shopRows(GOODS, 0, 8, false, undefined);
    expect(rows.map((r) => [r.name, r.price, r.button])).toEqual([["Mulled wine", 4, "none"], ["Red scarf", 3, "none"]]);
  });
  it("offers a button when the viewer can pay, and says why not otherwise", () => {
    expect(shopRows(GOODS, 0, 8, true, me(10)).map((r) => r.button)).toEqual(["buy", "buy"]);
    expect(shopRows(GOODS, 0, 8, true, undefined).map((r) => r.button)).toEqual([{ disabled: "no elf yet" }, { disabled: "no elf yet" }]);
    expect(shopRows(GOODS, 0, 8, true, me(3)).map((r) => r.button)).toEqual([{ disabled: "not enough coins" }, "buy"]);
    expect(shopRows(GOODS, 0, 0.5, true, me(10)).map((r) => r.button)).toEqual([{ disabled: "sold out" }, { disabled: "sold out" }]);
    expect(shopRows(GOODS, 0, 8, true, me(10, { red_scarf: 1, mulled_wine: 2 })).map((r) => r.button)).toEqual(["buy", { disabled: "already bought" }]);
  });
});

describe("buyGood", () => {
  it("posts the stall and the item and gives the coins left", async () => {
    let seen: { url: string; init?: RequestInit } | undefined;
    const got = await buyGood(async (url, init) => { seen = { url, ...(init ? { init } : {}) }; return { ok: true, status: 200, json: async () => ({ coins: 6 }) }; }, "s1", "mulled_wine");
    expect(got).toEqual({ ok: true, coins: 6 });
    expect(seen!.url).toBe("/api/purchase");
    expect(seen!.init!.method).toBe("POST");
    expect(JSON.parse(String(seen!.init!.body))).toEqual({ stallId: "s1", itemId: "mulled_wine" });
  });
  it("gives the reason of a refusal, and a plain one for a failure", async () => {
    expect(await buyGood(reply(409, { error: "not enough coins" }), "s", "i")).toEqual({ ok: false, reason: "not enough coins" });
    expect(await buyGood(reply(429, {}), "s", "i")).toEqual({ ok: false, reason: "too many requests, wait a moment" });
    expect(await buyGood(reply(500, "x"), "s", "i")).toEqual({ ok: false, reason: "that did not work" });
    expect(await buyGood(async () => { throw new Error("offline"); }, "s", "i")).toEqual({ ok: false, reason: "the market cannot be reached" });
  });
  it("words the messages for the ticker", () => {
    expect(boughtMessage("Mulled wine")).toBe("You bought mulled wine");
    expect(refusedMessage("sold out")).toBe("Not bought: sold out");
  });
});

describe("the wardrobe", () => {
  const cosmetics = GOODS.items.filter((g) => g.kind === "cosmetic");
  const first = cosmetics[0]!;
  const second = cosmetics[1] ?? first;

  it("lists only the cosmetics the elf has bought, ticked while worn", () => {
    const bought = Object.fromEntries(GOODS.items.map((g) => [g.id, 1]));
    const rows = wardrobeRows(GOODS, bought, [first.id]);
    expect(rows.map((r) => r.id)).toEqual(cosmetics.map((g) => g.id)); // no boost, only cosmetics
    expect(rows.find((r) => r.id === first.id)!.worn).toBe(true);
    if (second !== first) expect(rows.find((r) => r.id === second.id)!.worn).toBe(false);
    expect(wardrobeRows(GOODS, { [first.id]: 1 }, []).map((r) => r.id)).toEqual([first.id]);
  });

  it("lists nothing for an elf that bought nothing, or a cosmetic this viewer does not know", () => {
    expect(wardrobeRows(GOODS, {}, [])).toEqual([]);
    expect(wardrobeRows(GOODS, { unknown_thing: 1 }, ["unknown_thing"])).toEqual([]);
  });

  it("shows a choice the frames have not shown yet", () => {
    const rows = wardrobeRows(GOODS, { [first.id]: 1 }, [first.id], new Map([[first.id, false]]));
    expect(rows[0]!.worn).toBe(false);
  });
});

describe("setWorn", () => {
  const reply = (status: number, body: unknown) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  it("posts the item and the choice as JSON, and gives what is worn now", async () => {
    let seen: { url: string; init?: RequestInit } | undefined;
    const result = await setWorn(async (url, init) => { seen = { url, ...(init ? { init } : {}) }; return { ok: true, status: 200, json: async () => ({ wears: ["red_scarf"] }) }; }, "red_scarf", true);
    expect(result).toEqual({ ok: true, wears: ["red_scarf"] });
    expect(seen!.url).toBe("/api/wear");
    expect(seen!.init!.method).toBe("POST");
    expect(JSON.parse(String(seen!.init!.body))).toEqual({ itemId: "red_scarf", on: true });
  });
  it("gives the reason of a refusal, a limit, a bad answer or no connection", async () => {
    expect(await setWorn(reply(409, { error: "not bought" }), "x", true)).toEqual({ ok: false, reason: "not bought" });
    expect(await setWorn(reply(429, {}), "x", true)).toEqual({ ok: false, reason: "too many requests, wait a moment" });
    expect(await setWorn(reply(200, { nonsense: 1 }), "x", true)).toEqual({ ok: false, reason: "that did not work" });
    expect(await setWorn(async () => { throw new Error("offline"); }, "x", true)).toEqual({ ok: false, reason: "the market cannot be reached" });
  });
});

describe("itemIconUrl", () => {
  it("names the picture of a good, and escapes what is not a plain id", () => {
    expect(itemIconUrl("red_scarf")).toBe("/assets/ui/item_red_scarf.png");
    expect(itemIconUrl("../x")).not.toContain("../");
  });
});

describe("effectLine for a speed-up", () => {
  it("says the elf works twice as fast, for how long", () => {
    expect(effectLine({ id: "x", name: "X", price: 4, kind: "boost", staminaNow: 35, hasteTicks: 120 })).toBe("+35 stamina, twice as fast for 2 min");
  });
});
