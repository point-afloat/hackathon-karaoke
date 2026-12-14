import { describe, expect, it } from "vitest";
import type { FetchLike } from "../auth/github";
import { AMENDMENTS, MAX_AMENDMENT, checkAmendment, makeAmendmentMaker } from "./amendments";

const TOKEN = "amend-LEAKCHECK-token-445566";
const mistral = { token: TOKEN, model: "m" };
const brief = { product: "a lantern shop", audience: "night owls", twist: "everything whispers", articles: ["a mug", "a map"] };
const converse = (text: string) => new Response(JSON.stringify({ choices: [{ message: { content: text } }] }));
const maker = (answer: () => Response | Promise<Response>, logs: string[] = []) =>
  makeAmendmentMaker({ mistral, fetch: (async () => answer()) as FetchLike, random: () => 0, log: (l) => logs.push(l) });

describe("the amendment list", () => {
  it("has at least 10 usable entries without duplicates", () => {
    expect(AMENDMENTS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(AMENDMENTS).size).toBe(AMENDMENTS.length);
    for (const a of AMENDMENTS) expect(checkAmendment(a)).toBe(a);
  });
});

describe("checkAmendment", () => {
  it("cleans and bounds the text", () => {
    expect(checkAmendment("Add a hat\nto the logo")).toBe("Add a hat to the logo");
    for (const bad of [undefined, 3, "short", "x".repeat(MAX_AMENDMENT + 1)]) expect(checkAmendment(bad)).toBeUndefined();
  });
});

describe("makeAmendmentMaker", () => {
  it("uses the amendment Mistral wrote, which may use the words of the brief", async () => {
    const text = `Let the ${brief.product} hum a carol on every click.`;
    expect(await maker(() => converse(JSON.stringify({ amendment: text })))(brief)).toBe(text);
  });

  it("takes a list entry when Mistral fails, answers nonsense, or is too short", async () => {
    const expected = AMENDMENTS[0];
    const logs: string[] = [];
    for (const answer of [() => new Response("", { status: 503 }), () => converse("no json"), () => converse('{"amendment": "tiny"}'), () => { throw new Error(TOKEN); }]) {
      expect(await maker(answer, logs)(brief)).toBe(expected);
    }
    expect(logs.join("\n")).not.toContain(TOKEN);
  });

  it("takes a list entry when Mistral is off or the player has no brief", async () => {
    expect(await makeAmendmentMaker({ random: () => 0 })(brief)).toBe(AMENDMENTS[0]);
    expect(await maker(() => converse('{"amendment": "Never used because no brief exists"}'))(undefined)).toBe(AMENDMENTS[0]);
  });

  it("varies the list entry with the random source", async () => {
    const last = await makeAmendmentMaker({ random: () => 0.9999 })(undefined);
    expect(last).toBe(AMENDMENTS[AMENDMENTS.length - 1]);
  });

  it("sends the ingredients, title and problem of a new brief and nothing about the player", async () => {
    const problem = { kind: "problem" as const, service: "Uber", item: "mugs of Glühwein", verb: "rate", tech: "must keep its data across restarts", absurd: ["must have a panic button", "must sigh audibly when nobody is watching"] as [string, string], title: "Mugs without a verdict", problem: "Nobody can compare mugs. Every ranking ends in a quarrel.", question: "How might we x?", constraints: ["c1", "c2", "c3"] };
    const bodies: string[] = [];
    const ask = makeAmendmentMaker({ mistral, random: () => 0, log: () => {}, fetch: (async (_url: string, init?: RequestInit) => { bodies.push(String(init?.body)); return converse('{"amendment": "Let every mug sigh before it is rated."}'); }) as FetchLike });
    expect(await ask(problem)).toBe("Let every mug sigh before it is rated.");
    const body = JSON.parse(bodies[0]!);
    const user = body.messages[1].content as string;
    for (const part of ["Uber", "mugs of Glühwein", "rate", "Mugs without a verdict", "Nobody can compare mugs.", "c1", "c3"]) expect(user).toContain(part);
    expect(bodies[0]).not.toMatch(/login|alice|github/i);
    expect(bodies[0]).not.toContain(TOKEN);
  });

  it("still sends the parts of an old brief", async () => {
    const bodies: string[] = [];
    const ask = makeAmendmentMaker({ mistral, random: () => 0, log: () => {}, fetch: (async (_url: string, init?: RequestInit) => { bodies.push(String(init?.body)); return converse('{"amendment": "Let the lantern hum a carol on every click."}'); }) as FetchLike });
    await ask(brief);
    const user = JSON.parse(bodies[0]!).messages[1].content as string;
    expect(user).toBe("Product: a lantern shop\nAudience: night owls\nTwist: everything whispers\nArticle 1: a mug\nArticle 2: a map");
  });
});
