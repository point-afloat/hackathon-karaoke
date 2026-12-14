// The tombola panel: state from the server and the view model. The page builds the DOM
// from it with textContent only.
export type Prize = { tier: string; login: string; seq: number };
export type MyPrize = { tier: string; seq: number; amendment?: string };

export type TombolaState =
  | { kind: "off" } // the server does not offer the tombola
  | {
      kind: "ready";
      draws: number[];
      prizes: Prize[];
      mine?: { card: number[][]; prizes: MyPrize[]; organizer: boolean }; // only for a signed-in player
    };

type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, "status" | "ok" | "json">>;

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function parsePublic(body: unknown): { draws: number[]; prizes: Prize[] } | undefined {
  const b = body as { draws?: unknown; prizes?: unknown } | undefined;
  if (!Array.isArray(b?.draws) || !b.draws.every(isNumber) || !Array.isArray(b.prizes)) return undefined;
  const prizes = b.prizes.flatMap((p) => {
    const r = p as Record<string, unknown> | null;
    return typeof r?.["tier"] === "string" && typeof r["login"] === "string" && isNumber(r["seq"]) ? [{ tier: r["tier"], login: r["login"], seq: r["seq"] }] : [];
  });
  return { draws: b.draws, prizes };
}

export function parseMine(body: unknown): { card: number[][]; prizes: MyPrize[]; organizer: boolean } | undefined {
  const b = body as { card?: unknown; prizes?: unknown; organizer?: unknown } | undefined;
  if (!Array.isArray(b?.card) || !b.card.every((row) => Array.isArray(row) && row.every(isNumber))) return undefined;
  if (!Array.isArray(b.prizes)) return undefined;
  const prizes = b.prizes.flatMap((p) => {
    const r = p as Record<string, unknown> | null;
    if (typeof r?.["tier"] !== "string" || !isNumber(r["seq"])) return [];
    return [{ tier: r["tier"], seq: r["seq"], ...(typeof r["amendment"] === "string" ? { amendment: r["amendment"] } : {}) }];
  });
  return { card: b.card as number[][], prizes, organizer: b.organizer === true };
}

export async function loadTombolaState(fetchFn: FetchLike, signedIn: boolean): Promise<TombolaState> {
  let response;
  try {
    response = await fetchFn("/api/tombola/public");
  } catch {
    return { kind: "off" };
  }
  if (!response.ok) return { kind: "off" };
  const pub = parsePublic(await response.json().catch(() => undefined));
  if (!pub) return { kind: "off" };
  if (!signedIn) return { kind: "ready", ...pub };
  try {
    const mineResponse = await fetchFn("/api/tombola");
    if (mineResponse.ok) {
      const mine = parseMine(await mineResponse.json().catch(() => undefined));
      if (mine) return { kind: "ready", ...pub, mine };
    }
  } catch {
    /* the public part still shows */
  }
  return { kind: "ready", ...pub };
}

// What the organizer's button said happened.
export async function drawNext(fetchFn: FetchLike): Promise<string> {
  try {
    const response = await fetchFn("/api/tombola/draw", { method: "POST" });
    const body = (await response.json().catch(() => undefined)) as { number?: unknown; error?: unknown } | undefined;
    if (response.ok && isNumber(body?.number)) return `Drew ${body.number}.`;
    return typeof body?.error === "string" ? `Not drawn: ${body.error}` : `Not drawn (${response.status}).`;
  } catch {
    return "Could not reach the server.";
  }
}

export type CardCell = { number: number; marked: boolean };

// The card with drawn numbers marked.
export function cardCells(card: number[][], draws: readonly number[]): CardCell[][] {
  const drawn = new Set(draws);
  return card.map((row) => row.map((number) => ({ number, marked: drawn.has(number) })));
}

export const prizeLine = (prize: Prize): string => `${prize.tier[0]!.toUpperCase()}${prize.tier.slice(1)}: a sealed envelope flew to the stall of ${prize.login} (draw ${prize.seq})`;
