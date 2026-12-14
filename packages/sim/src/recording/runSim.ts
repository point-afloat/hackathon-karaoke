import { createInitialState, nextSimState } from "../loop";
import type { SimInput } from "../input/SimInput";
import type { SimState } from "../types/simstate";
import {
  type RecorderErrorHandler,
  type RecorderHook,
  logRecorderError,
  notifyRecorders,
} from "./notifyRecorders";
import { SCHEMA_VERSION, type SimRecorder } from "./SimRecorder";

export type { RecorderErrorHandler, RecorderHook };

export type RunSimOptions = {
  seed: number;
  ticks: number;
  recorders?: SimRecorder[];
  // Called once at the start of every tick with the number that tick will have
  // (the first call gets 1). What it returns is handed to that tick. Use
  // `() => queue.drain()` to feed an InputQueue.
  inputs?: (tick: number) => SimInput[];
  // Called when a recorder throws. Defaults to console.error.
  onRecorderError?: RecorderErrorHandler;
};

// Runs the sim for `ticks` ticks and hands every tick record to the recorders.
// A recorder that throws is reported and skipped for that call; the run and the
// other recorders carry on. Returns the final state.
export function runSim({
  seed,
  ticks,
  recorders = [],
  inputs,
  onRecorderError = logRecorderError,
}: RunSimOptions): SimState {
  const notify = (hook: RecorderHook, call: (recorder: SimRecorder) => void) =>
    notifyRecorders(recorders, onRecorderError, hook, call);

  let state = createInitialState(seed);
  const meta = { seed, schemaVersion: SCHEMA_VERSION };

  notify("onStart", (r) => r.onStart?.(meta, state));

  for (let i = 0; i < ticks; i++) {
    const result = nextSimState(state, inputs ? inputs(state.tick + 1) : []);
    state = result.state;
    notify("onTick", (r) => r.onTick?.(result.record));
  }

  notify("onEnd", (r) => r.onEnd?.());

  return state;
}
