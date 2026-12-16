import { describe, expect, it } from "vitest";
import type { MyBrief } from "./briefs.js";
import { befanaHint, chainFor, nextStep, withCustomising, surpriseDrawing, surpriseFailed, surpriseOffer, surpriseTaken } from "./surprise.js";

const ctx = (extra: Partial<Parameters<typeof nextStep>[1]> = {}) => ({ waiting: false, marketOpen: true, ...extra });

describe("the chain after the intro", () => {
  it("waits while the others are not ready", () => {
    expect(nextStep({ surprise: true, creator: true }, ctx({ waiting: true }))).toBe("wait");
  });
  it("opens nothing by itself while the market is closed: not the surprise, not the creator", () => {
    expect(nextStep({ surprise: true, creator: true }, ctx({ marketOpen: false }))).toBe("wait");
    expect(nextStep({ surprise: false, creator: true }, ctx({ marketOpen: false }))).toBe("wait");
  });
  it("goes to the creator when the market has opened, whether or not the surprise was taken", () => {
    expect(nextStep({ surprise: false, creator: true }, ctx())).toBe("creator");
    expect(nextStep({ surprise: true, creator: true }, ctx())).toBe("creator"); // a late player draws their brief from the panel
  });
  it("a player with an elf has nothing to open", () => {
    expect(nextStep({ surprise: true, creator: false }, ctx())).toBe("done");
    expect(nextStep({ surprise: false, creator: false }, ctx())).toBe("done");
  });
  it("starts with the surprise when there is no brief and the creator when there is no elf", () => {
    expect(chainFor(true, false)).toEqual({ surprise: false, creator: false });
    expect(chainFor(false, true)).toEqual({ surprise: true, creator: true });
  });
});

describe("customising the elf at the opening", () => {
  it("asks everyone who saw the market closed, and nobody else who has an elf", () => {
    const has = chainFor(true, false);
    expect(withCustomising(has, true, true)).toEqual({ surprise: false, creator: true });
    expect(withCustomising(has, true, false)).toEqual(has);
    expect(withCustomising(has, false, true)).toEqual(has);
    expect(withCustomising(chainFor(false, true), false, true).creator).toBe(true);
  });
});

describe("the hint on La Befana", () => {
  it("shows for a player who has not taken their surprise once she is handing them out, and for nobody else", () => {
    expect(befanaHint(true, { handingOut: true })).toMatch(/Click La Befana/);
    expect(befanaHint(false, { handingOut: true })).toBeUndefined();
    expect(befanaHint(true, { handingOut: false })).toBeUndefined();
    expect(befanaHint(true, undefined)).toBeUndefined();
  });
});

describe("the surprise panel", () => {
  it("offers the draw, shows the own brief after it, and can fail without showing anything", () => {
    expect(surpriseOffer()).toMatchObject({ kind: "offer", button: "Take my surprise" });
    const taken = surpriseTaken({ kind: "parts", product: "Dragon hats", audience: "grandmothers", twist: "in secret", articles: ["a", "b"], riddle: "r" });
    expect(taken.kind).toBe("taken");
    expect(taken.kind === "taken" && taken.lines.map((l) => l.value)).toContain("Dragon hats");
    expect(surpriseFailed().kind).toBe("failed");
  });
});

describe("the drawing view", () => {
  it("says La Befana is rummaging and has no button, so the draw cannot be started twice", () => {
    const view = surpriseDrawing();
    expect(view.kind).toBe("drawing");
    expect(view.text).toContain("rummages");
    expect("button" in view).toBe(false);
  });
});

describe("the surprise panel", () => {
  it("offers to draw another while there are re-rolls left, and not when there are none", () => {
    const pool: MyBrief = { kind: "pool", title: "t", tagline: "g", constraint: "c", hostingRules: [], rerollsLeft: 3, hints: [], riddle: "r" };
    expect(surpriseTaken(pool)).toMatchObject({ kind: "taken", rerollsLeft: 3 });
    expect(surpriseTaken({ ...pool, rerollsLeft: 0 })).not.toHaveProperty("rerollsLeft");
  });
});
