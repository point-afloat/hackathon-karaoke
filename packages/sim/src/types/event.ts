import type { UUID } from "node:crypto";

export type SimEvent = {
  id: UUID;
  random: number;
};
