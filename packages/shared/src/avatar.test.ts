import { describe, expect, it } from "vitest";
import { AVATAR_COLOURS, COLOURS, ITEMS, LOOKS, cleanElfName, MAX_ELF_NAME, parseAvatar, validAvatar } from "./avatar";

describe("the palette", () => {
  it("has the 8 colours in order, with distinct names and hues in range", () => {
    expect(AVATAR_COLOURS.map((c) => c.name)).toEqual(["red", "green", "blue", "purple", "pink", "gold", "teal", "cream"]);
    expect(COLOURS).toBe(8);
    expect(new Set(AVATAR_COLOURS.map((c) => c.hue)).size).toBe(8);
    for (const c of AVATAR_COLOURS) {
      expect(c.hue).toBeGreaterThanOrEqual(0);
      expect(c.hue).toBeLessThan(360);
      expect(c.sat).toBeGreaterThan(0);
      expect(c.sat).toBeLessThanOrEqual(1);
    }
  });

  it("has four looks and three items", () => {
    expect(LOOKS).toBe(4);
    expect(ITEMS).toEqual(["hat", "scarf", "coat"]);
  });
});

describe("parseAvatar", () => {
  it("accepts look 2, hat 0, scarf 4 and coat 7", () => {
    expect(parseAvatar({ look: 2, hat: 0, scarf: 4, coat: 7 })).toEqual({ look: 2, hat: 0, scarf: 4, coat: 7 });
  });

  it("accepts the ends of the ranges", () => {
    expect(validAvatar({ look: 0, hat: 0, scarf: 0, coat: 0 })).toBe(true);
    expect(validAvatar({ look: 3, hat: 7, scarf: 7, coat: 7 })).toBe(true);
  });

  it.each([
    ["look 4", { look: 4, hat: 0, scarf: 0, coat: 0 }],
    ["look -1", { look: -1, hat: 0, scarf: 0, coat: 0 }],
    ["colour 8", { look: 0, hat: 8, scarf: 0, coat: 0 }],
    ["a fraction", { look: 0, hat: 1.5, scarf: 0, coat: 0 }],
    ["a string", { look: 0, hat: "1", scarf: 0, coat: 0 }],
    ["NaN", { look: 0, hat: NaN, scarf: 0, coat: 0 }],
    ["Infinity", { look: 0, hat: Infinity, scarf: 0, coat: 0 }],
    ["a missing field", { look: 0, hat: 0, scarf: 0 }],
    ["null", null],
    ["an array", [0, 0, 0, 0]],
    ["a string body", "avatar"],
  ])("rejects %s", (_name, value) => {
    expect(parseAvatar(value)).toBeUndefined();
    expect(validAvatar(value)).toBe(false);
  });

  it("takes only the four fields, ignoring others such as a login", () => {
    const avatar = parseAvatar({ look: 1, hat: 3, scarf: 0, coat: 5, login: "someone-else", extra: { x: 1 } });
    expect(avatar).toEqual({ look: 1, hat: 3, scarf: 0, coat: 5 });
    expect(Object.keys(avatar!)).toEqual(["look", "hat", "scarf", "coat"]);
  });
});

describe("the elf's name", () => {
  it("is trimmed, collapsed, stripped of control characters and cut to 24 characters, not in the middle of a symbol", () => {
    expect(cleanElfName("  Pip   the Elf ")).toBe("Pip the Elf");
    expect(cleanElfName("Pi\u0000p\u202eX\nY")).toBe("Pi p X Y");
    expect([...cleanElfName("x".repeat(60))!]).toHaveLength(MAX_ELF_NAME);
    expect([...cleanElfName("🎄".repeat(60))!]).toHaveLength(MAX_ELF_NAME);
  });
  it("is nothing when empty, only control characters, or not text", () => {
    for (const v of ["", "   ", "\u0000\u0001", null, undefined, 5, {}]) expect(cleanElfName(v)).toBeUndefined();
  });
  it("is an optional part of an avatar", () => {
    expect(parseAvatar({ look: 1, hat: 2, scarf: 3, coat: 4, name: " Pip " })).toEqual({ look: 1, hat: 2, scarf: 3, coat: 4, name: "Pip" });
    expect(parseAvatar({ look: 1, hat: 2, scarf: 3, coat: 4 })).toEqual({ look: 1, hat: 2, scarf: 3, coat: 4 });
  });
});
