import { describe, expect, it } from "vitest";
import { loadPool, validatePool } from "./pool";

const real = loadPool();
const raw = () => JSON.parse(JSON.stringify(real)) as Record<string, any>;

describe("the pool file", () => {
  it("loads and has the content of version 7", () => {
    expect(real.version).toBe(7);
    expect(real.briefs).toHaveLength(25);
    expect(real.constraints).toHaveLength(24);
    expect(real.tombolaTwists).toHaveLength(25);
    expect(real.hostingRules).toHaveLength(6);
    expect(new Set(real.briefs.map((b) => b.id)).size).toBe(25);
    expect(real.hintFallbacks).toHaveLength(10);
    expect(real.hintPrompt).toContain("{title}");
  });

  it("names the field of each broken case", () => {
    const cases: [string, (o: Record<string, any>) => void, string][] = [
      ["version", (o) => { o.version = "7"; }, "version"],
      ["missing list", (o) => { delete o.constraints; }, "constraints"],
      ["empty list", (o) => { o.hostingRules = []; }, "hostingRules"],
      ["blank entry", (o) => { o.tombolaTwists[2] = "  "; }, "tombolaTwists[2]"],
      ["no tagline", (o) => { delete o.briefs[3].tagline; }, "briefs[3].tagline"],
      ["twin ids", (o) => { o.briefs[4].id = o.briefs[0].id; }, "briefs[4].id"],
      ["no briefs", (o) => { o.briefs = []; }, "briefs"],
      ["riddle prompt without {title}", (o) => { o.riddlePrompt = "Write a riddle about {tagline}"; }, "riddlePrompt"],
      ["no hint prompt", (o) => { delete o.hintPrompt; }, "hintPrompt"],
      ["hint prompt without {tagline}", (o) => { o.hintPrompt = "A hint for {title}"; }, "hintPrompt"],
      ["no hint fallbacks", (o) => { delete o.hintFallbacks; }, "hintFallbacks"],
      ["too few hint fallbacks", (o) => { o.hintFallbacks = o.hintFallbacks.slice(0, 4); }, "hintFallbacks"],
      ["a hint fallback too short", (o) => { o.hintFallbacks[2] = "Too short"; }, "hintFallbacks[2]"],
      ["a hint fallback too long", (o) => { o.hintFallbacks[1] = Array(41).fill("word").join(" "); }, "hintFallbacks[1]"],
      ["fresh prompt without {n}", (o) => { o.freshPrompt = "Write briefs like {examples}"; }, "freshPrompt"],
    ];
    for (const [name, change, field] of cases) {
      const o = raw();
      change(o);
      expect(() => validatePool(o), name).toThrow(new RegExp(`^brief-pools\\.json: ${field.replace(/[[\]]/g, "\\$&")} `));
    }
    expect(() => validatePool([])).toThrow(/the file/);
    expect(() => loadPool("/does/not/exist.json")).toThrow(/the file/);
  });
});
