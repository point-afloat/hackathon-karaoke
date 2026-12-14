import { describe, expect, it } from "vitest";
import { formatClock } from "./clock";
import { LiveFeed } from "./live";

const clock = { startAt: "2026-12-16T10:00:00.000Z", tickMs: 1000 };

describe("formatClock", () => {
  it("gives 10:01:30 at tick 90, with weekday and date", () => {
    expect(formatClock(clock, 90, true)).toBe("Wed 16.12.2026 10:01:30");
  });

  it("gives the start at tick 0", () => {
    expect(formatClock(clock, 0, true)).toBe("Wed 16.12.2026 10:00:00");
  });

  it("uses the tick length", () => {
    expect(formatClock({ ...clock, tickMs: 60_000 }, 90, true)).toBe("Wed 16.12.2026 11:30:00");
  });

  it("rolls over to the next day", () => {
    expect(formatClock(clock, 14 * 3600, true)).toBe("Thu 17.12.2026 00:00:00");
  });
});

describe("LiveFeed clock", () => {
  const state = { visitors: 0, Stalls: [], Workers: [], SimTasks: [] };

  it("keeps the clock from the snapshot and drops it when a later snapshot has none", () => {
    const feed = new LiveFeed();
    feed.start({ tick: 0, state, clock });
    expect(feed.clock).toEqual(clock);
    feed.start({ tick: 5, state });
    expect(feed.clock).toBeUndefined();
  });
});
