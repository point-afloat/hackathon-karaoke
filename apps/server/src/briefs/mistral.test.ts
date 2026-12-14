import { describe, expect, it } from "vitest";
import type { FetchLike } from "../auth/github";
import { askModel, createStitcher, extractField, promptFor } from "./mistral";
import { loadMistralConfig } from "./mistralConfig";
import { withTemplateFallback } from "./riddleMaker";
import { loadGenerator } from "./generator";
import { templateBrief } from "./stitch";
import type { Ingredients } from "./draw";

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

  it("takes a field from an answer with text around the JSON", () => {
    expect(extractField('Here: {"amendment": "A moon in mittens"} Enjoy!', "amendment")).toBe("A moon in mittens");
    for (const bad of ["no json", "{broken", '{"amendment": 5}', "} {", '{"other": "x"}']) expect(extractField(bad, "amendment")).toBeUndefined();
  });

  it("the amendment prompt holds the brief of either shape and nothing about the player", () => {
    expect(promptFor({ product: "a thing", audience: "ghosts", twist: "bows", articles: ["a", "b"] })).toBe("Product: a thing\nAudience: ghosts\nTwist: bows\nArticle 1: a\nArticle 2: b");
    const text = promptFor({ kind: "problem", service: "Uber", item: "mugs", verb: "rate", tech: "t", absurd: ["a", "b"], title: "Mugs", problem: "P one. P two.", question: "How might we x?", constraints: ["c1", "c2", "c3"] });
    expect(text).toContain("Service: Uber");
    expect(text).toContain("Problem: P one. P two.");
    expect(text).not.toMatch(/login|alice|github/i);
  });
});

describe("the stitch call", () => {
  const data = loadGenerator();
  const ing: Ingredients = { service: "Uber", item: "gingerbread hearts", verb: "rate", tech: "must keep its data across restarts", absurd: ["must have a panic button", "must apologize before every action"] };
  const answer = {
    title: "Hearts nobody can rank",
    problem: "People cannot compare their gingerbread hearts. Every ranking ends in an argument.",
    question: "How might we help people compare treats fairly?",
    constraints: ["Data must survive restarts", "A panic button is needed", "It must apologize before each action"],
    riddle: "Sweet things queue up, and nobody knows who wins the crown.",
  };
  const quiet = { log: () => {} };

  it("sends the prompt of the file and the ingredients, and returns the checked brief", async () => {
    const { fetchFn, calls } = fake(() => converse(JSON.stringify(answer)));
    expect(await createStitcher(config, data, fetchFn)(ing)).toEqual(answer);
    const body = JSON.parse(String(calls[0]!.init.body));
    expect(body.messages[0]).toEqual({ role: "system", content: data.stitchPrompt });
    expect(body.messages[1].content).toContain("gingerbread hearts");
    expect(String(calls[0]!.init.body)).not.toContain(TOKEN);
  });

  it("gives the template brief for an outage, junk, a network error, a failed check and a leaking riddle", async () => {
    const cases: (() => Response | Promise<Response>)[] = [
      () => new Response(`echo ${TOKEN}`, { status: 503 }),
      () => converse("no json"),
      () => { throw new Error(`connect ${TOKEN}`); },
      () => converse(JSON.stringify({ ...answer, constraints: ["only one"] })),
      () => converse(JSON.stringify({ ...answer, riddle: "A famous Uber ride, rated by all." })),
    ];
    const logged: string[] = [];
    for (const c of cases) {
      const maker = withTemplateFallback(createStitcher(config, data, fake(c).fetchFn), data, { log: (l) => logged.push(l) });
      expect(await maker(ing)).toEqual(templateBrief(ing, data));
    }
    expect(logged).toHaveLength(5);
    expect(logged.join("\n")).not.toContain(TOKEN);
  });

  it("gives the template brief without a stitcher and when the model is too slow", async () => {
    expect(await withTemplateFallback(undefined, data, quiet)(ing)).toEqual(templateBrief(ing, data));
    const slow = withTemplateFallback(() => new Promise(() => {}), data, { ...quiet, timeoutMs: 20 });
    expect(await slow(ing)).toEqual(templateBrief(ing, data));
  });

  it("keeps the model's brief when it works", async () => {
    expect(await withTemplateFallback(createStitcher(config, data, fake(() => converse(JSON.stringify(answer))).fetchFn), data, quiet)(ing)).toEqual(answer);
  });
});
