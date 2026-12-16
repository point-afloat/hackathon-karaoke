import { CAT_NAMES, IDLE_SPOTS, MAX_VISITOR_FIGURES, STALL_SLOTS, besideCat, catPosition, type CatName, type Point } from "./layout.js";
import type { ViewTree } from "./treeLights.js";
import type { TickView, WorkerStatus } from "./view.js";

// Which cat an elf that loves cats follows: by its id, so both cats get friends.
export const loverCat = (id: string): CatName => CAT_NAMES[idSum(id) % CAT_NAMES.length]!;
const idSum = (id: string): number => [...id].reduce((n, c) => n + c.charCodeAt(0), 0);

export const LOW_STOCK_FRACTION = 0.2;

export type SceneStall = {
  slot: number;
  id: string;
  shortId: string;
  fraction: number;
  low: boolean;
  boosted: boolean;
  musicianUntil?: number; // the tick at which this stall's street musician leaves; missing when there is none
};
export type SceneWorker = { id: string; shortId: string; status: WorkerStatus; target: Point; treated: boolean; level: number; wears?: string[]; sluggish?: boolean };

// What to draw for a tick, with no drawing in it.
export type SceneModel = {
  tick: number;
  visitors: number;
  service: number | undefined;
  visitorFigures: number;
  workerCount: number;
  stalls: SceneStall[]; // stalls that got a slot, in state order
  closedSlots: number[]; // slots with no stall
  hiddenStalls: number; // stalls that did not fit
  workers: SceneWorker[];
  tree: ViewTree | undefined; // what the team has done; missing in days recorded before trees were kept
  stripes: { foundBy: string; tick: number } | undefined; // the man in the striped hat was found; missing when not
  befana: { id: string; startTick: number; endTick?: number } | undefined; // La Befana is here now; missing when not
  choir: { id: string; startTick: number; endTick: number } | undefined; // the choir singing now; missing when none
};

// `cats` gives the place of each cat now; without it the cats are taken at time 0.
export function buildScene(view: TickView, cats?: ReadonlyMap<string, Point>): SceneModel {
  const shown = view.stalls.slice(0, STALL_SLOTS.length);
  const stalls: SceneStall[] = shown.map((s, slot) => ({
    slot,
    id: s.id,
    shortId: s.shortId,
    fraction: s.fraction,
    low: s.fraction <= LOW_STOCK_FRACTION,
    boosted: s.boosted,
    ...(s.musicianUntil !== undefined ? { musicianUntil: s.musicianUntil } : {}),
  }));
  const slotOfStall = new Map(shown.map((s, slot) => [s.id, slot]));

  let idleCount = 0;
  const workers = view.workers.map((w): SceneWorker => {
    // a worker on a task (even a releasing one) walks to that task's stall
    const task = view.tasks.find((t) => t.assignee === w.id);
    const slot = task?.stallId !== undefined ? slotOfStall.get(task.stallId) : undefined;
    // an elf whose first wish is petting cats follows a cat all the time when it has nothing else to do (a private pastime: no task)
    const lover = !task && w.status !== "releasing" && w.catLover ? loverCat(w.id) : undefined;
    const target =
      slot !== undefined
        ? STALL_SLOTS[slot]!.work
        : lover
          ? besideCat(cats?.get(lover) ?? catPosition(lover, 0))
          : IDLE_SPOTS[idleCount++ % IDLE_SPOTS.length]!;
    return { id: w.id, shortId: w.shortId, status: w.status, target, treated: w.treated, level: w.level, ...(w.wears ? { wears: w.wears } : {}), ...(w.sluggish ? { sluggish: true } : {}) };
  });

  return {
    tick: view.tick,
    visitors: view.visitors,
    service: view.service,
    visitorFigures: Math.min(Math.max(view.visitors, 0), MAX_VISITOR_FIGURES),
    workerCount: view.workers.length,
    stalls,
    closedSlots: STALL_SLOTS.map((_, i) => i).filter((i) => i >= shown.length),
    hiddenStalls: Math.max(view.stalls.length - STALL_SLOTS.length, 0),
    workers,
    tree: view.tree,
    stripes: view.stripes,
    befana: view.befana,
    choir: view.choir,
  };
}
