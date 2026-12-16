import { describe, expect, it, vi } from "vitest";
import { createInitialState, nextSimState } from "../loop";
import type { SimState } from "../types/simstate";
import type { TickRecord } from "../types/TickRecord";
import { runSim } from "./runSim";
import { SCHEMA_VERSION, type RunMeta, type SimRecorder } from "./SimRecorder";

// Fake recorder that appends what it was told to a shared log.
function fakeRecorder(name: string, log: string[]) {
  const seen: { meta?: RunMeta; initial?: SimState; records: TickRecord[] } = {
    records: [],
  };
  const recorder: SimRecorder = {
    onStart(meta, initial) {
      seen.meta = meta;
      seen.initial = initial;
      log.push(`${name}:start`);
    },
    onTick(record) {
      seen.records.push(record);
      log.push(`${name}:tick${record.tick}`);
    },
    onEnd() {
      log.push(`${name}:end`);
    },
  };
  return { recorder, seen };
}

describe("runSim", () => {
  it("tells every recorder about start, each tick in order, and end", () => {
    const log: string[] = [];
    const a = fakeRecorder("a", log);
    const b = fakeRecorder("b", log);

    const final = runSim({ seed: 1729, ticks: 3, recorders: [a.recorder, b.recorder] });

    expect(log).toEqual([
      "a:start", "b:start",
      "a:tick1", "b:tick1",
      "a:tick2", "b:tick2",
      "a:tick3", "b:tick3",
      "a:end", "b:end",
    ]);
    expect(a.seen.meta).toEqual({ seed: 1729, schemaVersion: SCHEMA_VERSION });
    expect(a.seen.initial).toEqual(createInitialState(1729));
    expect(a.seen.records.map((r) => r.tick)).toEqual([1, 2, 3]);
    // both recorders received the very same records
    expect(b.seen.records).toEqual(a.seen.records);
    expect(a.seen.records.at(-1)!.next).toBe(final);
  });

  it("runs without recorders", () => {
    expect(runSim({ seed: 1729, ticks: 3 }).tick).toBe(3);
  });

  it("reports a throwing recorder and keeps going", () => {
    const log: string[] = [];
    const good = fakeRecorder("good", log);
    const errors: { error: unknown; recorderIndex: number; hook: string }[] = [];
    const boom = new Error("boom");
    const bad: SimRecorder = {
      onTick() {
        throw boom;
      },
    };

    const final = runSim({
      seed: 1729,
      ticks: 3,
      recorders: [bad, good.recorder],
      onRecorderError: (error, info) => errors.push({ error, ...info }),
    });

    // reported once per tick, naming the recorder and the hook
    expect(errors).toEqual([
      { error: boom, recorderIndex: 0, hook: "onTick" },
      { error: boom, recorderIndex: 0, hook: "onTick" },
      { error: boom, recorderIndex: 0, hook: "onTick" },
    ]);
    // the other recorder still got every record, and all ticks ran
    expect(good.seen.records.map((r) => r.tick)).toEqual([1, 2, 3]);
    expect(final.tick).toBe(3);
    expect(log.at(-1)).toBe("good:end");
  });

  it("also isolates failures in onStart and onEnd", () => {
    const log: string[] = [];
    const good = fakeRecorder("good", log);
    const hooks: string[] = [];
    const bad: SimRecorder = {
      onStart() {
        throw new Error("start");
      },
      onEnd() {
        throw new Error("end");
      },
    };

    runSim({
      seed: 1729,
      ticks: 2,
      recorders: [bad, good.recorder],
      onRecorderError: (_e, info) => hooks.push(info.hook),
    });

    expect(hooks).toEqual(["onStart", "onEnd"]);
    expect(log[0]).toBe("good:start");
    expect(log.at(-1)).toBe("good:end");
  });

  it("does not stop the run when the error handler itself throws", () => {
    const bad: SimRecorder = {
      onTick() {
        throw new Error("boom");
      },
    };
    const final = runSim({
      seed: 1729,
      ticks: 3,
      recorders: [bad],
      onRecorderError: () => {
        throw new Error("handler broke");
      },
    });
    expect(final.tick).toBe(3);
  });

  it("reports to console.error by default, naming the recorder index", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const bad: SimRecorder = {
        onTick() {
          throw new Error("boom");
        },
      };
      runSim({ seed: 1729, ticks: 1, recorders: [fakeRecorder("x", []).recorder, bad] });
      expect(spy).toHaveBeenCalledTimes(1);
      expect(String(spy.mock.calls[0]![0])).toContain("Recorder 1 failed in onTick");
    } finally {
      spy.mockRestore();
    }
  });

  it("produces the same states with zero recorders and with a recorder", () => {
    // reference run: no recorders, plain loop
    const reference: SimState[] = [];
    let state = createInitialState(1729);
    for (let i = 0; i < 50; i++) {
      state = nextSimState(state).state;
      reference.push(state);
    }

    const recorded: SimState[] = [];
    const recorder: SimRecorder = { onTick: (r) => recorded.push(r.next) };
    const withRecorder = runSim({ seed: 1729, ticks: 50, recorders: [recorder] });
    const withoutRecorder = runSim({ seed: 1729, ticks: 50 });

    expect(recorded).toEqual(reference);
    expect(withRecorder).toEqual(withoutRecorder);
    expect(withoutRecorder).toEqual(reference.at(-1));
  });
});

