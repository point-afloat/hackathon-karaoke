import type { SimState } from "./simstate";
import type { Stall } from "./stall";

export type SimContext = {
  tick: number;
  rng: () => number;
  state: SimState;
}
