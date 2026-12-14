import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The data of the brief generator (generator.json): what is drawn from, the rules every app must follow, and the texts the
// brief is written from. Loaded and checked once at start; a broken file stops the server, named by field.
export type GeneratorData = {
  version: number;
  drawRule: string;
  hostingRules: string[];
  template: string;
  stitchPrompt: string;
  services: string[];
  items: string[];
  verbs: string[];
  constraints: { tech: string[]; absurd: string[] };
};

export const GENERATOR_FILE = resolve(dirname(fileURLToPath(import.meta.url)), "generator.json");
export const TEMPLATE_PLACEHOLDERS = ["{verb}", "{item}", "{service}", "{tech}", "{absurd1}", "{absurd2}"] as const;

const fail = (field: string, why: string): never => {
  throw new Error(`generator.json: ${field} ${why}`);
};

const text = (value: unknown, field: string): string => {
  if (typeof value !== "string" || value.trim() === "") fail(field, "must be a text that is not blank");
  return value as string;
};

function texts(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.length === 0) fail(field, "must be a list with at least one entry");
  return (value as unknown[]).map((entry, i) => text(entry, `${field}[${i}]`));
}

export function validateGenerator(raw: unknown): GeneratorData {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return fail("the file", "must be a JSON object");
  const o = raw as Record<string, unknown>;
  if (typeof o["version"] !== "number" || !Number.isInteger(o["version"])) fail("version", "must be a whole number");
  const template = text(o["template"], "template");
  for (const placeholder of TEMPLATE_PLACEHOLDERS) if (!template.includes(placeholder)) fail("template", `must contain ${placeholder}`);
  const c = o["constraints"];
  if (typeof c !== "object" || c === null || Array.isArray(c)) return fail("constraints", "must be an object with the lists tech and absurd");
  const absurd = texts((c as Record<string, unknown>)["absurd"], "constraints.absurd");
  if (new Set(absurd.map((a) => a.toLowerCase())).size < 2) fail("constraints.absurd", "needs at least two different entries");
  return {
    version: o["version"] as number,
    drawRule: text(o["drawRule"], "drawRule"),
    hostingRules: texts(o["hostingRules"], "hostingRules"),
    template,
    stitchPrompt: text(o["stitchPrompt"], "stitchPrompt"),
    services: texts(o["services"], "services"),
    items: texts(o["items"], "items"),
    verbs: texts(o["verbs"], "verbs"),
    constraints: { tech: texts((c as Record<string, unknown>)["tech"], "constraints.tech"), absurd },
  };
}

export function loadGenerator(path: string = GENERATOR_FILE): GeneratorData {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fail("the file", `could not be read as JSON (${path})`);
  }
  return validateGenerator(raw);
}
