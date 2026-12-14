import type { SimState } from "../types/simstate";
import type { TickRecord } from "../types/TickRecord";

// Bump when TickRecord changes in a way readers of stored logs must know about.
export const SCHEMA_VERSION = 1;

export type RunMeta = {
  seed: number;
  schemaVersion: number;
};

// A recorder implements only the hooks it needs.
export interface SimRecorder {
  onStart?(meta: RunMeta, initialState: SimState): void;
  onTick?(record: TickRecord): void;
  onEnd?(): void;
}
