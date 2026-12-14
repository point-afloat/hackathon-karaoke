import type { FetchLike } from "../auth/github";
import type { MistralConfig } from "./mistralConfig";
import { isProblemBrief, type Brief } from "./store";
import type { GeneratorData } from "./generator";
import { checkStitched, parseStitched, stitchRequest, type Stitcher } from "./stitch";

const TIMEOUT_MS = 8_000;
const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions";

// The request text of the amendment: the brief of the player, with no name, login or id.
export function promptFor(brief: Brief): string {
  if (isProblemBrief(brief)) {
    return [
      `Service: ${brief.service}`,
      `Item: ${brief.item}`,
      `Verb: ${brief.verb}`,
      `Title: ${brief.title}`,
      `Problem: ${brief.problem}`,
      ...brief.constraints.map((c, i) => `Constraint ${i + 1}: ${c}`),
    ].join("\n");
  }
  return [
    `Product: ${brief.product}`,
    `Audience: ${brief.audience}`,
    `Twist: ${brief.twist}`,
    ...brief.articles.map((article, i) => `Article ${i + 1}: ${article}`),
  ].join("\n");
}

// Models sometimes put a sentence around the JSON: take from the first { to the last }.
export function extractField(text: string, field: string): string | undefined {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    const value = (JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>)[field];
    return typeof value === "string" ? value : undefined;
  } catch {
    return undefined;
  }
}

// One call to Mistral (chat completions, an API key): the text of the answer. Throws on any
// problem, with a fixed message that never holds the key or a body.
export async function askModel(
  config: MistralConfig,
  fetchFn: FetchLike,
  request: { system: string; user: string; maxTokens?: number },
): Promise<string> {
  let response: Response;
  try {
    response = await fetchFn(MISTRAL_URL, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", authorization: `Bearer ${config.token}` },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.user },
        ],
        max_tokens: request.maxTokens ?? 300,
        temperature: 1,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error("mistral: no answer");
  }
  if (!response.ok) throw new Error(`mistral: status ${response.status}`);
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error("mistral: unreadable answer");
  }
  const text = (body as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content;
  if (typeof text !== "string") throw new Error("mistral: bad answer");
  return text;
}

// A stitcher that asks Mistral for the whole brief text (one call, the prompt of generator.json). It throws on any
// problem, an answer that fails a check included; wrap it in withTemplateFallback.
export function createStitcher(config: MistralConfig, data: GeneratorData, fetchFn: FetchLike = (url, init) => fetch(url, init)): Stitcher {
  return async (ingredients) => {
    const answer = await askModel(config, fetchFn, stitchRequest(ingredients, data));
    const stitched = checkStitched(parseStitched(answer), ingredients);
    if (stitched === undefined) throw new Error("mistral: bad answer");
    return stitched;
  };
}
