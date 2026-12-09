import type { UUID } from "node:crypto";

type TaskType = "refill";

export type SimTask = {
  id: UUID;
  stallId?: UUID;
  type: TaskType;
  assignee?: UUID; // set while a worker is on it; no separate "assigned" flag
  ticksToFinish: number;
};
