import { CAT_NAMES, besideCat, catPosition, nextWalkStart, type CatName, type Point } from "./layout.js";

export type CatNow = { place: Point; sitting: boolean; petted: boolean; facing: 1 | -1; stop: number };

// How long each cat puts up with being petted, in seconds, and how long it then keeps its distance.
// Petting is a private pastime of the players' elves: no task, no coins, nothing in the sim.
export const CAT_TOLERANCE_SECONDS: Record<CatName, number> = { white: 20, black: 12 };
export const CAT_SULK_SECONDS = 15;
const TOUCH_DISTANCE = 3; // an elf this close to its spot beside the cat is petting it

// Where the cats are now. A cat follows its route by the clock. When an elf stands beside it, the
// cat stays and is petted. Once its tolerance has run out it has had enough: its clock jumps to where
// it sets off next, so it gets up and walks away at once, and it will not be petted again for a while.
export class Cats {
  private lag = new Map<CatName, number>();
  private pettedSince = new Map<CatName, number>();
  private sulkUntil = new Map<CatName, number>();

  // `elves` are the places of the elves that would pet a cat (the lovers with nothing else to do).
  update(seconds: number, elves: readonly Point[] = []): Map<CatName, CatNow> {
    const now = new Map<CatName, CatNow>();
    for (const cat of CAT_NAMES) {
      const lag = this.lag.get(cat) ?? 0;
      const since = this.pettedSince.get(cat);
      const where = catPosition(cat, (since ?? seconds) - lag);
      const beside = besideCat(where);
      const touching = elves.some((e) => Math.hypot(e.x - beside.x, e.y - beside.y) <= TOUCH_DISTANCE);

      if (since !== undefined) {
        if (seconds - since >= CAT_TOLERANCE_SECONDS[cat]) {
          // enough: get up and go, and sulk for a while
          this.lag.set(cat, seconds - nextWalkStart(cat, since - lag));
          this.pettedSince.delete(cat);
          this.sulkUntil.set(cat, seconds + CAT_SULK_SECONDS);
        } else {
          now.set(cat, { place: { x: where.x, y: where.y }, sitting: true, petted: true, facing: where.facing, stop: where.stop });
          continue;
        }
      } else if (touching && seconds >= (this.sulkUntil.get(cat) ?? 0)) {
        this.pettedSince.set(cat, seconds);
        now.set(cat, { place: { x: where.x, y: where.y }, sitting: true, petted: true, facing: where.facing, stop: where.stop });
        continue;
      }
      const l = this.lag.get(cat) ?? 0;
      const p = catPosition(cat, seconds - l);
      now.set(cat, { place: { x: p.x, y: p.y }, sitting: p.sitting, petted: false, facing: p.facing, stop: p.stop });
    }
    return now;
  }
}
