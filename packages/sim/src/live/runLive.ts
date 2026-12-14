import type { SimInput } from "../input/SimInput";
import { createInitialState, nextSimState } from "../loop";
import type { MarketRules } from "../types/market";
import {
  type RecorderErrorHandler,
  type RecorderHook,
  logRecorderError,
  notifyRecorders,
} from "../recording/notifyRecorders";
import { SCHEMA_VERSION, type SimRecorder } from "../recording/SimRecorder";
import type { SimState } from "../types/simstate";

export const DEFAULT_TICK_INTERVAL_MS = 1000;

export type LiveTimer = {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
};

export type LiveErrorHandler = (error: unknown, info: { where: "tick" | "inputs" }) => void;

export type RunLiveOptions = {
  seed: number;
  // Start from this state instead of the initial state of the seed (to continue a
  // day). The run's seed in the recorders' metadata is then the state's seed.
  initialState?: SimState;
  tickIntervalMs?: number;
  recorders?: SimRecorder[];
  // Same contract as runSim: called once at the start of every tick with the
  // number that tick will have.
  inputs?: (tick: number) => SimInput[];
  // How the market opens its stalls (thresholds of team activity); the defaults when left out.
  rules?: MarketRules;
  onRecorderError?: RecorderErrorHandler;
  // Failures of the input source (the tick runs without inputs) and of the tick
  // itself (the run stops). Defaults to console.error.
  onError?: LiveErrorHandler;
  // Injectable for tests; default to setTimeout, clearTimeout and Date.now.
  timer?: LiveTimer;
  now?: () => number;
};

export type LiveRun = {
  stop(): void;
  // The state after the latest finished tick (the initial state before tick 1).
  state(): SimState;
  tick(): number;
};

const realTimer: LiveTimer = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

const logError: LiveErrorHandler = (error, { where }) => {
  console.error(`Live run failed in ${where}:`, error);
};

// Runs the sim in real time: one tick per interval, one at a time. A late or slow
// tick is not made up for: the next tick is scheduled the interval minus the time
// the tick took (never negative) after it, so nothing piles up.
export function runLive({
  seed,
  initialState,
  tickIntervalMs = DEFAULT_TICK_INTERVAL_MS,
  recorders = [],
  inputs,
  rules,
  onRecorderError = logRecorderError,
  onError = logError,
  timer = realTimer,
  now = Date.now,
}: RunLiveOptions): LiveRun {
  const notify = (hook: RecorderHook, call: (recorder: SimRecorder) => void) =>
    notifyRecorders(recorders, onRecorderError, hook, call);

  const report: LiveErrorHandler = (error, info) => {
    try {
      onError(error, info);
    } catch {
      // a broken error handler must not stop the run
    }
  };

  let state = initialState ?? createInitialState(seed);
  let handle: unknown;
  let inTick = false;
  let stopRequested = false;
  let ended = false;

  const finish = (): void => {
    if (ended) return;
    ended = true;
    if (handle !== undefined) timer.clear(handle);
    handle = undefined;
    notify("onEnd", (r) => r.onEnd?.());
  };

  const schedule = (delayMs: number): void => {
    handle = timer.set(runTick, delayMs);
  };

  function runTick(): void {
    handle = undefined;
    if (ended || stopRequested) return;

    const startedAt = now();
    inTick = true;
    try {
      let tickInputs: SimInput[] = [];
      if (inputs) {
        try {
          tickInputs = inputs(state.tick + 1);
        } catch (error) {
          report(error, { where: "inputs" });
        }
      }
      const result = nextSimState(state, tickInputs, rules);
      state = result.state;
      notify("onTick", (r) => r.onTick?.(result.record));
    } catch (error) {
      inTick = false;
      report(error, { where: "tick" });
      finish();
      return;
    }
    inTick = false;

    if (stopRequested) {
      finish();
      return;
    }
    schedule(Math.max(0, tickIntervalMs - (now() - startedAt)));
  }

  notify("onStart", (r) => r.onStart?.({ seed: state.seed, schemaVersion: SCHEMA_VERSION }, state));
  schedule(tickIntervalMs);

  return {
    stop() {
      if (ended) return;
      if (inTick) {
        stopRequested = true; // the running tick finishes, then the run ends
        return;
      }
      finish();
    },
    state: () => state,
    tick: () => state.tick,
  };
}
