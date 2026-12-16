import type { FetchLike } from "../auth/github";
import type { MistralConfig } from "./mistralConfig";

const TIMEOUT_MS = 8_000;
const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions";

// One call to Mistral (chat completions, an API key): the text of the answer. Throws on any
// problem, with a fixed message that never holds the key or a body.
export async function askModel(
  config: MistralConfig,
  fetchFn: FetchLike,
  request: { system: string; user: string; maxTokens?: number; temperature?: number },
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
        temperature: request.temperature ?? 1,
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
