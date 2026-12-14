import { describe, expect, it } from "vitest";
import { createInitialState } from "../loop";
import type { TickRecord } from "../types/TickRecord";
import { MemoryRecorder, type Frame } from "./MemoryRecorder";
import { runSim } from "./runSim";
import type { SimRecorder } from "./SimRecorder";

describe("MemoryRecorder", () => {
  it("keeps the initial state and one frame per tick, in order", () => {
    const memory = new MemoryRecorder();
    const records: TickRecord[] = [];
    const spy: SimRecorder = { onTick: (r) => records.push(r) };

    runSim({ seed: 1729, ticks: 3, recorders: [memory, spy] });

    expect(memory.initialState).toEqual(createInitialState(1729));
    expect(memory.frames.map((f) => f.tick)).toEqual([1, 2, 3]);
    memory.frames.forEach((frame, i) => {
      const record = records[i]!;
      expect(frame.state).toBe(record.next);
      expect(frame.events).toBe(record.events);
      expect(frame.createdTasks).toBe(record.createdTasks);
      expect(frame.finishedTasks).toBe(record.finishedTasks);
    });
  });

  it("starts empty again when a new run starts", () => {
    const memory = new MemoryRecorder();
    runSim({ seed: 1, ticks: 3, recorders: [memory] });
    runSim({ seed: 2, ticks: 2, recorders: [memory] });
    expect(memory.frames.map((f) => f.tick)).toEqual([1, 2]);
    expect(memory.meta?.seed).toBe(2);
  });

  it("leaves an earlier frame unchanged while the run continues", () => {
    const memory = new MemoryRecorder();
    let firstFrameAtTick1: Frame | undefined;
    // registered after memory, so the frame exists when this runs
    const snapshotter: SimRecorder = {
      onTick(record) {
        if (record.tick === 1) firstFrameAtTick1 = structuredClone(memory.frames[0]);
      },
    };

    runSim({ seed: 1729, ticks: 60, recorders: [memory, snapshotter] });

    expect(firstFrameAtTick1).toBeDefined();
    expect(memory.frames[0]).toEqual(firstFrameAtTick1);
    // and the run really did change things afterwards
    expect(memory.frames.at(-1)!.state).not.toEqual(memory.frames[0]!.state);
  });
});
