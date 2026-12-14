import { describe, expect, it } from "vitest";
import { createTokenBuckets, retryAfterSeconds } from "./rateLimit";

const make = (extra: { maxKeys?: number } = {}) => {
  let time = 0;
  const buckets = createTokenBuckets({ capacity: 3, perSecond: 2, now: () => time, ...extra });
  return { buckets, advance: (ms: number) => (time += ms) };
};

describe("createTokenBuckets", () => {
  it("allows a burst up to the capacity, then refuses", () => {
    const { buckets } = make();
    expect([1, 2, 3].map(() => buckets.take("a").ok)).toEqual([true, true, true]);
    const refused = buckets.take("a");
    expect(refused.ok).toBe(false);
  });

  it("tells how long to wait for the next token", () => {
    const { buckets } = make();
    for (let i = 0; i < 3; i++) buckets.take("a");
    expect(buckets.take("a")).toEqual({ ok: false, retryAfterMs: 500 }); // 2 tokens a second
  });

  it("gives tokens back over time, never above the capacity", () => {
    const { buckets, advance } = make();
    for (let i = 0; i < 3; i++) buckets.take("a");
    advance(500);
    expect(buckets.take("a").ok).toBe(true);
    expect(buckets.take("a").ok).toBe(false);
    advance(60_000);
    expect([1, 2, 3, 4].map(() => buckets.take("a").ok)).toEqual([true, true, true, false]);
  });

  it("keeps keys apart", () => {
    const { buckets } = make();
    for (let i = 0; i < 3; i++) buckets.take("a");
    expect(buckets.take("a").ok).toBe(false);
    expect(buckets.take("b").ok).toBe(true);
  });

  it("forgets buckets that have refilled", () => {
    const { buckets, advance } = make();
    for (let i = 0; i < 250; i++) buckets.take(`p${i}`);
    expect(buckets.size()).toBe(250);
    advance(10_000);
    buckets.take("fresh"); // above the prune size: idle buckets go
    expect(buckets.size()).toBeLessThan(10);
  });

  it("refuses a new key when the map is full, but serves the known ones", () => {
    const { buckets } = make({ maxKeys: 2 });
    expect(buckets.take("a").ok).toBe(true);
    expect(buckets.take("b").ok).toBe(true);
    expect(buckets.take("c")).toEqual({ ok: false, retryAfterMs: 1000 });
    expect(buckets.take("a").ok).toBe(true);
  });
});

describe("retryAfterSeconds", () => {
  it("rounds up to whole seconds, at least 1", () => {
    expect(retryAfterSeconds(1)).toBe(1);
    expect(retryAfterSeconds(1000)).toBe(1);
    expect(retryAfterSeconds(1001)).toBe(2);
  });
});
