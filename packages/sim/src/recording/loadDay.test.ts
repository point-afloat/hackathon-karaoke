import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseJsonLinesPrefix, serializeFrame, serializeHeader } from "./JsonLines";
import { loadDay } from "./loadDay";
import { MemoryRecorder } from "./MemoryRecorder";
import { runSim } from "./runSim";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "load-day-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function lines() {
  const memory = new MemoryRecorder();
  runSim({ seed: 1729, ticks: 3, recorders: [memory] });
  return {
    header: serializeHeader(memory.meta!, memory.initialState!),
    frames: memory.frames.map(serializeFrame),
  };
}

describe("parseJsonLinesPrefix", () => {
  it("ends the valid part after the last complete line", () => {
    const { header, frames } = lines();
    const text = [header, ...frames].join("\n") + "\n";
    expect(parseJsonLinesPrefix(text).validLength).toBe(text.length);
  });

  it("leaves out a half-written last line", () => {
    const { header, frames } = lines();
    const good = [header, frames[0]!, frames[1]!].join("\n") + "\n";
    const text = good + frames[2]!.slice(0, 30);
    const result = parseJsonLinesPrefix(text);
    expect(result.validLength).toBe(good.length);
    expect(result.recording.frames).toHaveLength(2);
  });

  it("counts a whole last line that has no newline, ending at the line", () => {
    const { header, frames } = lines();
    const text = [header, frames[0]!].join("\n");
    expect(parseJsonLinesPrefix(text).validLength).toBe(text.length);
  });
});

describe("loadDay", () => {
  it("gives the recording, the valid bytes and whether the valid part ends with a newline", () => {
    const { header, frames } = lines();
    const path = join(dir, "day.jsonl");
    writeFileSync(path, [header, ...frames].join("\n") + "\n");
    const day = loadDay(path)!;
    expect(day.recording.frames).toHaveLength(3);
    expect(day.terminated).toBe(true);
    expect(day.validBytes).toBe(Buffer.byteLength([header, ...frames].join("\n") + "\n"));
  });

  it("excludes a half-written last line from the valid bytes", () => {
    const { header, frames } = lines();
    const path = join(dir, "day.jsonl");
    const good = [header, frames[0]!].join("\n") + "\n";
    writeFileSync(path, good + frames[1]!.slice(0, 25));
    expect(loadDay(path)!.validBytes).toBe(Buffer.byteLength(good));
  });

  it("reports a whole last line without a newline as not terminated", () => {
    const { header, frames } = lines();
    const path = join(dir, "day.jsonl");
    writeFileSync(path, [header, frames[0]!].join("\n"));
    expect(loadDay(path)!.terminated).toBe(false);
  });

  it("counts multi-byte characters in bytes, not characters", () => {
    const { header } = lines();
    const path = join(dir, "day.jsonl");
    const frame = JSON.stringify({ kind: "frame", tick: 1, note: "äöü€" });
    const good = [header, frame].join("\n") + "\n";
    writeFileSync(path, good + '{"kind":"frame","tick":2,"note":"ä');
    const day = loadDay(path)!;
    expect(day.validBytes).toBe(Buffer.byteLength(good));
    expect(day.validBytes).toBeGreaterThan(good.length);
  });

  it("gives nothing for a missing file, an empty file, a file starting with a frame and a bad middle line", () => {
    const { header, frames } = lines();
    expect(loadDay(join(dir, "nope.jsonl"))).toBeUndefined();

    const empty = join(dir, "empty.jsonl");
    writeFileSync(empty, "");
    expect(loadDay(empty)).toBeUndefined();

    const noHeader = join(dir, "noheader.jsonl");
    writeFileSync(noHeader, frames.join("\n") + "\n");
    expect(loadDay(noHeader)).toBeUndefined();

    const damaged = join(dir, "damaged.jsonl");
    writeFileSync(damaged, [header, "{oops", frames[1]!].join("\n") + "\n");
    expect(loadDay(damaged)).toBeUndefined();
  });
});
