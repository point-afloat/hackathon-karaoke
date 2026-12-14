// The street musician: when a stall is made popular by one (a boost with the reason "street_musician", kept in the stall's modifiers), he comes in
// through the gate, stands beside the stall and plays his lute with notes above him, and walks out when the boost ends. He is viewer state (he walks);
// where he is and what he shows follow from the recorded boost and the clock, so every viewer and every replay shows the same.
import { GATE_ENTRY, Walkers, type Point, type Rect } from "./layout.js";

// Where he stands for each stall's slot: on open ground beside the stall (a test checks that none is inside a stall, the tent or the tree).
export const MUSICIAN_SPOTS: readonly Point[] = [
  { x: 91, y: 84 },
  { x: 83, y: 116 }, // the tent starts at x 89
  { x: 225, y: 84 },
  { x: 225, y: 124 },
  { x: 122, y: 90 },
  { x: 198, y: 90 },
];
// The ground round a musician that townies and elves keep clear of while he is there: nobody stands or walks within this of his spot.
export const MUSICIAN_ROOM = { left: 15, right: 15, above: 18, below: 8 } as const;
export const musicianZone = (spot: Point): Rect => ({ x: spot.x - MUSICIAN_ROOM.left, y: spot.y - MUSICIAN_ROOM.above, w: MUSICIAN_ROOM.left + MUSICIAN_ROOM.right, h: MUSICIAN_ROOM.above + MUSICIAN_ROOM.below });
export const MUSICIAN_EXIT: Point = { x: GATE_ENTRY.x, y: GATE_ENTRY.y + 5 };
export const MUSICIAN_WALK_SPEED = 14;
export const MUSICIAN_LEAVE_SECONDS = 5; // he sets off this long before the boost ends
// He plays on this long after the boost has ended (the boost is short, and walking in takes a few seconds of it).
export const MUSICIAN_EXTRA_SECONDS = 15;
export const MUSICIAN_FRAMES = 5;
const FRAME_RATE = 5; // strums a second

// The strumming picture: the five frames and back again, each musician a little out of step. A pure function of the clock.
export const musicianFrame = (slot: number, seconds: number): number => {
  const step = Math.floor(seconds * FRAME_RATE + slot * 2);
  const cycle = MUSICIAN_FRAMES * 2 - 2; // 0 1 2 3 4 3 2 1
  const at = ((step % cycle) + cycle) % cycle;
  return at < MUSICIAN_FRAMES ? at : cycle - at;
};

export type MusicianFigure = { slot: number; place: Point; playing: boolean; frame: number; facing: 1 | -1; back: boolean }; // back: walking up the plaza, away from us

type Visit = { endsAt: number }; // when his boost ends, in clock seconds

export class Musicians {
  private visits = new Map<number, Visit>();
  private walkers = new Walkers(MUSICIAN_WALK_SPEED, () => ({ ...MUSICIAN_EXIT }));
  private last = new Map<number, Point>();
  private side = new Map<number, 1 | -1>();
  private away = new Map<number, boolean>();

  // Follows the frame being shown: a stall with `musicianUntil` has a musician until that tick. A viewer that opens in the middle of a boost finds him walking in.
  sync(stalls: readonly { slot: number; musicianUntil?: number }[], tick: number, tickSeconds: number, seconds: number): void {
    for (const s of stalls) {
      if (s.musicianUntil !== undefined && s.musicianUntil > tick) this.visits.set(s.slot, { endsAt: seconds + (s.musicianUntil - tick) * tickSeconds + MUSICIAN_EXTRA_SECONDS });
    }
  }

  // The ground to keep clear now: round the spot of every musician who is here and not yet on his way out.
  zones(seconds: number): Rect[] {
    return [...this.visits].filter(([, v]) => v.endsAt - seconds > MUSICIAN_LEAVE_SECONDS).map(([slot]) => musicianZone(MUSICIAN_SPOTS[slot]!));
  }

  get running(): boolean {
    return this.visits.size > 0;
  }

  update(seconds: number, dt: number): MusicianFigure[] {
    const targets = new Map<string, Point>();
    for (const [slot, v] of this.visits) targets.set(String(slot), v.endsAt - seconds > MUSICIAN_LEAVE_SECONDS ? MUSICIAN_SPOTS[slot]! : MUSICIAN_EXIT);
    const places = this.walkers.update(targets, dt);
    const figures: MusicianFigure[] = [];
    for (const [slot, v] of [...this.visits]) {
      const place = places.get(String(slot));
      const leaving = targets.get(String(slot)) === MUSICIAN_EXIT;
      // out through the gate: the visit is over
      if (!place || (leaving && Math.hypot(place.x - MUSICIAN_EXIT.x, place.y - MUSICIAN_EXIT.y) < 1.5) || v.endsAt - seconds < -20) {
        this.visits.delete(slot);
        this.last.delete(slot);
        this.away.delete(slot);
        continue;
      }
      const before = this.last.get(slot);
      const dx = before ? place.x - before.x : 0;
      const dy = before ? place.y - before.y : 0;
      this.last.set(slot, place);
      if (Math.hypot(dx, dy) > 0.02) this.away.set(slot, dy < 0 && -dy >= Math.abs(dx) * 0.5);
      if (Math.abs(dx) > 0.02) this.side.set(slot, dx > 0 ? 1 : -1);
      const spot = MUSICIAN_SPOTS[slot]!;
      const playing = !leaving && Math.hypot(place.x - spot.x, place.y - spot.y) < 0.5;
      // standing he faces the middle of the plaza, walking he faces the way he goes
      const facing = playing ? (spot.x < 160 ? 1 : -1) : (this.side.get(slot) ?? 1);
      figures.push({ slot, place, playing, frame: playing ? musicianFrame(slot, seconds) : 0, facing, back: !playing && (this.away.get(slot) ?? false) });
    }
    return figures;
  }
}
