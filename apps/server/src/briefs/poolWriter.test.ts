import { describe, expect, it } from "vitest";
import type { FetchLike } from "../auth/github";
import { loadPool } from "./pool";
import { checkFresh, checkHint, checkRiddle, extractJson, fallbackHint, freshRequest, genericRiddle, keyWords, hintRequest, riddleRequest, writeFreshBriefs, writeHint, writeRiddle } from "./poolWriter";

const TOKEN = "writer-LEAKCHECK-key-8877";
const config = { token: TOKEN, model: "m" };
const pool = loadPool();
const brief = pool.briefs[0]!; // Tinder for Secret Santa
const converse = (text: string) => new Response(JSON.stringify({ choices: [{ message: { content: text } }] }));
function fake(answer: () => Response | Promise<Response>) {
  const calls: RequestInit[] = [];
  const fetchFn: FetchLike = async (_url, init = {}) => {
    calls.push(init);
    return answer();
  };
  return { fetchFn, calls };
}

describe("the riddle", () => {
  it("is asked with the prompt of the file, the title and the tagline and nothing else", async () => {
    const { fetchFn, calls } = fake(() => converse('{"riddle": "Two hearts and one parcel, but who gives what to whom?"}'));
    expect(await writeRiddle(config, fetchFn, pool, brief, () => {})).toBe("Two hearts and one parcel, but who gives what to whom?");
    const body = JSON.parse(String(calls[0]!.body));
    const user = body.messages[1].content as string;
    expect(user).toContain("'Tinder for Secret Santa: Match every giver with a gift that won't end up regifted.'");
    expect(user).not.toContain("{title}");
    expect(String(calls[0]!.body)).not.toContain(TOKEN);
    expect(riddleRequest(pool, brief).user).toBe(user);
  });

  it("is checked: 20 words at most, 10 characters at least, no long word of the title in any case", () => {
    expect(keyWords(brief)).toEqual(["Tinder", "Secret", "Santa"]);
    expect(checkRiddle({ riddle: Array(21).fill("word").join(" ") }, brief)).toBeUndefined();
    expect(checkRiddle({ riddle: Array(20).fill("word").join(" ") }, brief)).toBeDefined();
    expect(checkRiddle({ riddle: "short" }, brief)).toBeUndefined();
    expect(checkRiddle({ riddle: "Who plays SANTA in the dark?" }, brief)).toBeUndefined();
    expect(checkRiddle({ riddle: "Shhh, a secret parcel" }, brief)).toBeUndefined();
    expect(checkRiddle({ riddle: "Santas of the world unite, said nobody" }, brief)).toBeDefined(); // another word, not the title's
    expect(checkRiddle({ riddle: 5 }, brief)).toBeUndefined();
    expect(checkRiddle(null, brief)).toBeUndefined();
    expect(checkRiddle({ riddle: "A moon\nin  mittens waits" }, brief)).toBe("A moon in mittens waits");
  });

  it("is a generic riddle, the same for the same brief, when Mistral is off, fails, is slow or gives a leaking riddle", async () => {
    const logs: string[] = [];
    const log = (l: string) => logs.push(l);
    const generic = genericRiddle(brief);
    expect(genericRiddle(brief)).toBe(generic);
    expect(await writeRiddle(undefined, fake(() => converse("x")).fetchFn, pool, brief, log)).toBe(generic);
    for (const answer of [
      () => new Response(`echo ${TOKEN}`, { status: 503 }),
      () => converse("no json"),
      () => { throw new Error(`connect ${TOKEN}`); },
      () => converse('{"riddle": "A secret about Santa"}'),
    ]) expect(await writeRiddle(config, fake(answer).fetchFn, pool, brief, log)).toBe(generic);
    expect(logs).toHaveLength(4);
    expect(logs.join("\n")).not.toContain(TOKEN);
    for (const b of pool.briefs) expect(keyWords(b).some((w) => genericRiddle(b).toLowerCase().includes(w.toLowerCase()))).toBe(false);
  });
});

describe("fresh briefs", () => {
  const good = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Zumba for snowflake ${i}`, tagline: `Dance routine number ${i} before the thaw.` }));

  it("are asked with the prompt of the file, 15 wanted and five examples as title: tagline lines", async () => {
    const { fetchFn, calls } = fake(() => converse(JSON.stringify({ briefs: good(3) })));
    const fresh = await writeFreshBriefs(config, fetchFn, pool, () => 0, pool.briefs, () => {});
    expect(fresh).toHaveLength(3);
    const user = JSON.parse(String(calls[0]!.body)).messages[1].content as string;
    expect(user).toContain("Write 15 new one-liner");
    expect(user.match(/: /g)!.length).toBeGreaterThanOrEqual(5);
    expect(user).toContain("Tinder for Secret Santa: Match every giver");
    expect(freshRequest(pool, pool.briefs.slice(0, 5)).user).toContain("Write 15 new");
    expect(String(calls[0]!.body)).not.toContain(TOKEN);
    expect(fresh[0]).toEqual({ id: "fresh-zumba-for-snowflake-0", title: "Zumba for snowflake 0", tagline: "Dance routine number 0 before the thaw." });
  });

  it("are checked one by one: long titles and taglines, missing fields, a title that is in the pool or taken, more than wanted", () => {
    const entries = [
      { title: "Fine title", tagline: "Fine tagline." },
      { title: "one two three four five six seven eight nine ten eleven", tagline: "x" },
      { title: "Long tagline", tagline: Array(16).fill("w").join(" ") },
      { title: "No tagline" },
      { title: 4, tagline: "x" },
      { title: "tinder for secret santa", tagline: "Same title as one in the pool." },
      { title: "Fine title", tagline: "Twice in the answer." },
      null,
      "text",
    ];
    expect(checkFresh({ briefs: entries }, pool.briefs).map((b) => b.title)).toEqual(["Fine title"]);
    expect(checkFresh({ briefs: good(20) }, pool.briefs)).toHaveLength(15);
    expect(checkFresh({ briefs: "no" }, pool.briefs)).toEqual([]);
    expect(checkFresh(null, pool.briefs)).toEqual([]);
    const ids = checkFresh({ briefs: good(15) }, pool.briefs).map((b) => b.id);
    expect(new Set(ids).size).toBe(15);
    for (const id of ids) expect(pool.briefs.some((b) => b.id === id)).toBe(false);
  });

  it("give nothing, and never throw, on an outage, junk, a network error and when nothing passes; the key never shows", async () => {
    const logs: string[] = [];
    for (const answer of [
      () => new Response(`echo ${TOKEN}`, { status: 503 }),
      () => converse("no json"),
      () => { throw new Error(`connect ${TOKEN}`); },
      () => converse(JSON.stringify({ briefs: [{ title: "x" }] })),
    ]) expect(await writeFreshBriefs(config, fake(answer).fetchFn, pool, () => 0.5, pool.briefs, (l) => logs.push(l))).toEqual([]);
    expect(logs).toHaveLength(4);
    expect(logs.join("\n")).not.toContain(TOKEN);
  });
});

describe("extractJson", () => {
  it("takes the object out of a sentence and refuses junk", () => {
    expect(extractJson('Here: {"a": 1} ok')).toEqual({ a: 1 });
    for (const bad of ["none", "{broken", "} {"]) expect(extractJson(bad)).toBeUndefined();
  });
});

describe("the hint", () => {
  const GOOD = "Start with the one gift that nobody wants and build the whole idea around finding it a home.";

  it("is asked with the prompt of the file, the title and the tagline and nothing else", async () => {
    const { fetchFn, calls } = fake(() => converse(`{"hint": "${GOOD}"}`));
    const hint = await writeHint(config, fetchFn, pool, brief, 11, 1, [], () => {});
    expect(hint).toBe(GOOD);
    const body = JSON.parse(String(calls[0]!.body));
    const user = body.messages[1].content as string;
    expect(user).toContain("'Tinder for Secret Santa: Match every giver with a gift that won't end up regifted.'");
    expect(user).not.toContain("{title}");
    expect(hintRequest(pool, brief).user).toBe(user);
    // never the constraint, the player's id or name, or the key
    const sent = String(calls[0]!.body);
    for (const c of pool.constraints) expect(sent).not.toContain(c);
    expect(sent).not.toContain(TOKEN);
    expect(sent).not.toMatch(/alice|\b11\b/i);
  });

  it("is checked: not a text, too short, too many words", () => {
    expect(checkHint({ hint: GOOD })).toBe(GOOD);
    expect(checkHint({ hint: `  ${GOOD}\n\n` })).toBe(GOOD);
    expect(checkHint({ hint: "short" })).toBeUndefined();
    expect(checkHint({ hint: Array(41).fill("word").join(" ") })).toBeUndefined();
    expect(checkHint({ hint: Array(40).fill("word").join(" ") })).toBeDefined();
    expect(checkHint({ hint: 5 })).toBeUndefined();
    expect(checkHint(null)).toBeUndefined();
  });

  it("falls back, and says only the kind in the log, when Mistral is off, fails, is slow or gives a bad hint", async () => {
    const logged: string[] = [];
    const log = (line: string) => logged.push(line);
    const off = await writeHint(undefined, (async () => { throw new Error("must not be called"); }) as FetchLike, pool, brief, 11, 1, [], log);
    expect(pool.hintFallbacks).toContain(off);
    expect(pool.hintFallbacks).toContain(await writeHint(config, fake(() => new Response("no", { status: 500 })).fetchFn, pool, brief, 11, 1, [], log));
    expect(pool.hintFallbacks).toContain(await writeHint(config, fake(() => converse("not json")).fetchFn, pool, brief, 11, 1, [], log));
    expect(pool.hintFallbacks).toContain(await writeHint(config, fake(() => converse(`{"hint": "${Array(60).fill("word").join(" ")}"}`)).fetchFn, pool, brief, 11, 1, [], log));
    expect(logged.length).toBe(3);
    expect(logged.join(" ")).toMatch(/generic hint|generic one/);
    expect(logged.join(" ")).not.toContain(TOKEN);
    expect(logged.join(" ")).not.toContain(brief.title);
  });

  it("does not give a hint twice: a repeated answer or a fallback the player holds is replaced", async () => {
    const same = await writeHint(config, fake(() => converse(`{"hint": "${GOOD}"}`)).fetchFn, pool, brief, 11, 2, [GOOD], () => {});
    expect(same).not.toBe(GOOD);
    const seen = new Set<string>();
    for (let n = 1; n <= 3; n++) {
      const hint = fallbackHint(pool, 11, n, [...seen]);
      expect(seen.has(hint)).toBe(false);
      seen.add(hint);
    }
    expect(seen.size).toBe(3);
  });

  it("picks the fallback by the player and the number, the same every time", () => {
    expect(fallbackHint(pool, 11, 1)).toBe(fallbackHint(pool, 11, 1));
    expect(fallbackHint(pool, 11, 1)).not.toBe(fallbackHint(pool, 11, 2));
    const all = new Set(Array.from({ length: 30 }, (_, i) => fallbackHint(pool, i + 1, 1)));
    expect(all.size).toBeGreaterThan(3);
  });
});
