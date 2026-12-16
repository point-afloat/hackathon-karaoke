import { describe, expect, it } from "vitest";
import type { FetchLike } from "../auth/github";
import { askModel } from "./mistral";
import { loadMistralConfig } from "./mistralConfig";

const TOKEN = "mistral-api-key-LEAKCHECK-123";
const config = { token: TOKEN, model: "mistral-small-latest" };
const converse = (text: string) => new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: text } }] }));

function fake(answer: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn: FetchLike = async (url, init = {}) => {
    calls.push({ url, init });
    return answer();
  };
  return { fetchFn, calls };
}

describe("loadMistralConfig", () => {
  it("is enabled with a key, and the model has a default", () => {
    expect(loadMistralConfig({ MISTRAL_API_KEY: TOKEN })).toEqual({ enabled: true, config: { token: TOKEN, model: "mistral-small-latest" } });
    expect(loadMistralConfig({ MISTRAL_API_KEY: ` ${TOKEN} `, MISTRAL_MODEL: "mistral-large-latest" })).toEqual({ enabled: true, config: { token: TOKEN, model: "mistral-large-latest" } });
  });

  it("names what is missing or wrong, never a value", () => {
    expect(loadMistralConfig({})).toEqual({ enabled: false, missing: ["MISTRAL_API_KEY"] });
    expect(loadMistralConfig({ MISTRAL_API_KEY: " " })).toEqual({ enabled: false, missing: ["MISTRAL_API_KEY"] });
    const bad = loadMistralConfig({ MISTRAL_API_KEY: TOKEN, MISTRAL_MODEL: "a b" });
    expect(bad.enabled).toBe(false);
    expect(JSON.stringify(bad)).not.toContain(TOKEN);
  });
});

describe("the Mistral call", () => {
  it("posts to the chat completions API with the model and the bearer key", async () => {
    const { fetchFn, calls } = fake(() => converse("hello"));
    expect(await askModel(config, fetchFn, { system: "s", user: "u" })).toBe("hello");
    const [call] = calls;
    expect(call!.url).toBe("https://api.mistral.ai/v1/chat/completions");
    expect(JSON.parse(String(call!.init.body)).model).toBe("mistral-small-latest");
    expect(call!.init.method).toBe("POST");
    expect((call!.init.headers as Record<string, string>)["authorization"]).toBe(`Bearer ${TOKEN}`);
  });

  it("throws a fixed message for a bad status, a bad shape, unreadable text and a network error", async () => {
    const cases: [() => Response | Promise<Response>, string][] = [
      [() => new Response(`echo ${TOKEN}`, { status: 503 }), "mistral: status 503"],
      [() => new Response("not json"), "mistral: unreadable answer"],
      [() => new Response(JSON.stringify({ choices: [] })), "mistral: bad answer"],
      [() => { throw new Error(`connect ${TOKEN}`); }, "mistral: no answer"],
    ];
    for (const [answer, message] of cases) {
      await expect(askModel(config, fake(answer).fetchFn, { system: "s", user: "u" })).rejects.toThrow(new RegExp(`^${message}$`));
    }
  });

});
