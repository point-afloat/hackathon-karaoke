import type { SimContext } from "../../types/SimContext";
import type { SimTask } from "../../types/simtask";
import type { WorkerElf } from "../../types/Worker";

export class WorkerSystem {
  // Counts down every assigned task. Finished tasks leave the list and are
  // returned separately, so other systems can apply their effects.
  completeWork(tasks: SimTask[]): { running: SimTask[]; finished: SimTask[] } {
    const progressed = tasks.map((task) =>
      task.assignee ? { ...task, ticksToFinish: task.ticksToFinish - 1 } : task,
    );

    return {
      running: progressed.filter((t) => !t.assignee || t.ticksToFinish > 0),
      finished: progressed.filter((t) => t.assignee && t.ticksToFinish <= 0),
    };
  }

  // A worker is idle when no task names them as assignee.
  assignWork(workers: WorkerElf[], tasks: SimTask[]): SimTask[] {
    const busy = new Set(
      tasks.flatMap((t) => (t.assignee ? [t.assignee] : [])),
    );
    const idleWorkers = workers.filter((w) => !busy.has(w.id));
    const openTasks = tasks.filter((t) => !t.assignee);

    // pair the nth idle worker with the nth open task
    const assigneeByTaskId = new Map(
      idleWorkers.flatMap((worker, i) => {
        const task = openTasks[i];
        return task ? [[task.id, worker.id] as const] : [];
      }),
    );

    return tasks.map((task) => {
      const assignee = assigneeByTaskId.get(task.id);
      return assignee ? { ...task, assignee } : task;
    });
  }

  makeWork(ctx: SimContext): { tasks: SimTask[]; finished: SimTask[] } {
    const { running, finished } = this.completeWork(ctx.state.SimTasks);
    const tasks = this.assignWork(ctx.state.Workers, running);
    return { tasks, finished };
  }
}
