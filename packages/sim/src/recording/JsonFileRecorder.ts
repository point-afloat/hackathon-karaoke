import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { SimState } from "../types/simstate";
import type { TickRecord } from "../types/TickRecord";
import { MemoryRecorder } from "./MemoryRecorder";
import { serializeRecording } from "./Recording";
import type { RunMeta, SimRecorder } from "./SimRecorder";

// Writes the whole run as one JSON file when the run ends. Nothing is written
// before that. A write error is thrown out of onEnd, where runSim reports it
// without stopping the run.
export class JsonFileRecorder implements SimRecorder {
  private readonly memory = new MemoryRecorder();

  constructor(private readonly path: string) {}

  onStart(meta: RunMeta, initialState: SimState): void {
    this.memory.onStart(meta, initialState);
  }

  onTick(record: TickRecord): void {
    this.memory.onTick(record);
  }

  onEnd(): void {
    const { meta, initialState, frames } = this.memory;
    if (!meta || !initialState) throw new Error("JsonFileRecorder: the run never started");
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, serializeRecording(meta, initialState, frames));
  }
}
