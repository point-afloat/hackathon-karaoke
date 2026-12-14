import { describe, expect, it } from "vitest";
import { AVATAR_COLOURS as SHARED, LOOKS as SHARED_LOOKS } from "../../../packages/shared/src/avatar";
import { AVATAR_COLOURS, LOOKS, parseAvatar } from "./avatar";

describe("the viewer's copy of the palette", () => {
  it("is the same as the shared one the server validates with", () => {
    expect(AVATAR_COLOURS).toEqual(SHARED);
    expect(LOOKS).toBe(SHARED_LOOKS);
  });
});

describe("parseAvatar", () => {
  it("reads a valid avatar and takes only its four fields", () => {
    expect(parseAvatar({ look: 2, hat: 0, scarf: 4, coat: 7, login: "x" })).toEqual({ look: 2, hat: 0, scarf: 4, coat: 7 });
  });
  it.each([null, 3, [], { look: 4, hat: 0, scarf: 0, coat: 0 }, { look: 0, hat: 8, scarf: 0, coat: 0 }, { look: 0, hat: 1.5, scarf: 0, coat: 0 }, { look: 0, hat: 0, scarf: 0 }])(
    "gives nothing for %j",
    (value) => {
      expect(parseAvatar(value)).toBeUndefined();
    },
  );
});

describe("the elf's name", () => {
  it("is read cleaned and at most 24 characters, and is optional", () => {
    expect(parseAvatar({ look: 0, hat: 0, scarf: 0, coat: 0, name: "  Pip   the Elf " })).toEqual({ look: 0, hat: 0, scarf: 0, coat: 0, name: "Pip the Elf" });
    expect([...parseAvatar({ look: 0, hat: 0, scarf: 0, coat: 0, name: "x".repeat(60) })!.name!]).toHaveLength(24);
    for (const name of ["", "   ", 5, null]) expect(parseAvatar({ look: 0, hat: 0, scarf: 0, coat: 0, name })).toEqual({ look: 0, hat: 0, scarf: 0, coat: 0 });
  });
});
