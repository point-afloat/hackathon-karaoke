import { describe, expect, it } from "vitest";
import { MemoryRecorder } from "./MemoryRecorder";
import { type Recording, serializeRecording } from "./Recording";
import { runSim } from "./runSim";
import { SCHEMA_VERSION } from "./SimRecorder";

describe("serializeRecording", () => {
  it("writes schemaVersion, seed, initialState and the frames in tick order", () => {
    const memory = new MemoryRecorder();
    runSim({ seed: 1729, ticks: 4, recorders: [memory] });

    const parsed = JSON.parse(
      serializeRecording(memory.meta!, memory.initialState!, memory.frames),
    ) as Recording;

    expect(Object.keys(parsed).sort()).toEqual(["frames", "initialState", "schemaVersion", "seed"]);
    expect(parsed.schemaVersion).toBe(SCHEMA_VERSION);
    expect(parsed.seed).toBe(1729);
    expect(parsed.initialState).toEqual(memory.initialState);
    expect(parsed.frames.map((f) => f.tick)).toEqual([1, 2, 3, 4]);
    expect(Object.keys(parsed.frames[0]!).sort()).toEqual([
      "createdTasks",
      "events",
      "finishedTasks",
      "state",
      "tick",
    ]);
  });

  it("serializes a run without ticks to an empty frame list", () => {
    const memory = new MemoryRecorder();
    runSim({ seed: 1, ticks: 0, recorders: [memory] });
    const parsed = JSON.parse(
      serializeRecording(memory.meta!, memory.initialState!, memory.frames),
    ) as Recording;
    expect(parsed.frames).toEqual([]);
  });
});
