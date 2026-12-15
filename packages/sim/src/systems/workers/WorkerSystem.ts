import type { UUID } from "node:crypto";
import type { SimContext } from "../../types/SimContext";
import type { SimTask } from "../../types/simtask";
import { levelFor } from "../../types/level";
import { STAMINA_MAX, STAMINA_REGEN, TASK_KINDS } from "../../types/taskKinds";
import type { WorkerElf } from "../../types/Worker";

export type LevelUp = { workerId: UUID; level: number };

export class WorkerSystem {
  // Counts down every assigned task. Finished tasks leave the list and are
  // returned separately, so other systems can apply their effects.
  // A worker with a treat that is still active counts double.
  completeWork(
    tasks: SimTask[],
    workers: WorkerElf[] = [],
    tick = 0,
  ): { running: SimTask[]; finished: SimTask[] } {
    const treated = new Set(
      workers.filter((w) => (w.treatUntilTick ?? 0) > tick).map((w) => w.id),
    );
    // a sluggish elf (the trade-off of a boost) gets only a part of a tick's work done; with a treat as well the two cancel
    const slowed = new Map(workers.filter((w) => (w.sluggishUntilTick ?? 0) > tick).map((w) => [w.id, w.sluggishFactor ?? 0.5]));
    const progressed = tasks.map((task) =>
      task.assignee
        ? { ...task, ticksToFinish: task.ticksToFinish - (treated.has(task.assignee) ? 2 : 1) * (slowed.get(task.assignee) ?? 1) }
        : task,
    );

    return {
      running: progressed.filter((t) => !t.assignee || t.ticksToFinish > 0),
      finished: progressed.filter((t) => t.assignee && t.ticksToFinish <= 0),
    };
  }

  // Workers that were released leave once no running task names them any more:
  // an idle one at once, a busy one in the tick its task finishes.
  removeLeavers(workers: WorkerElf[], runningTasks: SimTask[]): WorkerElf[] {
    const busy = this.busyWorkerIds(runningTasks);
    return workers.filter((w) => !w.releasing || busy.has(w.id));
  }

  // A worker is busy when some task names them as assignee.
  private busyWorkerIds(tasks: SimTask[]): Set<string> {
    return new Set(tasks.flatMap((t) => (t.assignee ? [t.assignee] : [])));
  }

  // A worker takes a task only with at least as much stamina as the task's effort.
  private canAfford(worker: WorkerElf, task: SimTask): boolean {
    return (worker.stamina ?? STAMINA_MAX) >= TASK_KINDS[task.type].effort;
  }

  // Workers without a task regain stamina, twice as fast with a treat, up to the maximum.
  // Workers at work, and workers already at the maximum, are returned as they are.
  regenerate(workers: WorkerElf[], tasks: SimTask[], tick: number): WorkerElf[] {
    const busy = this.busyWorkerIds(tasks);
    return workers.map((w) => {
      const stamina = w.stamina ?? STAMINA_MAX;
      if (busy.has(w.id) || stamina >= STAMINA_MAX) return w;
      const rate = (w.treatUntilTick ?? 0) > tick ? 2 * STAMINA_REGEN : STAMINA_REGEN;
      return { ...w, stamina: Math.min(STAMINA_MAX, stamina + rate) };
    });
  }

  // Taking a task spends its effort: for every task that has an assignee now and had none
  // before, the assignee loses the effort.
  spendStamina(workers: WorkerElf[], before: SimTask[], after: SimTask[]): WorkerElf[] {
    const hadAssignee = new Set(before.filter((t) => t.assignee).map((t) => t.id));
    const spent = new Map<string, number>();
    for (const t of after) {
      if (t.assignee && !hadAssignee.has(t.id)) {
        spent.set(t.assignee, (spent.get(t.assignee) ?? 0) + TASK_KINDS[t.type].effort);
      }
    }
    return workers.map((w) => {
      const cost = spent.get(w.id);
      return cost ? { ...w, stamina: Math.max(0, (w.stamina ?? STAMINA_MAX) - cost) } : w;
    });
  }

  // How much a worker wants a task: smaller is better, undefined means never. Kinds the
  // worker listed come first, in its order; the rest follow by value, highest first.
  private rank(worker: WorkerElf, task: SimTask): [number, number] | undefined {
    const prefs = worker.preferences;
    if (prefs?.refused.includes(task.type)) return undefined;
    const listed = prefs?.order.indexOf(task.type) ?? -1;
    return listed >= 0 ? [0, listed] : [1, -TASK_KINDS[task.type].value];
  }

  // A worker is idle when no task names them as assignee. A worker that was released
  // takes no new task. Each idle worker, the one with the fewest coins first, takes the open task it ranks best (the
  // oldest first when two rank the same) and never one it refuses.
  assignWork(workers: WorkerElf[], tasks: SimTask[]): SimTask[] {
    const busy = this.busyWorkerIds(tasks);
    // The worker with the fewest coins goes first, then the most rested (the sort is stable,
    // so a tie keeps the order of the workers): the work is shared out between the players.
    const idleWorkers = workers
      .filter((w) => !busy.has(w.id) && !w.releasing)
      .sort(
        (a, b) =>
          (a.coins ?? 0) - (b.coins ?? 0) || (b.stamina ?? STAMINA_MAX) - (a.stamina ?? STAMINA_MAX),
      );
    const open = tasks.filter((t) => !t.assignee);
    const taken = new Set<string>();
    const assigneeByTaskId = new Map<string, UUID>();

    for (const worker of idleWorkers) {
      let best: SimTask | undefined;
      let bestRank: [number, number] | undefined;
      for (const task of open) {
        if (taken.has(task.id)) continue;
        if (!this.canAfford(worker, task)) continue;
        const rank = this.rank(worker, task);
        if (!rank) continue;
        // strictly better only, so the oldest wins a tie (the list is in creation order)
        if (!bestRank || rank[0] < bestRank[0] || (rank[0] === bestRank[0] && rank[1] < bestRank[1])) {
          best = task;
          bestRank = rank;
        }
      }
      if (best) {
        taken.add(best.id);
        assigneeByTaskId.set(best.id, worker.id);
      }
    }

    return tasks.map((task) => {
      const assignee = assigneeByTaskId.get(task.id);
      return assignee ? { ...task, assignee } : task;
    });
  }

  // Each finished refill counts for the elf that did it; the level follows the count.
  // Workers that finished nothing are returned as they are.
  creditRefills(
    workers: WorkerElf[],
    finished: SimTask[],
  ): { workers: WorkerElf[]; levelUps: LevelUp[] } {
    const done = new Map<string, number>();
    for (const task of finished) {
      if (task.type === "refill" && task.assignee) {
        done.set(task.assignee, (done.get(task.assignee) ?? 0) + 1);
      }
    }
    const levelUps: LevelUp[] = [];
    const credited = workers.map((worker) => {
      const more = done.get(worker.id);
      if (!more) return worker;
      const refills = (worker.refills ?? 0) + more;
      const before = worker.level ?? levelFor(worker.refills);
      const level = levelFor(refills);
      if (level > before) levelUps.push({ workerId: worker.id, level });
      return { ...worker, refills, level: Math.max(level, before) };
    });
    return { workers: credited, levelUps };
  }

  // A finished task pays its value in coins to the worker that did it. Workers that
  // earned nothing are returned as they are.
  creditCoins(workers: WorkerElf[], finished: SimTask[]): WorkerElf[] {
    const earned = new Map<string, number>();
    for (const task of finished) {
      if (task.assignee) earned.set(task.assignee, (earned.get(task.assignee) ?? 0) + TASK_KINDS[task.type].value);
    }
    return workers.map((w) => {
      const more = earned.get(w.id);
      return more ? { ...w, coins: (w.coins ?? 0) + more } : w;
    });
  }

  // Count down, credit finished refills and coins, let released workers leave, then give open
  // tasks to idle workers.
  makeWork(ctx: SimContext): {
    tasks: SimTask[];
    finished: SimTask[];
    workers: WorkerElf[];
    levelUps: LevelUp[];
  } {
    const { running, finished } = this.completeWork(ctx.state.SimTasks, ctx.state.Workers, ctx.state.tick);
    const credited = this.creditRefills(ctx.state.Workers, finished);
    const paid = this.creditCoins(credited.workers, finished);
    const staying = this.removeLeavers(paid, running);
    const rested = this.regenerate(staying, running, ctx.state.tick);
    const tasks = this.assignWork(rested, running);
    const workers = this.spendStamina(rested, running, tasks);
    return { tasks, finished, workers, levelUps: credited.levelUps };
  }
}
