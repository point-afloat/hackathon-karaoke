// The preferences panel: which task kinds a player's elf takes first and which never.
// Pure state and requests; the page builds the DOM from them with textContent only.
export const KIND_LABELS: Record<string, string> = {
  refill: "Refill stalls",
  polish_stall: "Polish a stall",
  decorate_square: "Decorate the square",
  pet_cat: "Pet a cat",
  help_visitor: "Help a visitor",
};

// What the elf does without being told: the more valuable work first.
const DEFAULT_ORDER = ["decorate_square", "help_visitor", "pet_cat", "polish_stall", "refill"];

export type Row = { kind: string; never: boolean };
export type Draft = { rows: Row[]; coins: number; stamina: number };

export type PrefState = { kind: "signed-out" } | { kind: "unavailable" } | { kind: "ready"; draft: Draft };

const kindList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((k): k is string => typeof k === "string") : []);

// The rows from the server's answer: the player's own order first, then the kinds they did
// not list by default value, and the refused ones marked "never" at the end.
export function draftFrom(body: unknown): Draft | undefined {
  const o = body as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return undefined;
  const known = kindList(o["kinds"]);
  if (known.length === 0) return undefined;
  const order = kindList(o["order"]).filter((k) => known.includes(k));
  const refused = kindList(o["refused"]).filter((k) => known.includes(k) && !order.includes(k));
  const rest = known
    .filter((k) => !order.includes(k) && !refused.includes(k))
    .sort((a, b) => DEFAULT_ORDER.indexOf(a) - DEFAULT_ORDER.indexOf(b));
  const num = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
  return {
    rows: [...order, ...rest].map((kind) => ({ kind, never: false })).concat(refused.map((kind) => ({ kind, never: true }))),
    coins: Math.floor(num(o["coins"], 0)),
    stamina: Math.round(num(o["stamina"], 100)),
  };
}

// Moves a row up (-1) or down (+1); the ends stay where they are.
export function move(draft: Draft, kind: string, delta: -1 | 1): Draft {
  const i = draft.rows.findIndex((r) => r.kind === kind);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= draft.rows.length) return draft;
  const rows = draft.rows.slice();
  [rows[i], rows[j]] = [rows[j]!, rows[i]!];
  return { ...draft, rows };
}

// A kind marked never leaves the order (and goes to the end of the list); marking it again brings it back.
export function toggleNever(draft: Draft, kind: string): Draft {
  const row = draft.rows.find((r) => r.kind === kind);
  if (!row) return draft;
  const others = draft.rows.filter((r) => r.kind !== kind);
  const active = others.filter((r) => !r.never);
  const never = others.filter((r) => r.never);
  return row.never
    ? { ...draft, rows: [...active, { kind, never: false }, ...never] }
    : { ...draft, rows: [...active, ...never, { kind, never: true }] };
}

// The body of POST /api/preferences.
export const toRequest = (draft: Draft): { order: string[]; refused: string[] } => ({
  order: draft.rows.filter((r) => !r.never).map((r) => r.kind),
  refused: draft.rows.filter((r) => r.never).map((r) => r.kind),
});

type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, "status" | "ok" | "json">>;

export async function loadPreferences(fetchFn: FetchLike): Promise<PrefState> {
  try {
    const response = await fetchFn("/api/preferences");
    if (response.status === 401) return { kind: "signed-out" };
    if (!response.ok) return { kind: "unavailable" };
    const draft = draftFrom(await response.json());
    return draft ? { kind: "ready", draft } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export type SaveResult = { ok: true; message: string } | { ok: false; message: string };

// A refused save gives the server's message back, so the player can read why; the draft stays as it is.
export async function savePreferences(fetchFn: FetchLike, draft: Draft): Promise<SaveResult> {
  try {
    const response = await fetchFn("/api/preferences", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(toRequest(draft)),
    });
    if (response.ok) return { ok: true, message: "Saved. Your elf uses it from the next task." };
    const body = (await response.json().catch(() => undefined)) as { error?: unknown } | undefined;
    const why = typeof body?.error === "string" ? body.error : `status ${response.status}`;
    return { ok: false, message: `Not saved: ${why}` };
  } catch {
    return { ok: false, message: "Not saved: the server could not be reached." };
  }
}
