import type { UUID } from "node:crypto";
import type { VisitorProblem } from "./visitorProblems";
import type { TaskKind } from "./taskKinds";

export type { TaskKind };

export type SimTask = {
  id: UUID;
  stallId?: UUID; // refill and polish are for a stall; decorating is for the square
  problem?: VisitorProblem; // a help task is for a visitor with this trouble
  type: TaskKind;
  assignee?: UUID; // set while a worker is on it; no separate "assigned" flag
  ticksToFinish: number;
};
