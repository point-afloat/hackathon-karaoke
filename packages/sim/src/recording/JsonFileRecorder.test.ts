import type { UUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JsonFileRecorder } from "./JsonFileRecorder";
import { MemoryRecorder } from "./MemoryRecorder";
import type { Recording } from "./Recording";
import { runSim } from "./runSim";
import type { SimRecorder } from "./SimRecorder";

const NEW_WORKER: UUID = "dddd0000-0000-4000-8000-00000000000d";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "json-recorder-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const read = (path: string) => JSON.parse(readFileSync(path, "utf8")) as Recording;

describe("JsonFileRecorder", () => {
  it("writes nothing before the run ends and the whole run after", () => {
    const path = join(dir, "run.json");
    let existedAfterTick2: boolean | undefined;
    const probe: SimRecorder = {
      onTick(record) {
        if (record.tick === 2) existedAfterTick2 = existsSync(path);
      },
    };
    runSim({ seed: 1729, ticks: 3, recorders: [new JsonFileRecorder(path), probe] });
    expect(existedAfterTick2).toBe(false);
    expect(read(path).frames.map((f) => f.tick)).toEqual([1, 2, 3]);
  });

  it("writes a file for a run with no ticks", () => {
    const path = join(dir, "empty.json");
    runSim({ seed: 1, ticks: 0, recorders: [new JsonFileRecorder(path)] });
    expect(read(path).frames).toEqual([]);
  });

  it("creates missing parent directories", () => {
    const path = join(dir, "a", "b", "run.json");
    runSim({ seed: 1, ticks: 1, recorders: [new JsonFileRecorder(path)] });
    expect(existsSync(path)).toBe(true);
  });

  it("replaces a file that already exists", () => {
    const path = join(dir, "run.json");
    writeFileSync(path, "old content");
    runSim({ seed: 1, ticks: 2, recorders: [new JsonFileRecorder(path)] });
    expect(read(path).frames).toHaveLength(2);
  });

  it("reads back as the same frames and initial state as a memory recorder, with a worker joining", () => {
    const path = join(dir, "run.json");
    const memory = new MemoryRecorder();
    runSim({
      seed: 1729,
      ticks: 8,
      recorders: [memory, new JsonFileRecorder(path)],
      inputs: (tick) => (tick === 3 ? [{ type: "worker_join", workerId: NEW_WORKER }] : []),
    });
    const recording = read(path);
    expect(recording.frames).toEqual(JSON.parse(JSON.stringify(memory.frames)));
    expect(recording.initialState).toEqual(JSON.parse(JSON.stringify(memory.initialState)));
    expect(recording.seed).toBe(1729);
    expect(recording.frames.some((f) => f.events.some((e) => e.type === "worker_join"))).toBe(true);
  });

  it("does not change the run when it cannot write", () => {
    // a path below a plain file cannot be created
    const blocker = join(dir, "blocker");
    writeFileSync(blocker, "x");
    const errors: { recorderIndex: number; hook: string }[] = [];

    const withFailure = runSim({
      seed: 1729,
      ticks: 5,
      recorders: [new JsonFileRecorder(join(blocker, "run.json"))],
      onRecorderError: (_e, info) => errors.push(info),
    });
    const plain = runSim({ seed: 1729, ticks: 5 });

    expect(withFailure).toEqual(plain);
    expect(errors).toEqual([{ recorderIndex: 0, hook: "onEnd" }]);
  });
});
