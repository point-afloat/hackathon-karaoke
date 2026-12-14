import { describe, expect, it } from "vitest";
import { DEFAULT_AVATAR, loadAvatar, opensByItself, saveAvatar, setColour, setLook, setName, swatchCss } from "./creator";

const reply = (status: number, body: unknown) => async () => ({ status, ok: status >= 200 && status < 300, json: async () => body });
const mine = { look: 1, hat: 3, scarf: 0, coat: 5 };

describe("the draft", () => {
  it("changes one thing at a time and ignores values out of range", () => {
    expect(setLook(DEFAULT_AVATAR, 2).look).toBe(2);
    expect(setLook(DEFAULT_AVATAR, 4)).toBe(DEFAULT_AVATAR);
    expect(setColour(DEFAULT_AVATAR, "scarf", 5)).toEqual({ ...DEFAULT_AVATAR, scarf: 5 });
    expect(setColour(DEFAULT_AVATAR, "hat", 8)).toBe(DEFAULT_AVATAR);
    expect(setColour(DEFAULT_AVATAR, "coat", 1.5)).toBe(DEFAULT_AVATAR);
    expect(DEFAULT_AVATAR).toEqual({ look: 0, hat: 1, scarf: 0, coat: 1 }); // not mutated
  });
  it("gives each colour a CSS swatch", () => {
    for (let c = 0; c < 8; c++) expect(swatchCss(c)).toMatch(/^hsl\(/);
  });
});

describe("loadAvatar", () => {
  it("tells signed out, none yet, has one and unavailable apart", async () => {
    expect(await loadAvatar(reply(401, { error: "not signed in" }))).toEqual({ kind: "signed-out" });
    expect(await loadAvatar(reply(404, { error: "no avatar yet" }))).toEqual({ kind: "none" });
    expect(await loadAvatar(reply(404, { error: "not found" }))).toEqual({ kind: "unavailable" });
    expect(await loadAvatar(reply(200, mine))).toEqual({ kind: "has", avatar: mine });
    expect(await loadAvatar(reply(200, { look: 9 }))).toEqual({ kind: "unavailable" });
    expect(await loadAvatar(async () => { throw new Error("down"); })).toEqual({ kind: "unavailable" });
  });
  it("opens the creator by itself only for a signed-in player with no avatar", () => {
    expect(opensByItself({ kind: "none" })).toBe(true);
    for (const kind of [{ kind: "has", avatar: mine }, { kind: "signed-out" }, { kind: "unavailable" }] as const) expect(opensByItself(kind)).toBe(false);
  });
});

describe("saveAvatar", () => {
  it("posts the draft as JSON and returns what the server stored", async () => {
    let seen: { url: string; init?: RequestInit } | undefined;
    const result = await saveAvatar(async (url, init) => { seen = { url, ...(init ? { init } : {}) }; return { status: 200, ok: true, json: async () => mine }; }, mine);
    expect(result).toMatchObject({ ok: true, avatar: mine });
    expect(seen?.url).toBe("/api/avatar");
    expect(seen?.init?.method).toBe("POST");
    expect(JSON.parse(String(seen?.init?.body))).toEqual(mine);
  });
  it("says why it was not saved, and keeps the draft with the caller", async () => {
    expect(await saveAvatar(reply(429, { error: "too many requests" }), mine)).toEqual({ ok: false, message: "Not saved: too many requests" });
    expect(await saveAvatar(reply(500, undefined), mine)).toMatchObject({ ok: false });
    expect(await saveAvatar(async () => { throw new Error("down"); }, mine)).toMatchObject({ ok: false });
  });
});

describe("the elf's name", () => {
  it("is kept as typed in the draft, and an empty one is no name", () => {
    expect(setName(DEFAULT_AVATAR, "Pip ")).toEqual({ ...DEFAULT_AVATAR, name: "Pip " });
    expect(setName({ ...DEFAULT_AVATAR, name: "Pip" }, "")).toEqual(DEFAULT_AVATAR);
  });
  it("is sent cleaned, and left out when it is only spaces", async () => {
    const bodies: unknown[] = [];
    const fetchFn = async (_url: string, init?: RequestInit) => { bodies.push(JSON.parse(String(init?.body))); return { status: 200, ok: true, json: async () => DEFAULT_AVATAR }; };
    await saveAvatar(fetchFn, { ...DEFAULT_AVATAR, name: "  Pip   the Elf " });
    await saveAvatar(fetchFn, { ...DEFAULT_AVATAR, name: "   " });
    expect(bodies).toEqual([{ ...DEFAULT_AVATAR, name: "Pip the Elf" }, DEFAULT_AVATAR]);
  });
});
