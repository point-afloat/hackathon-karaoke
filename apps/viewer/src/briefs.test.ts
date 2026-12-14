import { describe, expect, it } from "vitest";
import { briefLines, drawMyBrief, loadBriefState, parseMyBrief, parseRiddles } from "./briefs";

const reply = (status: number, body?: unknown) => async () => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => {
    if (body === undefined) throw new Error("no body");
    return body;
  },
});
const BRIEF = { brief: { product: "P", audience: "A", twist: "T", articles: ["x", "y"] }, riddle: "R", drawnAt: 1 };
const NEW = {
  brief: { kind: "problem", service: "Uber", item: "mugs", verb: "rate", tech: "t", absurd: ["a", "b"], title: "Mugs without a verdict", problem: "One. Two.", question: "How might we x?", constraints: ["c1", "c2", "c3"] },
  riddle: "R2",
  drawnAt: 2,
  hostingRules: ["Use one Docker container.", "Use one public port."],
};
const ROUTES = (map: Record<string, ReturnType<typeof reply>>) => (url: string, init?: RequestInit) => (map[`${init?.method ?? "GET"} ${url}`] ?? reply(404))();

describe("loadBriefState", () => {
  it("is off when the server offers no briefs (404) or cannot be reached", async () => {
    expect(await loadBriefState(ROUTES({}), true)).toEqual({ kind: "off" });
    expect(await loadBriefState(async () => { throw new Error("offline"); }, true)).toEqual({ kind: "off" });
  });

  it("shows the riddles to someone who is signed out, without asking for a brief", async () => {
    const asked: string[] = [];
    const fetchFn = (url: string) => { asked.push(url); return reply(200, { riddles: [{ login: "alice", riddle: "R" }] })(); };
    expect(await loadBriefState(fetchFn, false)).toEqual({ kind: "ready", riddles: [{ login: "alice", riddle: "R" }], mine: "signed-out" });
    expect(asked).toEqual(["/api/riddles"]);
  });

  it("lets a signed-in player without a brief draw one", async () => {
    const state = await loadBriefState(ROUTES({ "GET /api/riddles": reply(200, { riddles: [] }), "GET /api/brief": reply(404, { error: "x" }) }), true);
    expect(state).toEqual({ kind: "ready", riddles: [], mine: "can-draw" });
  });

  it("shows the own brief when it is drawn", async () => {
    const state = await loadBriefState(ROUTES({ "GET /api/riddles": reply(200, { riddles: [] }), "GET /api/brief": reply(200, BRIEF) }), true);
    expect(state).toEqual({ kind: "ready", riddles: [], mine: { kind: "parts", product: "P", audience: "A", twist: "T", articles: ["x", "y"], riddle: "R" } });
  });
});

describe("parsing", () => {
  it("keeps only well-formed riddles", () => {
    expect(parseRiddles({ riddles: [{ login: "a", riddle: "r" }, { login: 1, riddle: "r" }, null, "x"] })).toEqual([{ login: "a", riddle: "r" }]);
    expect(parseRiddles(undefined)).toEqual([]);
    expect(parseRiddles({ riddles: "no" })).toEqual([]);
  });

  it("rejects a brief of the wrong shape", () => {
    expect(parseMyBrief(BRIEF)).toBeDefined();
    expect(parseMyBrief({ ...BRIEF, riddle: 1 })).toBeUndefined();
    expect(parseMyBrief({ ...BRIEF, brief: { ...BRIEF.brief, articles: [1] } })).toBeUndefined();
    expect(parseMyBrief({ ...BRIEF, brief: { ...BRIEF.brief, articles: "x" } })).toBeUndefined();
    expect(parseMyBrief(undefined)).toBeUndefined();
  });
});

describe("drawMyBrief", () => {
  it("posts and gives the brief, or nothing on a refusal or an error", async () => {
    expect(await drawMyBrief(ROUTES({ "POST /api/brief": reply(201, BRIEF) }))).toMatchObject({ product: "P" });
    expect(await drawMyBrief(ROUTES({ "POST /api/brief": reply(401, { error: "x" }) }))).toBeUndefined();
    expect(await drawMyBrief(async () => { throw new Error("offline"); })).toBeUndefined();
  });
});

describe("briefLines", () => {
  it("lists product, audience, twist and each article", () => {
    expect(briefLines({ kind: "parts", product: "P", audience: "A", twist: "T", articles: ["x", "y"], riddle: "R" })).toEqual([
      { label: "Product", value: "P" },
      { label: "Audience", value: "A" },
      { label: "Twist", value: "T" },
      { label: "Article 1", value: "x" },
      { label: "Article 2", value: "y" },
    ]);
  });
});

describe("a brief of the new kind", () => {
  it("is parsed with its title, problem, question, constraints and hosting rules, and not with the drawn ingredients", () => {
    expect(parseMyBrief(NEW)).toEqual({
      kind: "problem",
      title: "Mugs without a verdict",
      problem: "One. Two.",
      question: "How might we x?",
      constraints: ["c1", "c2", "c3"],
      hostingRules: ["Use one Docker container.", "Use one public port."],
      riddle: "R2",
    });
  });

  it("lists title, problem, question, three constraints and the hosting rules", () => {
    expect(briefLines(parseMyBrief(NEW)!).map((l) => l.label)).toEqual(["Title", "Problem", "Question", "Constraint 1", "Constraint 2", "Constraint 3", "Hosting rule 1", "Hosting rule 2"]);
  });

  it("is shown by loadBriefState and drawMyBrief like the old one", async () => {
    const state = await loadBriefState(ROUTES({ "GET /api/riddles": reply(200, { riddles: [] }), "GET /api/brief": reply(200, NEW) }), true);
    expect(state).toMatchObject({ kind: "ready", mine: { kind: "problem", title: "Mugs without a verdict" } });
    expect(await drawMyBrief(ROUTES({ "POST /api/brief": reply(201, NEW) }))).toMatchObject({ kind: "problem" });
  });

  it("is refused when malformed, and the player can draw again", async () => {
    for (const bad of [
      { ...NEW, brief: { ...NEW.brief, title: 4 } },
      { ...NEW, brief: { ...NEW.brief, constraints: "c1" } },
      { ...NEW, hostingRules: [1] },
      { ...NEW, brief: "x" },
      { ...NEW, riddle: undefined },
    ]) expect(parseMyBrief(bad)).toBeUndefined();
    const state = await loadBriefState(ROUTES({ "GET /api/riddles": reply(200, { riddles: [] }), "GET /api/brief": reply(200, { ...NEW, brief: { kind: "problem" } }) }), true);
    expect(state).toMatchObject({ mine: "can-draw" });
  });
});
