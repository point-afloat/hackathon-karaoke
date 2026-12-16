import { describe, expect, it } from "vitest";
import type { Recording } from "../../../packages/sim/src/recording/Recording";
import { serializeRecording } from "../../../packages/sim/src/recording/Recording";
import { MemoryRecorder } from "../../../packages/sim/src/recording/MemoryRecorder";
import { runSim } from "../../../packages/sim/src/recording/runSim";
import { SCHEMA_VERSION } from "../../../packages/sim/src/recording/SimRecorder";
import { SUPPORTED_VERSIONS, type ViewRecording, parseRecording } from "./recording";

// The sim's real Recording must fit what the viewer reads (checked by tsc), the
// version the sim writes must be one the viewer supports, and a real run must parse.
describe("viewer and sim agree", () => {
  it("accepts the sim's Recording type", () => {
    const check = (r: Recording): ViewRecording => r;
    expect(typeof check).toBe("function");
  });

  it("supports the version the sim writes", () => {
    expect(SUPPORTED_VERSIONS).toContain(SCHEMA_VERSION);
  });

  it("parses the file of a real run", () => {
    const memory = new MemoryRecorder();
    runSim({
      seed: 1729,
      ticks: 6,
      recorders: [memory],
      inputs: (tick) =>
        tick === 3 ? [{ type: "worker_join", workerId: "dddd0000-0000-4000-8000-00000000000d" }] : [],
    });
    const text = serializeRecording(memory.meta!, memory.initialState!, memory.frames);
    const result = parseRecording(text);
    expect(result.ok).toBe(true);
  });
});
