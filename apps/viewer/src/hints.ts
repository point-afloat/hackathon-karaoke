// Hints from the fortune teller for the player's own brief: what the server answers (GET and POST /api/hint), what the offer in the tent says
// and the request itself. Pure, so it is tested without a page. The text of a hint is private to its owner: it is only ever shown to them
// and is never written anywhere but the page.
export const HINT_PRICE = 4;
export const HINT_MAX = 3;

type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, "ok" | "status" | "json">>;

export type MyHints = { hints: string[]; left: number; price: number };

export function parseHints(body: unknown): MyHints | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const { hints, left, price } = body as Record<string, unknown>;
  if (!Array.isArray(hints) || !hints.every((h) => typeof h === "string" && h.trim() !== "")) return undefined;
  if (typeof left !== "number" || !Number.isInteger(left) || left < 0) return undefined;
  return { hints: hints as string[], left, price: typeof price === "number" && Number.isInteger(price) && price > 0 ? price : HINT_PRICE };
}

// The hints the player already has (the server also delivers one that was paid for and not kept). Nothing when it did not work.
export async function loadHints(fetchFn: FetchLike): Promise<MyHints | undefined> {
  try {
    const response = await fetchFn("/api/hint");
    return response.ok ? parseHints(await response.json().catch(() => undefined)) : undefined;
  } catch {
    return undefined;
  }
}

export type Asked = ({ ok: true } & MyHints) | { ok: false; reason: string };

// Pays for a hint and gets it. The server takes the coins through the sim, so this can take a few seconds (a busy sign shows meanwhile).
export async function askForHint(fetchFn: FetchLike): Promise<Asked> {
  try {
    const response = await fetchFn("/api/hint", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const body = await response.json().catch(() => undefined);
    const got = response.ok ? parseHints(body) : undefined;
    if (got) return { ok: true, ...got };
    const error = (body as { error?: unknown } | undefined)?.error;
    return { ok: false, reason: typeof error === "string" ? error : response.status === 429 ? "too many requests, wait a moment" : "that did not work" };
  } catch {
    return { ok: false, reason: "the market cannot be reached" };
  }
}

export type Offer = { label: string; reason?: string }; // `reason` set: the offer is disabled and says why

// The offer in the tent, from what the frame and the page know. A viewer who is not signed in gets none.
export function hintOffer(signedIn: boolean, hasBrief: boolean, elf: { coins: number; hints: number } | undefined, price: number = HINT_PRICE): Offer | undefined {
  if (!signedIn) return undefined;
  const left = Math.max(0, HINT_MAX - (elf?.hints ?? 0));
  const label = `Ask for a hint (${price} coins, ${left} left)`;
  if (!hasBrief) return { label, reason: "no brief yet" };
  if (!elf) return { label, reason: "no elf yet" };
  if (left === 0) return { label, reason: "no hints left" };
  if (elf.coins < price) return { label, reason: "not enough coins" };
  return { label };
}

export const askedMessage = (): string => "The fortune teller leans over the ball and whispers a hint";
export const refusedHint = (reason: string): string => `No hint: ${reason}`;
