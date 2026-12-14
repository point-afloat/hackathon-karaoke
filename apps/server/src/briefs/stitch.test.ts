import { describe, expect, it } from "vitest";
import { loadGenerator } from "./generator";
import type { Ingredients } from "./draw";
import { checkStitched, mentions, parseStitched, stitchRequest, templateBrief } from "./stitch";

const data = loadGenerator();
const ing: Ingredients = { service: "Uber", item: "gingerbread hearts", verb: "rate", tech: "must keep its data across restarts", absurd: ["must have a panic button", "must apologize before every action"] };
const good = {
  title: "Hearts nobody can rank",
  problem: "People cannot compare their gingerbread hearts. Every ranking ends in an argument.",
  question: "How might we help people compare treats fairly?",
  constraints: ["Data must survive restarts", "A panic button is needed", "It must apologize before each action"],
  riddle: "Sweet things queue up, and nobody knows who wins the crown.",
};
const bad = (patch: Record<string, unknown>) => checkStitched({ ...good, ...patch }, ing);

describe("checkStitched", () => {
  it("accepts a good answer", () => expect(bad({})).toEqual(good));
  it("title: six words pass, seven fail", () => {
    expect(bad({ title: "one two three four five six" })).toBeDefined();
    expect(bad({ title: "one two three four five six seven" })).toBeUndefined();
  });
  it("problem: one and four sentences fail", () => {
    expect(bad({ problem: "Only one sentence here." })).toBeUndefined();
    expect(bad({ problem: "One. Two. Three. Four." })).toBeUndefined();
    expect(bad({ problem: "One. Two. Three." })).toBeDefined();
  });
  it("question must start with How might we and end with ?", () => {
    expect(bad({ question: "Can we rank hearts?" })).toBeUndefined();
    expect(bad({ question: "How might we rank hearts" })).toBeUndefined();
  });
  it("constraints: exactly three", () => {
    expect(bad({ constraints: ["a", "b"] })).toBeUndefined();
    expect(bad({ constraints: ["a", "b", "c", "d"] })).toBeUndefined();
    expect(bad({ constraints: ["a", "", "c"] })).toBeUndefined();
  });
  it("riddle: 21 words fail, 20 pass", () => {
    expect(bad({ riddle: Array(21).fill("word").join(" ") })).toBeUndefined();
    expect(bad({ riddle: Array(20).fill("word").join(" ") })).toBeDefined();
  });
  it("riddle must not name the service, item or verb as a whole word, but may hold them inside other words", () => {
    expect(bad({ riddle: "Taking an Uber home is not it at all." })).toBeUndefined();
    expect(bad({ riddle: "Fresh gingerbread hearts are not the point." })).toBeUndefined();
    expect(bad({ riddle: "Please RATE the thing, said nobody ever." })).toBeUndefined();
    expect(bad({ riddle: "Let us celebrate the quiet winners today." })).toBeDefined();
  });
  it("rejects non-objects and missing or wrong typed fields", () => {
    for (const v of [undefined, null, "x", 3, [], { ...good, title: 4 }, { ...good, riddle: undefined }]) expect(checkStitched(v, ing)).toBeUndefined();
  });
  it("removes control characters", () => expect(bad({ title: "Hearts\u0007 ranked" })?.title).toBe("Hearts ranked"));
});

describe("parseStitched", () => {
  it("takes the JSON from inside a sentence and refuses junk", () => {
    expect(parseStitched('Here: {"a":1} done')).toEqual({ a: 1 });
    expect(parseStitched("no json")).toBeUndefined();
    expect(parseStitched("{broken}")).toBeUndefined();
  });
});

describe("mentions", () => {
  it("whole words, any case, special characters safe", () => {
    expect(mentions("A RATE rise", "rate")).toBe(true);
    expect(mentions("celebrate", "rate")).toBe(false);
    expect(mentions("Glühwein time", "Glühwein")).toBe(true);
    expect(mentions("x", "a+(")).toBe(false);
  });
});

describe("templateBrief", () => {
  it("passes its own checks for every item and verb of the file", () => {
    for (const item of data.items)
      for (const verb of data.verbs.slice(0, 8)) {
        const i: Ingredients = { ...ing, item, verb };
        expect(checkStitched(templateBrief(i, data), i), `${verb} ${item}`).toBeDefined();
      }
    for (const verb of data.verbs) {
      const i: Ingredients = { ...ing, verb };
      expect(checkStitched(templateBrief(i, data), i), verb).toBeDefined();
    }
  });
  it("holds the template sentence and the drawn constraints as they are", () => {
    const b = templateBrief(ing, data);
    expect(b.problem).toContain("people need to rate gingerbread hearts, and nobody has done for this what Uber did for its world.");
    expect(b.constraints).toEqual([ing.tech, ...ing.absurd]);
    expect(b.question).toBe("How might we rate gingerbread hearts better?");
  });
  it("is stable: the same ingredients give the same brief", () => expect(templateBrief(ing, data)).toEqual(templateBrief({ ...ing }, data)));
});

describe("stitchRequest", () => {
  it("sends the prompt of the file and the ingredients and nothing else", () => {
    const r = stitchRequest(ing, data);
    expect(r.system).toBe(data.stitchPrompt);
    expect(r.user).toContain("Uber");
    expect(r.user).toContain("gingerbread hearts");
    expect(r.user).toContain("must have a panic button");
    expect(Object.keys(r).sort()).toEqual(["maxTokens", "system", "user"]);
    expect(r.user.split("\n").map((l) => l.split(":")[0])).toEqual(["service", "item", "verb", "constraint 1", "constraint 2", "constraint 3"]);
  });
});
