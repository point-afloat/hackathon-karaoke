import type { SimEvent } from "../types/SimEvent";
import type { TickRecord } from "../types/TickRecord";

// Display only: the first 4 characters of an id. Collisions are harmless
// because this text is never parsed.
export function shortId(id: string): string {
  return id.slice(0, 4);
}

function summaryLine(record: TickRecord): string {
  const state = record.next;

  const stalls = state.Stalls.map(
    (stall) => `stall ${shortId(stall.id)} stock ${stall.stock}/${stall.maxStock}`,
  );

  // a worker is busy when some task names it as its assignee
  const assignedTasks = state.SimTasks.filter((task) => task.assignee !== undefined);
  const busyIds = new Set(assignedTasks.map((task) => task.assignee));
  const busyWorkers = state.Workers.filter((worker) => busyIds.has(worker.id)).length;

  return [
    `t${record.tick}`,
    `visitors ${state.visitors}`,
    ...(state.service === undefined ? [] : [`service ${Math.round(state.service * 100)}%`]),
    ...stalls,
    `tasks ${state.SimTasks.length} (${assignedTasks.length} assigned)`,
    `workers ${state.Workers.length} (${busyWorkers} busy)`,
  ].join("  ");
}

const INDENT = "      ";

function signed(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}

// What an event is about: the visitor value, or the worker it names.
function eventLine(event: SimEvent): string {
  const head = `event ${event.type} ${shortId(event.id)}`;
  switch (event.type) {
    case "visitor_change":
      return `${head} ${signed(event.delta)}`;
    case "worker_join":
    case "worker_release":
      return `${head} worker ${shortId(event.workerId)}`;
    case "task_create":
      return `${head} stall ${shortId(event.stallId)}`;
    case "stall_boost":
      return `${head} stall ${shortId(event.stallId)} x${event.factor} for ${event.durationTicks} (${event.reason})`;
    case "weather":
      return `${head} ${event.kind} ${signed(event.delta)}`;
    case "choir":
      return `${head} choir for ${event.durationTicks} ${signed(event.delta)}`;
    case "stripes_found":
      return `${head} by ${shortId(event.workerId)}`;
    case "befana_arrive":
      return event.durationTicks === undefined ? `${head} until the market opens` : `${head} for ${event.durationTicks}`;
    case "worker_treat":
      return `${head} worker ${shortId(event.workerId)} for ${event.durationTicks} (${event.reason})`;
    case "worker_level_up":
      return `${head} worker ${shortId(event.workerId)} level ${event.level}`;
    case "preferences_set":
      return `${head} worker ${shortId(event.workerId)} first ${event.order.join(",") || "-"}, never ${event.refused.join(",") || "-"}`;
    case "tree_light":
      return `${head} worker ${shortId(event.workerId)} bin ${event.bin}`;
    case "ornament_hang":
      return `${head} worker ${shortId(event.workerId)}`;
    case "hint_buy":
      return `${head} worker ${shortId(event.workerId)}`;
    case "worn_set":
      return `${head} worker ${shortId(event.workerId)} ${event.on ? "put on" : "took off"} ${event.itemId}`;
    case "item_buy":
      return `${head} worker ${shortId(event.workerId)} bought ${event.itemId} at stall ${shortId(event.stallId)}`;
    case "stall_add":
      return `${head}${event.stock === undefined ? "" : ` stock ${event.stock}`}${event.reason ? ` (${event.reason})` : ""}`;
    case "market_open":
    case "stall_release":
      return head;
    default: {
      const unhandled: never = event;
      throw new Error("Unhandled event: " + JSON.stringify(unhandled));
    }
  }
}

// One line per change in the tick. Events and tasks come from the record's lists
// (an instant event is no longer in the state); stock and visitors come from
// comparing the states, because no list carries them.
function changeLines(record: TickRecord): string[] {
  const { prev, next } = record;
  const lines: string[] = [];

  for (const event of record.events) {
    lines.push(eventLine(event));
  }

  if (prev.visitors !== next.visitors) {
    lines.push(`visitors ${prev.visitors} -> ${next.visitors}`);
  }

  // only stalls present on both sides are compared
  const stallsBefore = new Map(prev.Stalls.map((stall) => [stall.id, stall]));
  for (const stall of next.Stalls) {
    const before = stallsBefore.get(stall.id);
    if (before && before.stock !== stall.stock) {
      lines.push(`stall ${shortId(stall.id)} stock ${before.stock} -> ${stall.stock}`);
    }
  }

  // workers that are in `next` but not in `prev` joined; the reverse left. A
  // worker that joins and leaves within one tick appears in neither state, only
  // in the event lines.
  const workersBefore = new Set(prev.Workers.map((worker) => worker.id));
  const workersAfter = new Set(next.Workers.map((worker) => worker.id));
  for (const worker of next.Workers) {
    if (!workersBefore.has(worker.id)) lines.push(`worker ${shortId(worker.id)} joined`);
  }
  for (const worker of prev.Workers) {
    if (!workersAfter.has(worker.id)) lines.push(`worker ${shortId(worker.id)} left`);
  }

  for (const task of record.createdTasks) {
    lines.push(`task ${shortId(task.id)} ${task.type} created`);
  }

  // assigned: has an assignee now, had none before (or did not exist yet)
  const tasksBefore = new Map(prev.SimTasks.map((task) => [task.id, task]));
  for (const task of next.SimTasks) {
    if (task.assignee !== undefined && tasksBefore.get(task.id)?.assignee === undefined) {
      lines.push(`task ${shortId(task.id)} ${task.type} assigned to ${shortId(task.assignee)}`);
    }
  }

  for (const task of record.finishedTasks) {
    lines.push(`task ${shortId(task.id)} ${task.type} finished`);
  }

  return lines.map((line) => INDENT + line);
}

// The summary line for the tick, followed by one line for each change in it.
export function formatTick(record: TickRecord): string[] {
  return [summaryLine(record), ...changeLines(record)];
}
