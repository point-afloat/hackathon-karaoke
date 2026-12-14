// A player's avatar as the viewer knows it. The palette is a copy of packages/shared/src/avatar.ts
// (the viewer is built on its own and cannot import it); avatar.test.ts compares the two.
export const LOOKS = 4;

export const AVATAR_COLOURS = [
  { name: "red", hue: 2, sat: 1 },
  { name: "green", hue: 125, sat: 0.9 },
  { name: "blue", hue: 215, sat: 1 },
  { name: "purple", hue: 275, sat: 0.9 },
  { name: "pink", hue: 330, sat: 0.85 },
  { name: "gold", hue: 44, sat: 1 },
  { name: "teal", hue: 176, sat: 0.9 },
  { name: "cream", hue: 38, sat: 0.3 },
] as const;

// `name` is what the player calls their elf, typed by them in the creator (a copy of cleanElfName in packages/shared/src/avatar.ts).
export type Avatar = { look: number; hat: number; scarf: number; coat: number; name?: string };

export const MAX_ELF_NAME = 24;

export function cleanElfName(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = [...value.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim()].slice(0, MAX_ELF_NAME).join("").trim();
  return text === "" ? undefined : text;
}

const whole = (value: unknown, below: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < below;

// Reads an avatar from a list sent by the server; anything out of range gives undefined, so a
// broken entry draws the default elf instead of something odd.
export function parseAvatar(value: unknown): Avatar | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const o = value as Record<string, unknown>;
  const n = AVATAR_COLOURS.length;
  if (!whole(o["look"], LOOKS) || !whole(o["hat"], n) || !whole(o["scarf"], n) || !whole(o["coat"], n)) return undefined;
  const name = cleanElfName(o["name"]);
  return { look: o["look"], hat: o["hat"], scarf: o["scarf"], coat: o["coat"], ...(name ? { name } : {}) };
}
