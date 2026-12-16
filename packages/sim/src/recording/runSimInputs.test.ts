import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { InputQueue } from "../input/InputQueue";
import type { SimInput } from "../input/SimInput";
import { createInitialState, nextSimState } from "../loop";
import type { SimState } from "../types/simstate";
import { MemoryRecorder } from "./MemoryRecorder";
import { runSim } from "./runSim";
import type { SimRecorder } from "./SimRecorder";

const NEW_WORKER: UUID = "dddd0000-0000-4000-8000-00000000000d";
const join: SimInput = { type: "worker_join", workerId: NEW_WORKER };

describe("runSim inputs", () => {
  it("asks for the inputs of every tick once, with that tick's number", () => {
    const asked: number[] = [];
    runSim({
      seed: 1729,
      ticks: 3,
      inputs: (tick) => {
        asked.push(tick);
        return [];
      },
    });
    expect(asked).toEqual([1, 2, 3]);
  });

  it("applies an input pushed during tick 3 in tick 4 and in no other tick", () => {
    const queue = new InputQueue();
    const memory = new MemoryRecorder();
    const pusher: SimRecorder = {
      onTick(record) {
        if (record.tick === 3) queue.push(join);
      },
    };

    runSim({
      seed: 1729,
      ticks: 5,
      recorders: [memory, pusher],
      inputs: () => queue.drain(),
    });

    const joinTicks = memory.frames
      .filter((f) => f.events.some((e) => e.type === "worker_join"))
      .map((f) => f.tick);
    expect(joinTicks).toEqual([4]);
    // present from tick 4 on, absent before
    expect(memory.frames[2]!.state.Workers.map((w) => w.id)).not.toContain(NEW_WORKER);
    expect(memory.frames[3]!.state.Workers.map((w) => w.id)).toContain(NEW_WORKER);
    expect(memory.frames[4]!.state.Workers.map((w) => w.id)).toContain(NEW_WORKER);
    // and the queue was emptied by the runner
    expect(queue.drain()).toEqual([]);
  });

  it("behaves as before when no source is given", () => {
    const reference: SimState[] = [];
    let state = createInitialState(1729);
    for (let i = 0; i < 30; i++) {
      state = nextSimState(state).state;
      reference.push(state);
    }
    const seen: SimState[] = [];
    runSim({ seed: 1729, ticks: 30, recorders: [{ onTick: (r) => seen.push(r.next) }] });
    expect(seen).toEqual(reference);
  });

  it("lets a recorder see the join event in the frame of its tick", () => {
    const memory = new MemoryRecorder();
    runSim({
      seed: 1729,
      ticks: 3,
      recorders: [memory],
      inputs: (tick) => (tick === 2 ? [join] : []),
    });
    expect(memory.frames[1]!.events.at(-1)).toMatchObject({ type: "worker_join", workerId: NEW_WORKER });
    expect(memory.frames[0]!.events.some((e) => e.type === "worker_join")).toBe(false);
    expect(memory.frames[2]!.events.some((e) => e.type === "worker_join")).toBe(false);
  });

  it("gives every recorder the same records when there is input", () => {
    const a = new MemoryRecorder();
    const b = new MemoryRecorder();
    runSim({
      seed: 1729,
      ticks: 4,
      recorders: [a, b],
      inputs: (tick) => (tick === 2 ? [join] : []),
    });
    expect(b.frames).toEqual(a.frames);
  });
});
