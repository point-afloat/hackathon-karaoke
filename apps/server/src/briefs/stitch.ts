import type { GeneratorData } from "./generator";
import type { Ingredients } from "./draw";

// The written part of a brief: what the player reads (title, problem, question, three constraints) and the riddle, the
// only text shown in the market.
export type Stitched = { title: string; problem: string; question: string; constraints: string[]; riddle: string };

// Writes the brief text of drawn ingredients. May be slow or fail; see withTemplateFallback in riddleMaker.ts.
export type Stitcher = (ingredients: Ingredients) => Promise<Stitched>;

const clean = (value: string): string => value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
const words = (value: string): number => (value === "" ? 0 : value.split(" ").length);
const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Whole words only: "rate" must not reject "celebrate".
export function mentions(text: string, phrase: string): boolean {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escape(phrase.trim())}(?![\\p{L}\\p{N}])`, "iu").test(text);
}

const sentences = (value: string): number => value.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim() !== "").length;

// The request to the model: the file's prompt and the ingredients. Nothing about the player.
export function stitchRequest(ingredients: Ingredients, data: GeneratorData): { system: string; user: string; maxTokens: number } {
  const { service, item, verb, tech, absurd } = ingredients;
  const user = [
    `service: ${service}`,
    `item: ${item}`,
    `verb: ${verb}`,
    `constraint 1: ${tech}`,
    `constraint 2: ${absurd[0]}`,
    `constraint 3: ${absurd[1]}`,
  ].join("\n");
  return { system: data.stitchPrompt, user, maxTokens: 500 };
}

// The model's text as a value: from the first { to the last } (models sometimes add a sentence around the JSON).
export function parseStitched(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

// Every rule at once; any failure makes the whole answer unusable. Returns the cleaned brief or undefined.
export function checkStitched(value: unknown, ingredients: Ingredients): Stitched | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const o = value as Record<string, unknown>;
  const str = (v: unknown): string | undefined => (typeof v === "string" ? clean(v) : undefined);
  const title = str(o["title"]);
  const problem = str(o["problem"]);
  const question = str(o["question"]);
  const riddle = str(o["riddle"]);
  if (title === undefined || problem === undefined || question === undefined || riddle === undefined) return undefined;
  const list = o["constraints"];
  if (!Array.isArray(list) || list.length !== 3) return undefined;
  const constraints = list.map(str);
  if (constraints.some((c) => c === undefined || c === "")) return undefined;
  if (title === "" || words(title) > 6) return undefined;
  const count = sentences(problem);
  if (count < 2 || count > 3) return undefined;
  if (!/^how might we\b/i.test(question) || !question.endsWith("?")) return undefined;
  if (riddle.length < 10 || words(riddle) > 20) return undefined;
  for (const secret of [ingredients.service, ingredients.item, ingredients.verb]) if (mentions(riddle, secret)) return undefined;
  return { title, problem, question, constraints: constraints as string[], riddle };
}

// Riddles of the fallback: they hint at nothing, so they can never leak.
const GENERIC_RIDDLES = [
  "Something small keeps going wrong in a busy world, and someone clever here may set it right.",
  "A little puzzle waits behind this door. Whoever solves it gets a warm cup and a good story.",
  "Behind the curtain a nagging trouble sleeps. Wake it kindly and it may thank you.",
  "Every village has one stubborn problem. This stall keeps ours under a cloth.",
  "A wish nobody has granted yet sits in this stall, waiting for a patient builder.",
];
const LAST_RESORT = "A puzzle for patient hands waits inside this quiet stall.";

// FNV-1a over the ingredients: the same brief always gets the same riddle.
function stableHash(parts: string[]): number {
  let h = 0x811c9dc5;
  for (const ch of parts.join("|")) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return h;
}

const fill = (template: string, i: Ingredients): string =>
  template
    .replaceAll("{verb}", i.verb)
    .replaceAll("{item}", i.item)
    .replaceAll("{service}", i.service)
    .replaceAll("{tech}", i.tech)
    .replaceAll("{absurd1}", i.absurd[0])
    .replaceAll("{absurd2}", i.absurd[1]);

// The brief without any model: the template sentence, a plain title, the drawn constraints as they are and a generic riddle.
export function templateBrief(ingredients: Ingredients, data: GeneratorData): Stitched {
  const filled = fill(data.template, ingredients);
  const cut = filled.indexOf("Constraints:");
  const head = (cut >= 0 ? filled.slice(0, cut) : filled).replace(/^Problem:\s*/, "").trim();
  const title = `Trouble with ${ingredients.item}`;
  const start = stableHash([ingredients.service, ingredients.item, ingredients.verb, ingredients.tech, ...ingredients.absurd]);
  let riddle = LAST_RESORT;
  for (let k = 0; k < GENERIC_RIDDLES.length; k++) {
    const candidate = GENERIC_RIDDLES[(start + k) % GENERIC_RIDDLES.length]!;
    if (![ingredients.service, ingredients.item, ingredients.verb].some((s) => mentions(candidate, s))) {
      riddle = candidate;
      break;
    }
  }
  return {
    title: words(title) <= 6 ? title : "A small problem to solve",
    problem: `${head} Nobody has solved it well yet.`,
    question: `How might we ${ingredients.verb} ${ingredients.item} better?`,
    constraints: [ingredients.tech, ...ingredients.absurd],
    riddle,
  };
}
