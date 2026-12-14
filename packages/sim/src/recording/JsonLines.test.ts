import { describe, expect, it } from "vitest";
import { MemoryRecorder } from "./MemoryRecorder";
import { parseJsonLines, serializeFrame, serializeHeader } from "./JsonLines";
import { runSim } from "./runSim";

function realRun() {
  const memory = new MemoryRecorder();
  runSim({ seed: 1729, ticks: 3, recorders: [memory] });
  const header = serializeHeader(memory.meta!, memory.initialState!);
  const frames = memory.frames.map(serializeFrame);
  return { memory, header, frames };
}

describe("parseJsonLines", () => {
  it("reads a header and 3 frames into a recording", () => {
    const { memory, header, frames } = realRun();
    const recording = parseJsonLines([header, ...frames].join("\n") + "\n");
    expect(recording.schemaVersion).toBe(memory.meta!.schemaVersion);
    expect(recording.seed).toBe(1729);
    expect(recording.frames.map((f) => f.tick)).toEqual([1, 2, 3]);
    expect(recording.frames[0]).toEqual(JSON.parse(JSON.stringify(memory.frames[0])));
    expect(Object.keys(recording.frames[0]!)).not.toContain("kind");
  });

  it("ignores a half-written last line", () => {
    const { header, frames } = realRun();
    const text = [header, frames[0]!, frames[1]!, frames[2]!.slice(0, 40)].join("\n");
    expect(parseJsonLines(text).frames.map((f) => f.tick)).toEqual([1, 2]);
  });

  it("accepts a file with only the header", () => {
    expect(parseJsonLines(realRun().header).frames).toEqual([]);
  });

  it("throws for a bad line that is not the last", () => {
    const { header, frames } = realRun();
    expect(() => parseJsonLines([header, "{oops", frames[1]!].join("\n"))).toThrow(/Line 2/);
  });

  it("throws when the header is missing", () => {
    const { frames } = realRun();
    expect(() => parseJsonLines(frames.join("\n"))).toThrow(/header/);
  });

  it("throws for an empty text", () => {
    expect(() => parseJsonLines("")).toThrow(/empty/);
  });
});
