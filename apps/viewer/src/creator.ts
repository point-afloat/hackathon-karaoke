import { AVATAR_COLOURS, LOOKS, cleanElfName, parseAvatar, type Avatar } from "./avatar.js";

// The elf creator: a draft of the avatar being made, and talking to the server about it. Pure
// state and requests; the page builds the DOM from them with textContent only.
export type ItemName = "hat" | "scarf" | "coat";
export const ITEM_LABELS: Record<ItemName, string> = { hat: "Hat", scarf: "Scarf", coat: "Coat" };
export const ITEMS: readonly ItemName[] = ["hat", "scarf", "coat"];

// What a new player starts with: the first elf in its own colours (green hat and coat, red scarf).
export const DEFAULT_AVATAR: Avatar = { look: 0, hat: 1, scarf: 0, coat: 1 };

// The name is kept as typed while the player types (so a space can be typed); it is cleaned when it is saved. An empty one is no name.
export const setName = (draft: Avatar, text: string): Avatar => {
  const { name: _old, ...rest } = draft;
  return text === "" ? rest : { ...rest, name: text };
};

export const setLook = (draft: Avatar, look: number): Avatar => (Number.isInteger(look) && look >= 0 && look < LOOKS ? { ...draft, look } : draft);

export const setColour = (draft: Avatar, item: ItemName, colour: number): Avatar =>
  Number.isInteger(colour) && colour >= 0 && colour < AVATAR_COLOURS.length ? { ...draft, [item]: colour } : draft;

// The CSS colour of a swatch, from the hue and saturation factor of the palette.
export const swatchCss = (colour: number): string => {
  const c = AVATAR_COLOURS[colour];
  return c ? `hsl(${c.hue} ${Math.round(c.sat * 65)}% 52%)` : "#888";
};

export const colourName = (colour: number): string => AVATAR_COLOURS[colour]?.name ?? "unknown";

type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, "status" | "ok" | "json">>;

export type AvatarState =
  | { kind: "signed-out" }
  | { kind: "none" } // signed in, nothing saved yet
  | { kind: "has"; avatar: Avatar }
  | { kind: "unavailable" }; // the server has no avatars

export async function loadAvatar(fetchFn: FetchLike): Promise<AvatarState> {
  try {
    const response = await fetchFn("/api/avatar");
    if (response.status === 401) return { kind: "signed-out" };
    if (response.status === 404) {
      // 404 is also what a server without an avatar store says; tell them apart by the body
      const body = (await response.json().catch(() => undefined)) as { error?: unknown } | undefined;
      return body?.error === "no avatar yet" ? { kind: "none" } : { kind: "unavailable" };
    }
    if (!response.ok) return { kind: "unavailable" };
    const avatar = parseAvatar(await response.json().catch(() => undefined));
    return avatar ? { kind: "has", avatar } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

// The creator opens by itself only for a signed-in player with no avatar yet.
export const opensByItself = (state: AvatarState): boolean => state.kind === "none";

export type SaveResult = { ok: true; avatar: Avatar; message: string } | { ok: false; message: string };

// What is sent: the name cleaned the way the server cleans it, and left out when empty.
export const withCleanName = (draft: Avatar): Avatar => setName(draft, cleanElfName(draft.name) ?? "");

export async function saveAvatar(fetchFn: FetchLike, draft: Avatar): Promise<SaveResult> {
  try {
    const response = await fetchFn("/api/avatar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(withCleanName(draft)),
    });
    if (response.ok) {
      const avatar = parseAvatar(await response.json().catch(() => undefined)) ?? draft;
      return { ok: true, avatar, message: "Saved. Your elf looks like this from now on." };
    }
    const body = (await response.json().catch(() => undefined)) as { error?: unknown } | undefined;
    const why = typeof body?.error === "string" ? body.error : `status ${response.status}`;
    return { ok: false, message: `Not saved: ${why}` };
  } catch {
    return { ok: false, message: "Not saved: the server could not be reached." };
  }
}
