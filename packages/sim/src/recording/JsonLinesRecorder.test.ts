import type { UUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fakeTime } from "../live/fakeTime";
import { runLive } from "../live/runLive";
import { parseJsonLines } from "./JsonLines";
import { JsonLinesRecorder } from "./JsonLinesRecorder";
import { MemoryRecorder } from "./MemoryRecorder";
import { runSim } from "./runSim";
import type { SimRecorder } from "./SimRecorder";

const NEW_WORKER: UUID = "dddd0000-0000-4000-8000-00000000000d";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "json-lines-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const lines = (path: string) => readFileSync(path, "utf8").split("\n").filter(Boolean);

describe("JsonLinesRecorder", () => {
  it("holds only the header after start and one more line per finished tick, readable mid-run", () => {
    const path = join(dir, "day.jsonl");
    const time = fakeTime();
    const seen: number[] = [];
    const probe: SimRecorder = { onTick: () => seen.push(lines(path).length) };
    const run = runLive({
      seed: 1729,
      recorders: [new JsonLinesRecorder(path), probe],
      timer: time.timer,
      now: time.now,
    });
    expect(lines(path)).toHaveLength(1);
    time.advance(3000);
    expect(seen).toEqual([2, 3, 4]); // each line is on disk before the next tick
    run.stop();
    expect(lines(path)).toHaveLength(4);
  });

  it("creates missing directories and replaces an existing file", () => {
    const path = join(dir, "a", "b", "day.jsonl");
    runSim({ seed: 1, ticks: 1, recorders: [new JsonLinesRecorder(path)] });
    expect(lines(path)).toHaveLength(2);
    runSim({ seed: 2, ticks: 2, recorders: [new JsonLinesRecorder(path)] });
    expect(lines(path)).toHaveLength(3);
    expect(parseJsonLines(readFileSync(path, "utf8")).seed).toBe(2);
  });

  it("reads back as the same frames and initial state as a memory recorder, with a worker join", () => {
    const path = join(dir, "day.jsonl");
    const memory = new MemoryRecorder();
    runSim({
      seed: 1729,
      ticks: 8,
      recorders: [memory, new JsonLinesRecorder(path)],
      inputs: (tick) => (tick === 3 ? [{ type: "worker_join", workerId: NEW_WORKER }] : []),
    });
    const recording = parseJsonLines(readFileSync(path, "utf8"));
    expect(recording.frames).toEqual(JSON.parse(JSON.stringify(memory.frames)));
    expect(recording.initialState).toEqual(JSON.parse(JSON.stringify(memory.initialState)));
    expect(recording.frames.some((f) => f.events.some((e) => e.type === "worker_join"))).toBe(true);
  });

  it("does not change the run when it cannot write", () => {
    const blocker = join(dir, "blocker");
    writeFileSync(blocker, "x");
    const errors: { recorderIndex: number; hook: string }[] = [];
    const withFailure = runSim({
      seed: 1729,
      ticks: 5,
      recorders: [new JsonLinesRecorder(join(blocker, "day.jsonl"))],
      onRecorderError: (_e, info) => errors.push(info),
    });
    expect(withFailure).toEqual(runSim({ seed: 1729, ticks: 5 }));
    expect(errors).toHaveLength(6); // onStart, then every tick retries
    expect(errors[0]).toEqual({ recorderIndex: 0, hook: "onStart" });
  });

  it("writes the header on a later hook when the first write failed", () => {
    const path = join(dir, "later", "day.jsonl");
    writeFileSync(join(dir, "later"), "x"); // a file where the directory should be
    const failures: string[] = [];
    const recorder = new JsonLinesRecorder(path);
    const flaky: SimRecorder = {
      onTick: (r) => {
        if (r.tick === 2) {
          rmSync(join(dir, "later")); // the problem goes away
        }
      },
    };
    runSim({
      seed: 1729,
      ticks: 4,
      recorders: [recorder, flaky],
      onRecorderError: (_e, info) => failures.push(info.hook),
    });
    expect(failures.length).toBeGreaterThan(0);
    expect(existsSync(path)).toBe(true);
    const text = readFileSync(path, "utf8");
    expect(JSON.parse(text.split("\n")[0]!).kind).toBe("header");
    expect(parseJsonLines(text).frames.map((f) => f.tick)).toEqual([3, 4]);
  });
});

describe("JsonLinesRecorder: continue mode", () => {
  const joinAt3 = (tick: number) =>
    tick === 3 ? ([{ type: "worker_join", workerId: NEW_WORKER }] as const) : [];

  function framesOf(path: string) {
    return parseJsonLines(readFileSync(path, "utf8")).frames.map((f) => f.tick);
  }

  it("keeps header and frames, drops a half-written line and appends without a second header", () => {
    const path = join(dir, "day.jsonl");
    // 5 ticks, then a crash in the middle of the sixth line
    runSim({ seed: 1729, ticks: 5, recorders: [new JsonLinesRecorder(path)] });
    appendFileSync(path, '{"kind":"frame","tick":6,"sta');
    const stateAfter5 = parseJsonLines(readFileSync(path, "utf8")).frames.at(-1)!.state;

    const time = fakeTime();
    const run = runLive({
      seed: 1729,
      initialState: stateAfter5,
      recorders: [new JsonLinesRecorder(path, { continue: true })],
      timer: time.timer,
      now: time.now,
    });
    time.advance(3000);
    run.stop();

    const text = readFileSync(path, "utf8");
    expect(text.split("\n").filter((l) => l.includes('"kind":"header"'))).toHaveLength(1);
    expect(text.endsWith("\n")).toBe(true);
    expect(framesOf(path)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("adds the missing newline when the last whole line had none", () => {
    const path = join(dir, "day.jsonl");
    runSim({ seed: 1, ticks: 2, recorders: [new JsonLinesRecorder(path)] });
    writeFileSync(path, readFileSync(path, "utf8").trimEnd()); // whole last line, no newline
    const stateAfter2 = parseJsonLines(readFileSync(path, "utf8")).frames.at(-1)!.state;

    const time = fakeTime();
    const run = runLive({
      seed: 1,
      initialState: stateAfter2,
      recorders: [new JsonLinesRecorder(path, { continue: true })],
      timer: time.timer,
      now: time.now,
    });
    time.advance(1000);
    run.stop();
    expect(framesOf(path)).toEqual([1, 2, 3]);
  });

  it("starts a new file when there is none, and replaces one without a valid header", () => {
    const missing = join(dir, "missing.jsonl");
    runSim({ seed: 1, ticks: 2, recorders: [new JsonLinesRecorder(missing, { continue: true })] });
    expect(framesOf(missing)).toEqual([1, 2]);

    const junk = join(dir, "junk.jsonl");
    writeFileSync(junk, "this is not a day\n");
    runSim({ seed: 1, ticks: 2, recorders: [new JsonLinesRecorder(junk, { continue: true })] });
    expect(framesOf(junk)).toEqual([1, 2]);
  });

  it("gives the same file as a run that was never interrupted", () => {
    const whole = join(dir, "whole.jsonl");
    runSim({ seed: 1729, ticks: 8, recorders: [new JsonLinesRecorder(whole)], inputs: joinAt3 as never });

    const resumed = join(dir, "resumed.jsonl");
    runSim({ seed: 1729, ticks: 5, recorders: [new JsonLinesRecorder(resumed)], inputs: joinAt3 as never });
    appendFileSync(resumed, '{"kind":"frame","tick":6,"state":{"seed"'); // the crash
    const stateAfter5 = parseJsonLines(readFileSync(resumed, "utf8")).frames.at(-1)!.state;

    const time = fakeTime();
    const run = runLive({
      seed: 1729,
      initialState: stateAfter5,
      recorders: [new JsonLinesRecorder(resumed, { continue: true })],
      inputs: joinAt3 as never,
      timer: time.timer,
      now: time.now,
    });
    time.advance(3000);
    run.stop();

    const a = parseJsonLines(readFileSync(whole, "utf8"));
    const b = parseJsonLines(readFileSync(resumed, "utf8"));
    expect(b.seed).toBe(a.seed);
    expect(b.initialState).toEqual(a.initialState);
    expect(b.frames).toEqual(a.frames);
  });

  it("does not replace the file when reading it fails", () => {
    const path = join(dir, "day.jsonl");
    runSim({ seed: 1, ticks: 3, recorders: [new JsonLinesRecorder(path)] });
    const before = readFileSync(path, "utf8");
    mkdirSync(join(dir, "adir"));
    // a directory where the file should be makes reading fail with something other than ENOENT
    const errors: string[] = [];
    runSim({
      seed: 1,
      ticks: 2,
      recorders: [new JsonLinesRecorder(join(dir, "adir"), { continue: true })],
      onRecorderError: (_e, info) => errors.push(info.hook),
    });
    expect(errors.length).toBeGreaterThan(0);
    expect(readFileSync(path, "utf8")).toBe(before); // an unrelated file is untouched too
  });
});
