import type { SimState } from "../types/simstate";
import type { Frame } from "./MemoryRecorder";
import type { RunMeta } from "./SimRecorder";

// What is stored for a finished run: the frames the recorder seam delivers,
// plus what is needed to read them (version, seed) and to start from the beginning.
export type Recording = {
  schemaVersion: number;
  seed: number;
  initialState: SimState;
  frames: Frame[];
};

export function serializeRecording(
  meta: RunMeta,
  initialState: SimState,
  frames: Frame[],
): string {
  const recording: Recording = {
    schemaVersion: meta.schemaVersion,
    seed: meta.seed,
    initialState,
    frames,
  };
  return JSON.stringify(recording);
}
