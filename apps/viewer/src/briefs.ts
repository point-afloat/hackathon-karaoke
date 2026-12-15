// The secret brief panel and the list of riddles. Pure state and view models; the page
// builds the DOM from them with textContent only.
// The player's own brief, of any of three shapes: one of the pool (the current one), a problem of the earlier generator, or an older brief of parts.
export type MyBrief =
  | { kind: "pool"; title: string; tagline: string; constraint: string; hostingRules: string[]; rerollsLeft: number; hints: string[]; riddle: string }
  | { kind: "problem"; title: string; problem: string; question: string; constraints: string[]; hostingRules: string[]; riddle: string }
  | { kind: "parts"; product: string; audience: string; twist: string; articles: string[]; riddle: string };
export type Riddle = { login: string; riddle: string };

export type BriefState =
  | { kind: "off" } // the server does not offer briefs
  | { kind: "ready"; riddles: Riddle[]; mine: "signed-out" | "can-draw" | MyBrief };

type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, "status" | "ok" | "json">>;

const text = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

export function parseRiddles(body: unknown): Riddle[] {
  const list = (body as { riddles?: unknown } | undefined)?.riddles;
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry) => {
    const login = text((entry as Record<string, unknown>)?.["login"]);
    const riddle = text((entry as Record<string, unknown>)?.["riddle"]);
    return login !== undefined && riddle !== undefined ? [{ login, riddle }] : [];
  });
}

const textList = (value: unknown): string[] | undefined => (Array.isArray(value) && value.every((v) => typeof v === "string") ? (value as string[]) : undefined);

export function parseMyBrief(body: unknown): MyBrief | undefined {
  const outer = body as Record<string, unknown> | undefined;
  const brief = outer?.["brief"] as Record<string, unknown> | undefined;
  const riddle = text(outer?.["riddle"]);
  if (riddle === undefined || typeof brief !== "object" || brief === null) return undefined;
  if (brief["kind"] === "pool") {
    const title = text(brief["title"]);
    const tagline = text(brief["tagline"]);
    const constraint = text(brief["constraint"]);
    const hostingRules = outer?.["hostingRules"] === undefined ? [] : textList(outer["hostingRules"]);
    const left = outer?.["rerollsLeft"];
    const rerollsLeft = left === undefined ? 0 : typeof left === "number" && Number.isInteger(left) && left >= 0 ? left : undefined;
    if (title === undefined || tagline === undefined || constraint === undefined || !hostingRules || rerollsLeft === undefined) return undefined;
    const hints = Array.isArray(outer?.["hints"]) ? (outer["hints"] as unknown[]).flatMap((h) => (typeof h === "string" && h.trim() !== "" ? h : [])) : []; // older servers have none
    return { kind: "pool", title, tagline, constraint, hostingRules, rerollsLeft, hints, riddle };
  }
  if (brief["kind"] === "problem") {
    const title = text(brief["title"]);
    const problem = text(brief["problem"]);
    const question = text(brief["question"]);
    const constraints = textList(brief["constraints"]);
    const hostingRules = outer?.["hostingRules"] === undefined ? [] : textList(outer["hostingRules"]);
    if (title === undefined || problem === undefined || question === undefined || !constraints || !hostingRules) return undefined;
    return { kind: "problem", title, problem, question, constraints, hostingRules, riddle };
  }
  const product = text(brief["product"]);
  const audience = text(brief["audience"]);
  const twist = text(brief["twist"]);
  const articles = textList(brief["articles"]);
  if (product === undefined || audience === undefined || twist === undefined || !articles) return undefined;
  return { kind: "parts", product, audience, twist, articles, riddle };
}

export async function loadBriefState(fetchFn: FetchLike, signedIn: boolean): Promise<BriefState> {
  let riddlesResponse;
  try {
    riddlesResponse = await fetchFn("/api/riddles");
  } catch {
    return { kind: "off" };
  }
  if (!riddlesResponse.ok) return { kind: "off" };
  const riddles = parseRiddles(await riddlesResponse.json().catch(() => undefined));
  if (!signedIn) return { kind: "ready", riddles, mine: "signed-out" };

  try {
    const response = await fetchFn("/api/brief");
    if (response.ok) {
      const mine = parseMyBrief(await response.json().catch(() => undefined));
      if (mine) return { kind: "ready", riddles, mine };
    }
  } catch {
    /* treated like "not drawn": the button shows and the server decides */
  }
  return { kind: "ready", riddles, mine: "can-draw" };
}

// Asks the server to draw. Gives the brief, or nothing when it did not work.
export async function drawMyBrief(fetchFn: FetchLike): Promise<MyBrief | undefined> {
  try {
    const response = await fetchFn("/api/brief", { method: "POST" });
    return response.ok ? parseMyBrief(await response.json().catch(() => undefined)) : undefined;
  } catch {
    return undefined;
  }
}

// Asks the server for another brief and constraint. Gives the new brief, or nothing when it did not work (no re-rolls left, no session).
export async function rerollMyBrief(fetchFn: FetchLike): Promise<MyBrief | undefined> {
  try {
    const response = await fetchFn("/api/brief/reroll", { method: "POST" });
    return response.ok ? parseMyBrief(await response.json().catch(() => undefined)) : undefined;
  } catch {
    return undefined;
  }
}

// The lines the panel shows for the player's own brief.
export function briefLines(brief: MyBrief): { label: string; value: string }[] {
  if (brief.kind === "pool") {
    return [
      { label: "Your brief", value: brief.title },
      { label: "In short", value: brief.tagline },
      { label: "Constraint", value: brief.constraint },
      ...brief.hostingRules.map((rule, i) => ({ label: `Hosting rule ${i + 1}`, value: rule })),
    ];
  }
  if (brief.kind === "problem") {
    return [
      { label: "Title", value: brief.title },
      { label: "Problem", value: brief.problem },
      { label: "Question", value: brief.question },
      ...brief.constraints.map((c, i) => ({ label: `Constraint ${i + 1}`, value: c })),
      ...brief.hostingRules.map((rule, i) => ({ label: `Hosting rule ${i + 1}`, value: rule })),
    ];
  }
  return [
    { label: "Product", value: brief.product },
    { label: "Audience", value: brief.audience },
    { label: "Twist", value: brief.twist },
    ...brief.articles.map((article, i) => ({ label: `Article ${i + 1}`, value: article })),
  ];
}

// The hints the fortune teller gave for the brief the player holds, shown in their own section of the bag (none for a brief with no hints).
export const briefHints = (brief: MyBrief): string[] => (brief.kind === "pool" ? brief.hints : []);
