import { describe, expect, it } from "vitest";
import { briefHints, briefLines, drawMyBrief, loadBriefState, parseMyBrief, parseRiddles, rerollMyBrief } from "./briefs";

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

const POOL = {
  brief: { kind: "pool", id: "tinder-for-secret-santa", title: "Tinder for Secret Santa", tagline: "Match every giver with a gift.", constraint: "must have a panic button" },
  riddle: "R3",
  drawnAt: 3,
  hostingRules: ["Use one Docker container.", "Use one public port."],
  rerollsLeft: 2,
};

describe("a brief of the pool", () => {
  it("is parsed with title, tagline, constraint, hosting rules and the re-rolls left", () => {
    expect(parseMyBrief(POOL)).toEqual({
      kind: "pool",
      title: "Tinder for Secret Santa",
      tagline: "Match every giver with a gift.",
      constraint: "must have a panic button",
      hostingRules: ["Use one Docker container.", "Use one public port."],
      rerollsLeft: 2,
      hints: [],
      riddle: "R3",
    });
  });

  it("lists the brief, what it is in short, the constraint and the hosting rules", () => {
    expect(briefLines(parseMyBrief(POOL)!)).toEqual([
      { label: "Your brief", value: "Tinder for Secret Santa" },
      { label: "In short", value: "Match every giver with a gift." },
      { label: "Constraint", value: "must have a panic button" },
      { label: "Hosting rule 1", value: "Use one Docker container." },
      { label: "Hosting rule 2", value: "Use one public port." },
    ]);
  });

  it("is refused when malformed (a missing tagline, a wrong constraint, a bad count, bad rules)", () => {
    for (const bad of [
      { ...POOL, brief: { ...POOL.brief, tagline: undefined } },
      { ...POOL, brief: { ...POOL.brief, constraint: 4 } },
      { ...POOL, rerollsLeft: -1 },
      { ...POOL, rerollsLeft: "2" },
      { ...POOL, hostingRules: [1] },
    ]) expect(parseMyBrief(bad)).toBeUndefined();
    expect(parseMyBrief({ ...POOL, rerollsLeft: undefined })).toMatchObject({ rerollsLeft: 0 });
  });

  it("is shown by loadBriefState and drawMyBrief", async () => {
    const state = await loadBriefState(ROUTES({ "GET /api/riddles": reply(200, { riddles: [] }), "GET /api/brief": reply(200, POOL) }), true);
    expect(state).toMatchObject({ kind: "ready", mine: { kind: "pool", title: "Tinder for Secret Santa", rerollsLeft: 2 } });
    expect(await drawMyBrief(ROUTES({ "POST /api/brief": reply(201, POOL) }))).toMatchObject({ kind: "pool" });
  });
});

describe("rerollMyBrief", () => {
  it("posts to the re-roll route and gives the new brief, or nothing on a refusal or an error", async () => {
    expect(await rerollMyBrief(ROUTES({ "POST /api/brief/reroll": reply(200, { ...POOL, rerollsLeft: 1 }) }))).toMatchObject({ kind: "pool", rerollsLeft: 1 });
    expect(await rerollMyBrief(ROUTES({ "POST /api/brief/reroll": reply(409, { error: "no re-rolls left" }) }))).toBeUndefined();
    expect(await rerollMyBrief(ROUTES({ "POST /api/brief/reroll": reply(401, { error: "x" }) }))).toBeUndefined();
    expect(await rerollMyBrief(async () => { throw new Error("offline"); })).toBeUndefined();
  });
});

describe("hints in the brief of the pool", () => {
  const withHints = { ...POOL, hints: ["Start with the boring part.", "", 5, "Name it after the cat."] };
  it("are read in order, leaving out what is not a text, and none from an older server", () => {
    expect(parseMyBrief(withHints)).toMatchObject({ hints: ["Start with the boring part.", "Name it after the cat."] });
    expect(parseMyBrief(POOL)).toMatchObject({ hints: [] });
    expect(parseMyBrief({ ...POOL, hints: "x" })).toMatchObject({ hints: [] });
  });
  it("are kept out of the brief's own lines and given as a list of their own, for the fortune teller's section of the bag", () => {
    const labels = briefLines(parseMyBrief(withHints)!).map((l) => l.label);
    expect(labels).toEqual(["Your brief", "In short", "Constraint", "Hosting rule 1", "Hosting rule 2"]);
    expect(briefHints(parseMyBrief(withHints)!)).toEqual(["Start with the boring part.", "Name it after the cat."]);
    expect(briefHints(parseMyBrief(POOL)!)).toEqual([]);
  });
});
