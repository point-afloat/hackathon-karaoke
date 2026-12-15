import { describe, expect, it } from "vitest";
import { loadBriefSettings } from "./briefSettings";

describe("loadBriefSettings", () => {
  it("defaults to fresh briefs on and 3 re-rolls", () => {
    expect(loadBriefSettings({})).toEqual({ ok: true, settings: { freshBriefs: true, rerolls: 3 } });
  });
  it("reads the two values", () => {
    expect(loadBriefSettings({ FRESH_BRIEFS: "0", BRIEF_REROLLS: "5" })).toEqual({ ok: true, settings: { freshBriefs: false, rerolls: 5 } });
    for (const off of ["false", "OFF", " 0 "]) expect(loadBriefSettings({ FRESH_BRIEFS: off })).toMatchObject({ ok: true, settings: { freshBriefs: false } });
    for (const on of ["1", "true", "on"]) expect(loadBriefSettings({ FRESH_BRIEFS: on })).toMatchObject({ ok: true, settings: { freshBriefs: true } });
    expect(loadBriefSettings({ BRIEF_REROLLS: "0" })).toMatchObject({ ok: true, settings: { rerolls: 0 } });
  });
  it("names a wrong value and never shows it", () => {
    for (const env of [{ FRESH_BRIEFS: "maybe" }, { BRIEF_REROLLS: "-1" }, { BRIEF_REROLLS: "11" }, { BRIEF_REROLLS: "abc" }, { BRIEF_REROLLS: "2.5" }]) {
      const r = loadBriefSettings(env);
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).not.toMatch(/maybe|abc|2\.5/);
    }
  });
});
