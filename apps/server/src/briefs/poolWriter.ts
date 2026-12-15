import type { FetchLike } from "../auth/github";
import { askModel } from "./mistral";
import type { MistralConfig } from "./mistralConfig";
import { HINT_MAX_WORDS, type Pool, type PoolBrief } from "./pool";

// What Mistral writes for the pool: the riddle of a brief and, optionally, fresh briefs. Every answer is checked; a failure
// never throws out of the two public functions below and only its kind is logged, never any text.
const clean = (value: string): string => value.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").replace(/\s+/g, " ").trim();
const words = (value: string): number => (value === "" ? 0 : value.split(" ").length);

const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Whether the text holds the word or phrase as a whole word, in any case ("rate" is not in "celebrate").
export function mentions(text: string, phrase: string): boolean {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escape(phrase.trim())}(?![\\p{L}\\p{N}])`, "iu").test(text);
}

const SYSTEM = "You answer only with the JSON object the user asks for, and nothing else.";
const TIMEOUT_MS = 10_000;

// The JSON object of an answer (models sometimes put a sentence around it): from the first { to the last }.
export function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

async function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("timeout")), ms)))]);
  } finally {
    clearTimeout(timer);
  }
}

const kindOf = (error: unknown): string => (error instanceof Error && error.message === "timeout" ? "timeout" : "error");

// ---- the riddle ----

// Riddles of the fallback: they hint at nothing, so they can never give a brief away.
const GENERIC_RIDDLES = [
  "Something small keeps going wrong in a busy world, and someone clever here may set it right.",
  "A little puzzle waits behind this door. Whoever solves it gets a warm cup and a good story.",
  "Behind the curtain a nagging trouble sleeps. Wake it kindly and it may thank you.",
  "Every village has one stubborn problem. This stall keeps ours under a cloth.",
  "A wish nobody has granted yet sits in this stall, waiting for a patient builder.",
];

// The same brief always gets the same generic riddle (FNV-1a of its id).
export function genericRiddle(brief: PoolBrief): string {
  let h = 0x811c9dc5;
  for (const ch of brief.id) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return GENERIC_RIDDLES[h % GENERIC_RIDDLES.length]!;
}

// The words of the title that a riddle must not use: four letters or more.
export const keyWords = (brief: PoolBrief): string[] => clean(brief.title).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4);

// The request: the riddle prompt with the title and the tagline of the brief, nothing about the player or the constraint.
export function riddleRequest(pool: Pool, brief: PoolBrief): { system: string; user: string; maxTokens: number } {
  return { system: SYSTEM, user: pool.riddlePrompt.replaceAll("{title}", brief.title).replaceAll("{tagline}", brief.tagline), maxTokens: 120 };
}

// A riddle from an untrusted answer, cleaned: or nothing when it is not usable.
export function checkRiddle(value: unknown, brief: PoolBrief): string | undefined {
  const riddle = typeof (value as { riddle?: unknown } | null)?.riddle === "string" ? clean((value as { riddle: string }).riddle) : undefined;
  if (riddle === undefined || riddle.length < 10 || words(riddle) > 20) return undefined;
  if (keyWords(brief).some((w) => mentions(riddle, w))) return undefined;
  return riddle;
}

// Mistral's riddle for the brief, or the generic one when it is off, slow, fails or fails a check. Never throws.
export async function writeRiddle(
  config: MistralConfig | undefined,
  fetchFn: FetchLike,
  pool: Pool,
  brief: PoolBrief,
  log: (line: string) => void = (line) => console.warn(line),
): Promise<string> {
  if (config) {
    try {
      const answer = await within(askModel(config, fetchFn, riddleRequest(pool, brief)), TIMEOUT_MS);
      const riddle = checkRiddle(extractJson(answer), brief);
      if (riddle) return riddle;
      log("Riddle writer gave an unusable riddle: using a generic one.");
    } catch (error) {
      log(`Riddle writer failed (${kindOf(error)}): using a generic riddle.`);
    }
  }
  return genericRiddle(brief);
}

// ---- fresh briefs ----

export const FRESH_COUNT = 15;
export const EXAMPLE_COUNT = 5;

const slug = (title: string): string => title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

// The request: the fresh prompt with the number wanted and example briefs as "title: tagline" lines.
export function freshRequest(pool: Pool, examples: readonly PoolBrief[], n: number = FRESH_COUNT): { system: string; user: string; maxTokens: number } {
  const lines = examples.map((b) => `${b.title}: ${b.tagline}`).join("; ");
  return { system: SYSTEM, user: pool.freshPrompt.replaceAll("{n}", String(n)).replaceAll("{examples}", lines), maxTokens: 1500 };
}

// The fresh briefs of an untrusted answer: every entry on its own (a title of 1 to 10 words, a tagline of 1 to 15 words, a title
// that is not in the pool or already taken), at most `max`. The ones that pass get an id that is not in the pool.
export function checkFresh(value: unknown, existing: readonly PoolBrief[], max: number = FRESH_COUNT): PoolBrief[] {
  const list = (value as { briefs?: unknown } | null)?.briefs;
  if (!Array.isArray(list)) return [];
  const titles = new Set(existing.map((b) => clean(b.title).toLowerCase()));
  const ids = new Set(existing.map((b) => b.id));
  const out: PoolBrief[] = [];
  for (const entry of list) {
    if (out.length >= max) break;
    const e = entry as { title?: unknown; tagline?: unknown } | null;
    if (typeof e?.title !== "string" || typeof e.tagline !== "string") continue;
    const title = clean(e.title);
    const tagline = clean(e.tagline);
    if (words(title) < 1 || words(title) > 10 || words(tagline) < 1 || words(tagline) > 15) continue;
    if (titles.has(title.toLowerCase())) continue;
    const base = `fresh-${slug(title) || "brief"}`;
    let id = base;
    for (let k = 2; ids.has(id); k++) id = `${base}-${k}`;
    titles.add(title.toLowerCase());
    ids.add(id);
    out.push({ id, title, tagline });
  }
  return out;
}

// Fresh briefs from Mistral, given example briefs of the pool picked with `random`; none when it fails. Never throws.
export async function writeFreshBriefs(
  config: MistralConfig,
  fetchFn: FetchLike,
  pool: Pool,
  random: () => number,
  existing: readonly PoolBrief[] = pool.briefs,
  log: (line: string) => void = (line) => console.warn(line),
): Promise<PoolBrief[]> {
  try {
    const pickFrom = [...pool.briefs];
    const examples: PoolBrief[] = [];
    while (examples.length < EXAMPLE_COUNT && pickFrom.length > 0) examples.push(...pickFrom.splice(Math.floor(random() * pickFrom.length), 1));
    const answer = await within(askModel(config, fetchFn, freshRequest(pool, examples)), TIMEOUT_MS);
    const fresh = checkFresh(extractJson(answer), existing);
    if (fresh.length === 0) log("Fresh briefs: none usable, using the curated pool.");
    return fresh;
  } catch (error) {
    log(`Fresh briefs failed (${kindOf(error)}): using the curated pool.`);
    return [];
  }
}

// ---- hints ----

// The request: the hint prompt with the title and the tagline of the brief, nothing about the player or the constraint.
export function hintRequest(pool: Pool, brief: PoolBrief): { system: string; user: string; maxTokens: number; temperature: number } {
  return { system: SYSTEM, user: pool.hintPrompt.replaceAll("{title}", brief.title).replaceAll("{tagline}", brief.tagline), maxTokens: 160, temperature: 0.9 };
}

// A hint from an untrusted answer, cleaned: or nothing when it is not usable (not a text, too short, too long).
export function checkHint(value: unknown): string | undefined {
  const hint = typeof (value as { hint?: unknown } | null)?.hint === "string" ? clean((value as { hint: string }).hint) : undefined;
  if (hint === undefined || hint.length < 10 || words(hint) > HINT_MAX_WORDS) return undefined;
  return hint;
}

// A fallback nudge, picked by the player and the number of the hint, and never one the player already has.
export function fallbackHint(pool: Pool, userId: number, n: number, have: readonly string[] = []): string {
  const list = pool.hintFallbacks;
  const start = (Math.imul(userId, 2654435761) >>> 0) + n;
  for (let i = 0; i < list.length; i++) {
    const hint = list[(start + i) % list.length]!;
    if (!have.includes(hint)) return hint;
  }
  return list[start % list.length]!;
}

// Mistral's hint for the brief, or a fallback when it is off, slow, fails or fails the check. Never throws: a paid hint is always delivered.
// `have` are the hints the player already holds (so a fallback does not repeat). The log says only what kind of hint it was.
export async function writeHint(
  config: MistralConfig | undefined,
  fetchFn: FetchLike,
  pool: Pool,
  brief: PoolBrief,
  userId: number,
  n: number,
  have: readonly string[] = [],
  log: (line: string) => void = (line) => console.warn(line),
): Promise<string> {
  if (config) {
    try {
      const answer = await within(askModel(config, fetchFn, hintRequest(pool, brief)), TIMEOUT_MS);
      const hint = checkHint(extractJson(answer));
      if (hint && !have.includes(hint)) return hint;
      log("Hint writer gave an unusable hint: using a generic one.");
    } catch (error) {
      log(`Hint writer failed (${kindOf(error)}): using a generic hint.`);
    }
  }
  return fallbackHint(pool, userId, n, have);
}
