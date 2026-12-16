// A player's avatar: one of the four elf looks and a colour for each of three items. The server
// validates it and the viewer draws it, so the palette is defined here once (the viewer, which
// is built on its own, keeps a copy of the hues and a test compares the two).
export const LOOKS = 4;

export const ITEMS = ["hat", "scarf", "coat"] as const;
export type Item = (typeof ITEMS)[number];

// hue in degrees; `sat` scales the saturation of the original pixels (cream is nearly colourless)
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

export const COLOURS = AVATAR_COLOURS.length;

// `name` is what the player calls their elf, typed by them when they make it; it is the only name the market shows besides the GitHub login.
export type Avatar = { look: number; hat: number; scarf: number; coat: number; name?: string };

export const MAX_ELF_NAME = 24;

// A name made safe to show: control and format characters become spaces, spaces collapse, at most 24 characters (not cut in the middle of a symbol);
// nothing when it is empty or not text.
export function cleanElfName(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = [...value.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim()].slice(0, MAX_ELF_NAME).join("").trim();
  return text === "" ? undefined : text;
}

const whole = (value: unknown, below: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < below;

// Reads an avatar from anything (a request body): only the known fields are taken (the name is optional), and
// every one must be a whole number in range. Anything else is ignored; a bad value gives undefined.
export function parseAvatar(value: unknown): Avatar | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const o = value as Record<string, unknown>;
  if (!whole(o["look"], LOOKS) || !whole(o["hat"], COLOURS) || !whole(o["scarf"], COLOURS) || !whole(o["coat"], COLOURS)) return undefined;
  const name = cleanElfName(o["name"]);
  return { look: o["look"], hat: o["hat"], scarf: o["scarf"], coat: o["coat"], ...(name ? { name } : {}) };
}

export const validAvatar = (value: unknown): value is Avatar => parseAvatar(value) !== undefined;
