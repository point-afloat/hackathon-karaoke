import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { InputQueue } from "../input/InputQueue";
import type { SimInput } from "../input/SimInput";
import { createInitialState } from "../loop";
import { MemoryRecorder } from "../recording/MemoryRecorder";
import { runSim } from "../recording/runSim";
import type { SimRecorder } from "../recording/SimRecorder";
import type { TickRecord } from "../types/TickRecord";
import { fakeTime } from "./fakeTime";
import { runLive } from "./runLive";

const NEW_WORKER: UUID = "dddd0000-0000-4000-8000-00000000000d";
const join: SimInput = { type: "worker_join", workerId: NEW_WORKER };

function recorderLog() {
  const log: string[] = [];
  const records: TickRecord[] = [];
  const recorder: SimRecorder = {
    onStart: () => log.push("start"),
    onTick: (r) => {
      log.push(`tick ${r.tick}`);
      records.push(r);
    },
    onEnd: () => log.push("end"),
  };
  return { log, records, recorder };
}

describe("runLive: ticks on a timer", () => {
  it("runs one tick per interval, the first one interval after the start", () => {
    const time = fakeTime();
    const { log, recorder } = recorderLog();
    runLive({ seed: 1729, recorders: [recorder], timer: time.timer, now: time.now });

    expect(log).toEqual(["start"]);
    time.advance(999);
    expect(log).toEqual(["start"]);
    time.advance(2501); // 3500 ms in total
    expect(log).toEqual(["start", "tick 1", "tick 2", "tick 3"]);
  });

  it("uses an interval from the options", () => {
    const time = fakeTime();
    const { records, recorder } = recorderLog();
    runLive({ seed: 1, tickIntervalMs: 250, recorders: [recorder], timer: time.timer, now: time.now });
    time.advance(1000);
    expect(records.map((r) => r.tick)).toEqual([1, 2, 3, 4]);
  });

  it("reports tick 0 and the initial state before the first tick, then the latest tick", () => {
    const time = fakeTime();
    const { records, recorder } = recorderLog();
    const run = runLive({ seed: 1729, recorders: [recorder], timer: time.timer, now: time.now });

    expect(run.tick()).toBe(0);
    expect(run.state()).toEqual(createInitialState(1729));

    time.advance(7000);
    expect(run.tick()).toBe(7);
    expect(run.state()).toBe(records[6]!.next);
  });
});

describe("runLive: stop", () => {
  it("runs no tick after stop, and ends every recorder once even if stopped twice", () => {
    const time = fakeTime();
    const a = recorderLog();
    const b = recorderLog();
    const run = runLive({ seed: 1, recorders: [a.recorder, b.recorder], timer: time.timer, now: time.now });
    time.advance(3000);
    run.stop();
    run.stop();
    time.advance(10_000);

    expect(a.log).toEqual(["start", "tick 1", "tick 2", "tick 3", "end"]);
    expect(b.log).toEqual(a.log);
    expect(time.pending()).toBe(0);
  });

  it("can be stopped before the first tick", () => {
    const time = fakeTime();
    const { log, recorder } = recorderLog();
    const run = runLive({ seed: 1, recorders: [recorder], timer: time.timer, now: time.now });
    run.stop();
    time.advance(5000);
    expect(log).toEqual(["start", "end"]);
  });

  it("lets the running tick finish when stopped from a recorder, then ends once", () => {
    const time = fakeTime();
    const { log, recorder } = recorderLog();
    const stopper: SimRecorder = {
      onTick: (r) => {
        if (r.tick === 2) run.stop();
      },
    };
    const run = runLive({ seed: 1, recorders: [recorder, stopper], timer: time.timer, now: time.now });
    time.advance(10_000);

    expect(log).toEqual(["start", "tick 1", "tick 2", "end"]);
    expect(time.pending()).toBe(0);
  });
});

describe("runLive: timing", () => {
  it("schedules the next tick after the interval minus what the tick took", () => {
    const time = fakeTime();
    const slow: SimRecorder = { onTick: () => time.elapse(300) };
    runLive({ seed: 1, recorders: [slow], timer: time.timer, now: time.now });
    time.advance(1000); // first tick runs and takes 300 ms
    expect(time.delays).toEqual([1000, 700]);
  });

  it("schedules the next tick at once when a tick took longer than the interval, and never overlaps", () => {
    const time = fakeTime();
    let running = 0;
    let maxRunning = 0;
    const slow: SimRecorder = {
      onTick: () => {
        running++;
        maxRunning = Math.max(maxRunning, running);
        time.elapse(2500);
        running--;
      },
    };
    runLive({ seed: 1, recorders: [slow], timer: time.timer, now: time.now });
    time.advance(1000);
    expect(time.delays).toEqual([1000, 0]);
    expect(maxRunning).toBe(1);
  });

  it("runs exactly one tick for a timer that fires 10 seconds late, with no burst", () => {
    const time = fakeTime();
    const { records, recorder } = recorderLog();
    runLive({ seed: 1, recorders: [recorder], timer: time.timer, now: time.now });
    time.advance(3000); // ticks 1 to 3, tick 4 is due at 4000

    time.elapse(10_000); // the process stalls; now is 13000
    time.advance(0);
    expect(records.map((r) => r.tick)).toEqual([1, 2, 3, 4]); // one tick, not ten
    expect(time.delays.at(-1)).toBe(1000); // next one a full interval after the late one

    time.advance(999);
    expect(records).toHaveLength(4);
    time.advance(1);
    expect(records).toHaveLength(5);
  });
});

describe("runLive: inputs and errors", () => {
  it("asks the source for every tick with that tick's number", () => {
    const time = fakeTime();
    const asked: number[] = [];
    runLive({
      seed: 1,
      inputs: (tick) => {
        asked.push(tick);
        return [];
      },
      timer: time.timer,
      now: time.now,
    });
    time.advance(3000);
    expect(asked).toEqual([1, 2, 3]);
  });

  it("applies an input pushed between tick 2 and tick 3 in tick 3 only", () => {
    const time = fakeTime();
    const queue = new InputQueue();
    const memory = new MemoryRecorder();
    const pusher: SimRecorder = {
      onTick: (r) => {
        if (r.tick === 2) queue.push(join);
      },
    };
    runLive({
      seed: 1729,
      recorders: [memory, pusher],
      inputs: () => queue.drain(),
      timer: time.timer,
      now: time.now,
    });
    time.advance(5000);

    const joinTicks = memory.frames
      .filter((f) => f.events.some((e) => e.type === "worker_join"))
      .map((f) => f.tick);
    expect(joinTicks).toEqual([3]);
  });

  it("runs a tick without inputs when the source throws, reports it, and carries on", () => {
    const time = fakeTime();
    const { records, recorder } = recorderLog();
    const errors: string[] = [];
    runLive({
      seed: 1729,
      recorders: [recorder],
      inputs: (tick) => {
        if (tick === 5) throw new Error("bad source");
        return [];
      },
      onError: (_e, info) => errors.push(info.where),
      timer: time.timer,
      now: time.now,
    });
    time.advance(8000);
    expect(records.map((r) => r.tick)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(errors).toEqual(["inputs"]);
  });

  it("does not let a throwing recorder stop the others or the run", () => {
    const time = fakeTime();
    const { records, recorder } = recorderLog();
    const errors: { recorderIndex: number; hook: string }[] = [];
    const broken: SimRecorder = {
      onTick: () => {
        throw new Error("broken");
      },
    };
    runLive({
      seed: 1,
      recorders: [broken, recorder],
      onRecorderError: (_e, info) => errors.push(info),
      timer: time.timer,
      now: time.now,
    });
    time.advance(3000);
    expect(records).toHaveLength(3);
    expect(errors).toHaveLength(3);
    expect(errors[0]).toEqual({ recorderIndex: 0, hook: "onTick" });
  });

  it("stops the run and ends the recorders once when a tick throws", () => {
    const time = fakeTime();
    const { log, recorder } = recorderLog();
    const errors: string[] = [];
    runLive({
      seed: 1,
      recorders: [recorder],
      // an input of an unknown kind makes the tick itself throw
      inputs: (tick) => (tick === 2 ? ([{ type: "bogus" }] as unknown as SimInput[]) : []),
      onError: (_e, info) => errors.push(info.where),
      timer: time.timer,
      now: time.now,
    });
    time.advance(10_000);
    expect(log).toEqual(["start", "tick 1", "end"]);
    expect(errors).toEqual(["tick"]);
    expect(time.pending()).toBe(0);
  });
});

describe("runLive: matches a batch run", () => {
  it("ends in the same state as runSim for the same seed and inputs", () => {
    const time = fakeTime();
    const inputs = (tick: number): SimInput[] => (tick === 3 ? [join] : []);
    const live = runLive({ seed: 1729, inputs, timer: time.timer, now: time.now });
    time.advance(10_000);
    const batch = runSim({ seed: 1729, ticks: 10, inputs });
    expect(live.state()).toEqual(batch);
  });

  it("works with the default real timers", async () => {
    const memory = new MemoryRecorder();
    const done = new Promise<void>((resolve) => {
      const run = runLive({
        seed: 1,
        tickIntervalMs: 5,
        recorders: [
          memory,
          {
            onTick: (r) => {
              if (r.tick === 3) run.stop();
            },
            onEnd: () => resolve(),
          },
        ],
      });
    });
    await done;
    expect(memory.frames.map((f) => f.tick)).toEqual([1, 2, 3]);
  });
});

describe("runLive: starting from a state", () => {
  const inputs = (tick: number): SimInput[] => (tick === 3 ? [join] : []);

  it("numbers its ticks after the state's and ends where a batch run of the same length does", () => {
    // the state a batch run had after 5 ticks
    const memory = new MemoryRecorder();
    runSim({ seed: 1729, ticks: 5, recorders: [memory], inputs });
    const stateAfter5 = memory.frames.at(-1)!.state;

    const time = fakeTime();
    const { records, recorder } = recorderLog();
    const live = runLive({
      seed: 1729,
      initialState: stateAfter5,
      recorders: [recorder],
      inputs,
      timer: time.timer,
      now: time.now,
    });
    time.advance(3000);

    expect(records.map((r) => r.tick)).toEqual([6, 7, 8]);
    expect(live.state()).toEqual(runSim({ seed: 1729, ticks: 8, inputs }));
  });

  it("tells the recorders the given state and its seed, and reports its tick before the first tick", () => {
    const memory = new MemoryRecorder();
    runSim({ seed: 77, ticks: 4, recorders: [memory] });
    const stateAfter4 = memory.frames.at(-1)!.state;

    const time = fakeTime();
    const started = new MemoryRecorder();
    const live = runLive({
      seed: 1, // ignored for the state: the state's own seed is used
      initialState: stateAfter4,
      recorders: [started],
      timer: time.timer,
      now: time.now,
    });
    expect(started.meta?.seed).toBe(77);
    expect(started.initialState).toBe(stateAfter4);
    expect(live.tick()).toBe(4);
    live.stop();
  });

  it("is unchanged without the option", () => {
    const time = fakeTime();
    const { recorder, records } = recorderLog();
    runLive({ seed: 1729, recorders: [recorder], timer: time.timer, now: time.now });
    time.advance(2000);
    expect(records.map((r) => r.tick)).toEqual([1, 2]);
  });
});

