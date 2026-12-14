// The settings of the Mistral riddle maker. On when an API key is set; the model has a default. A bad value is named, never shown.
export type MistralConfig = { token: string; model: string };
export type MistralSettings = { enabled: true; config: MistralConfig } | { enabled: false; missing: string[] };

export const DEFAULT_MISTRAL_MODEL = "mistral-small-latest";

export function loadMistralConfig(env: Record<string, string | undefined>): MistralSettings {
  const token = (env["MISTRAL_API_KEY"] ?? "").trim();
  if (!token) return { enabled: false, missing: ["MISTRAL_API_KEY"] };
  const model = (env["MISTRAL_MODEL"] ?? "").trim() || DEFAULT_MISTRAL_MODEL;
  if (/\s/.test(model)) return { enabled: false, missing: ["MISTRAL_MODEL (must not contain spaces)"] };
  return { enabled: true, config: { token, model } };
}
