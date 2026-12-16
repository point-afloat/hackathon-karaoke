import { describe, expect, it } from "vitest";
import { LiveFeed } from "./live";
import type { ViewFrame, ViewState } from "./recording";

const state = (visitors: number): ViewState => ({ visitors, Stalls: [], Workers: [], SimTasks: [] });
const frame = (tick: number): ViewFrame => ({ tick, state: state(tick), events: [] });

describe("LiveFeed", () => {
  it("makes the snapshot position 0", () => {
    const feed = new LiveFeed();
    feed.start({ tick: 12, state: state(99) });
    expect(feed.recording.initialState.visitors).toBe(99);
    expect(feed.position).toBe(0);
    expect(feed.last).toBe(0);
    expect(feed.recording.startTick).toBe(12);
    expect(feed.following).toBe(true);
  });

  it("tracks the newest frame while following", () => {
    const feed = new LiveFeed();
    feed.start({ tick: 12, state: state(1) });
    feed.addFrame(frame(13));
    feed.addFrame(frame(14));
    expect(feed.position).toBe(2);
    expect(feed.recording.frames[1]!.tick).toBe(14);
  });

  it("stays put after the scrubber is moved back while frames arrive", () => {
    const feed = new LiveFeed();
    feed.start({ tick: 0, state: state(0) });
    for (let t = 1; t <= 5; t++) feed.addFrame(frame(t));
    feed.seek(2);
    expect(feed.following).toBe(false);
    feed.addFrame(frame(6));
    feed.addFrame(frame(7));
    expect(feed.position).toBe(2);
    expect(feed.last).toBe(7);
  });

  it("follows again on request and jumps to the newest frame", () => {
    const feed = new LiveFeed();
    feed.start({ tick: 0, state: state(0) });
    for (let t = 1; t <= 5; t++) feed.addFrame(frame(t));
    feed.seek(1);
    feed.follow();
    expect(feed.following).toBe(true);
    expect(feed.position).toBe(5);
    feed.addFrame(frame(6));
    expect(feed.position).toBe(6);
  });

  it("follows again when the scrubber is moved to the end", () => {
    const feed = new LiveFeed();
    feed.start({ tick: 0, state: state(0) });
    feed.addFrame(frame(1));
    feed.addFrame(frame(2));
    feed.seek(0);
    feed.seek(2);
    expect(feed.following).toBe(true);
  });

  it("keeps the received frames when the connection is lost and clears the flag when restored", () => {
    const feed = new LiveFeed();
    feed.start({ tick: 0, state: state(0) });
    feed.addFrame(frame(1));
    feed.connectionLost();
    expect(feed.lost).toBe(true);
    expect(feed.last).toBe(1);
    feed.connectionRestored();
    expect(feed.lost).toBe(false);
  });

  it("clamps the scrubber to the received range", () => {
    const feed = new LiveFeed();
    feed.start({ tick: 0, state: state(0) });
    feed.addFrame(frame(1));
    feed.seek(99);
    expect(feed.position).toBe(1);
    feed.seek(-5);
    expect(feed.position).toBe(0);
  });

  it("starts a new feed on a later snapshot, as after a reconnect", () => {
    const feed = new LiveFeed();
    feed.start({ tick: 0, state: state(0) });
    feed.addFrame(frame(1));
    feed.connectionLost();
    feed.start({ tick: 40, state: state(7) });
    expect(feed.last).toBe(0);
    expect(feed.lost).toBe(false);
    expect(feed.recording.initialState.visitors).toBe(7);
  });
});

describe("LiveFeed: test mode", () => {
  it("reads the debug flag of the snapshot, and is off without it", () => {
    const feed = new LiveFeed();
    feed.start({ tick: 0, state: state(0), debug: true });
    expect(feed.debug).toBe(true);
    feed.start({ tick: 0, state: state(0) });
    expect(feed.debug).toBe(false);
  });
});
