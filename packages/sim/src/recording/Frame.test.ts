import { describe, expect, it } from "vitest";
import { createInitialState, nextSimState } from "../loop";
import { toFrame } from "./Frame";

describe("toFrame", () => {
  it("copies tick, state after, events, created and finished tasks from the record", () => {
    const { record } = nextSimState(createInitialState(1729));
    const frame = toFrame(record);
    expect(frame).toEqual({
      tick: record.tick,
      state: record.next,
      events: record.events,
      createdTasks: record.createdTasks,
      finishedTasks: record.finishedTasks,
    });
    expect(frame.state).toBe(record.next); // references, not copies
  });
});
