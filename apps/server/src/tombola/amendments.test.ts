import { describe, expect, it } from "vitest";
import { loadPool } from "../briefs/pool";
import { makeAmendmentMaker } from "./amendments";

const twists = loadPool().tombolaTwists;

describe("the amendment maker", () => {
  it("picks a twist of the pool file, by the random source", async () => {
    expect(twists).toHaveLength(25);
    expect(await makeAmendmentMaker({ random: () => 0 })()).toBe(twists[0]);
    expect(await makeAmendmentMaker({ random: () => 0.9999 })()).toBe(twists[twists.length - 1]);
    expect(twists).toContain(await makeAmendmentMaker()());
  });

  it("uses the twists it is given", async () => {
    expect(await makeAmendmentMaker({ twists: ["only this one"], random: () => 0.5 })()).toBe("only this one");
  });

  it("sends no request to any service", async () => {
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => { calls++; return new Response("{}"); }) as typeof fetch;
    try {
      await makeAmendmentMaker({ random: () => 0.3 })();
    } finally {
      globalThis.fetch = original;
    }
    expect(calls).toBe(0);
  });
});
