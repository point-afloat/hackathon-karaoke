import type { SimState } from "../types/simstate";
import type { TickRecord } from "../types/TickRecord";
import { type Frame, toFrame } from "./Frame";
import type { RunMeta, SimRecorder } from "./SimRecorder";

export type { Frame };

// Keeps the whole run in memory. Frames hold references, not copies: states are
// never mutated, so this is safe and cheap.
export class MemoryRecorder implements SimRecorder {
  meta: RunMeta | undefined;
  initialState: SimState | undefined;
  frames: Frame[] = [];

  onStart(meta: RunMeta, initialState: SimState): void {
    this.meta = meta;
    this.initialState = initialState;
    this.frames = [];
  }

  onTick(record: TickRecord): void {
    this.frames.push(toFrame(record));
  }
}
