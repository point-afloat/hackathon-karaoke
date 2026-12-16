import { describe, expect, it } from "vitest";
import { type ViewRecording, parseRecording } from "./recording";

const state = { visitors: 1, Stalls: [], Workers: [], SimTasks: [] };
const valid = {
  schemaVersion: 1,
  seed: 7,
  initialState: state,
  frames: [{ tick: 1, state, events: [], createdTasks: [], finishedTasks: [] }],
};

describe("parseRecording", () => {
  it("accepts a valid file", () => {
    const result = parseRecording(JSON.stringify(valid));
    expect(result.ok).toBe(true);
    expect((result as { recording: ViewRecording }).recording.frames).toHaveLength(1);
  });

  it("refuses text that is not JSON", () => {
    const result = parseRecording("{nope");
    expect(result).toEqual({ ok: false, error: "The file is not valid JSON." });
  });

  it("refuses JSON that is not an object", () => {
    expect(parseRecording("[1,2]").ok).toBe(false);
  });

  it("refuses a file without frames", () => {
    const { frames: _frames, ...rest } = valid;
    const result = parseRecording(JSON.stringify(rest));
    expect(result).toEqual({ ok: false, error: "The file has no frames list." });
  });

  it("refuses a frame without events", () => {
    const bad = { ...valid, frames: [{ tick: 1, state }] };
    const result = parseRecording(JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect((result as { error: string }).error).toContain("Frame 0");
  });

  it("names the version found and the supported ones for an unknown version", () => {
    const result = parseRecording(JSON.stringify({ ...valid, schemaVersion: 99 }));
    expect(result.ok).toBe(false);
    const error = (result as { error: string }).error;
    expect(error).toContain("99");
    expect(error).toContain("supported: 1");
  });

  it("checks the version before the other fields", () => {
    const result = parseRecording(JSON.stringify({ schemaVersion: 2 }));
    expect((result as { error: string }).error).toContain("Unsupported schemaVersion 2");
  });
});
