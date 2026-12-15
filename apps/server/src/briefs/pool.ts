import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The content of the briefs (brief-pools.json): the pool of briefs, the constraints, the hosting rules, the two prompts and the
// twists of the tombola. Loaded and checked once at start; a broken file stops the server, named by field.
export type PoolBrief = { id: string; title: string; tagline: string };
export type Pool = {
  version: number;
  hostingRules: string[];
  riddlePrompt: string;
  freshPrompt: string;
  hintPrompt: string;
  hintFallbacks: string[];
  briefs: PoolBrief[];
  constraints: string[];
  tombolaTwists: string[];
};

export const POOL_FILE = resolve(dirname(fileURLToPath(import.meta.url)), "brief-pools.json");

const fail = (field: string, why: string): never => {
  throw new Error(`brief-pools.json: ${field} ${why}`);
};

const text = (value: unknown, field: string): string => {
  if (typeof value !== "string" || value.trim() === "") fail(field, "must be a text that is not blank");
  return value as string;
};

function texts(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.length === 0) fail(field, "must be a list with at least one entry");
  return (value as unknown[]).map((entry, i) => text(entry, `${field}[${i}]`));
}

const withPlaceholders = (value: unknown, field: string, placeholders: string[]): string => {
  const t = text(value, field);
  for (const p of placeholders) if (!t.includes(p)) fail(field, `must contain ${p}`);
  return t;
};

// Hints a player can buy from the fortune teller: the prompt for Mistral and the generic nudges used when it fails.
export const HINT_FALLBACK_MIN = 5;
export const HINT_MAX_WORDS = 40;
export const HINT_MIN_WORDS = 3;
const wordCount = (value: string): number => value.trim().split(/\s+/).length;

function hintFallbacks(value: unknown): string[] {
  const list = texts(value, "hintFallbacks");
  if (list.length < HINT_FALLBACK_MIN) fail("hintFallbacks", `must have at least ${HINT_FALLBACK_MIN} entries`);
  list.forEach((entry, i) => {
    const n = wordCount(entry);
    if (n < HINT_MIN_WORDS || n > HINT_MAX_WORDS) fail(`hintFallbacks[${i}]`, `must be ${HINT_MIN_WORDS} to ${HINT_MAX_WORDS} words`);
  });
  return list;
}

export function validatePool(raw: unknown): Pool {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return fail("the file", "must be a JSON object");
  const o = raw as Record<string, unknown>;
  if (typeof o["version"] !== "number" || !Number.isInteger(o["version"])) fail("version", "must be a whole number");
  const list = o["briefs"];
  if (!Array.isArray(list) || list.length === 0) fail("briefs", "must be a list with at least one entry");
  const seen = new Set<string>();
  const briefs = (list as unknown[]).map((entry, i): PoolBrief => {
    if (typeof entry !== "object" || entry === null) return fail(`briefs[${i}]`, "must be an object");
    const e = entry as Record<string, unknown>;
    const id = text(e["id"], `briefs[${i}].id`);
    if (seen.has(id)) fail(`briefs[${i}].id`, `"${id}" is used twice`);
    seen.add(id);
    return { id, title: text(e["title"], `briefs[${i}].title`), tagline: text(e["tagline"], `briefs[${i}].tagline`) };
  });
  return {
    version: o["version"] as number,
    hostingRules: texts(o["hostingRules"], "hostingRules"),
    riddlePrompt: withPlaceholders(o["riddlePrompt"], "riddlePrompt", ["{title}", "{tagline}"]),
    freshPrompt: withPlaceholders(o["freshPrompt"], "freshPrompt", ["{n}", "{examples}"]),
    hintPrompt: withPlaceholders(o["hintPrompt"], "hintPrompt", ["{title}", "{tagline}"]),
    hintFallbacks: hintFallbacks(o["hintFallbacks"]),
    briefs,
    constraints: texts(o["constraints"], "constraints"),
    tombolaTwists: texts(o["tombolaTwists"], "tombolaTwists"),
  };
}

export function loadPool(path: string = POOL_FILE): Pool {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fail("the file", `could not be read as JSON (${path})`);
  }
  return validatePool(raw);
}
