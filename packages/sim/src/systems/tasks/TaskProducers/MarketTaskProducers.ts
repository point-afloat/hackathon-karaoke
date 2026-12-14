import { createId } from "../../../rng";
import type { SimContext } from "../../../types/SimContext";
import type { SimTask } from "../../../types/simtask";
import { VISITOR_PROBLEMS } from "../../../types/visitorProblems";
import { DECORATE_CHANCE, HELP_CHANCE_PER_VISITOR, MAX_OPEN_HELP, POLISH_CHANCE, TASK_KINDS } from "../../../types/taskKinds";
import type { TaskProducer } from "./TaskProducer";

// Each producer draws its chance first and the id only when it hits.

// A stall without an open polish task sometimes wants a polish.
export class PolishTaskProducer implements TaskProducer {
  produceTasks({ rng, state }: SimContext): SimTask[] {
    const tasks: SimTask[] = [];
    for (const stall of state.Stalls) {
      if (state.SimTasks.some((t) => t.type === "polish_stall" && t.stallId === stall.id)) continue;
      if (rng() >= POLISH_CHANCE) continue;
      tasks.push({ id: createId(rng), type: "polish_stall", stallId: stall.id, ticksToFinish: TASK_KINDS.polish_stall.ticks });
    }
    return tasks;
  }
}

// The square sometimes wants decorating; one decorate task is open at a time.
export class DecorateTaskProducer implements TaskProducer {
  produceTasks({ rng, state }: SimContext): SimTask[] {
    if (state.SimTasks.some((t) => t.type === "decorate_square")) return [];
    if (rng() >= DECORATE_CHANCE) return [];
    return [{ id: createId(rng), type: "decorate_square", ticksToFinish: TASK_KINDS.decorate_square.ticks }];
  }
}

// A visitor sometimes needs a helping hand: the more visitors, the more often. The chance is drawn
// first; only on a hit, and below MAX_OPEN_HELP, is a problem picked that no open help task has.
export class VisitorHelpTaskProducer implements TaskProducer {
  produceTasks({ rng, state }: SimContext): SimTask[] {
    if (rng() >= state.visitors * HELP_CHANCE_PER_VISITOR) return [];
    const open = state.SimTasks.filter((t) => t.type === "help_visitor");
    if (open.length >= MAX_OPEN_HELP) return [];
    const free = VISITOR_PROBLEMS.filter((p) => !open.some((t) => t.problem === p));
    const problem = free[Math.floor(rng() * free.length)];
    if (!problem) return [];
    return [{ id: createId(rng), type: "help_visitor", problem, ticksToFinish: TASK_KINDS.help_visitor.ticks }];
  }
}
