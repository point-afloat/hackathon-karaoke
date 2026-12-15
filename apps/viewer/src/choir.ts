// The choir: four singers who come in through the gate, stand in a row in front of the tree and sing, then leave.
// What is drawn is a function of how long the choir has been going (`elapsed`, in seconds): where each singer is
// heading, which picture it shows, and the notes above it. The singers walk there with the same smooth walking
// as everyone else, so they are viewer state like the elves are; the notes are a pure function of the clock.
import { GATE_ENTRY, Walkers, type Point } from "./layout.js";

export const SINGERS = 4;
// where the singers stand, in a shallow arc under the tree (clear of the tree's foot, the tent and the gate's arch)
export const CHOIR_ROW: readonly Point[] = [
  { x: 139, y: 114 },
  { x: 152, y: 117 },
  { x: 168, y: 117 },
  { x: 181, y: 114 },
];
// the bottom of the gate's opening: they come in from here and go out through it, so nobody stands in the arch
export const CHOIR_EXIT: Point = { x: GATE_ENTRY.x, y: GATE_ENTRY.y + 5 };
export const CHOIR_STAGGER = 1.5; // seconds between one singer and the next, going in and going out
export const CHOIR_LEAVE_SECONDS = 12; // the last seconds of the choir, when they walk out
export const CHOIR_WALK_SPEED = 14;
// The least time the singers are on stage: they need to walk in, stand and sing together a while, and walk out. A sim that ticks fast
// ends its choir (a count of ticks) in fewer real seconds than that, and then no singer would ever reach its place.
export const CHOIR_MIN_SECONDS = 45;
const SWAP_SECONDS = 2; // how long a singer keeps one face before the other

export type ChoirPose = "front_sing" | "front_smile" | "back" | "right_sing" | "right_smile" | "left_sing";
export type ChoirFigure = { index: number; place: Point; pose: ChoirPose; singing: boolean };

// Where singer i should be heading after `elapsed` seconds of a choir that lasts `duration`; missing when it is not
// in the picture (not yet in, or gone).
export function choirTarget(i: number, elapsed: number, duration: number): Point | undefined {
  const enters = i * CHOIR_STAGGER;
  const leaves = duration - CHOIR_LEAVE_SECONDS + i * CHOIR_STAGGER;
  if (elapsed < enters) return undefined;
  if (elapsed < leaves) return CHOIR_ROW[i]!;
  if (elapsed < leaves + CHOIR_LEAVE_SECONDS) return CHOIR_EXIT;
  return undefined;
}

// The picture of a singer standing still: the singing and the smiling face take turns, each singer a little out of step.
export function standingPose(i: number, seconds: number): "front_sing" | "front_smile" {
  return Math.floor((seconds + i * 0.7) / SWAP_SECONDS) % 2 === 0 ? "front_sing" : "front_smile";
}

export type ChoirNote = { sprite: string; x: number; y: number; alpha: number };
const NOTE_SPRITES = ["note_big_1", "note_big_4", "note_mid_0", "note_big_0", "note_big_5", "note_big_2"] as const;
const NOTE_RISE = 14; // logical pixels
const NOTE_SECONDS = 2.4; // how long a note takes to rise and go

// The notes above a singer who stands and sings: a new one about every second, each rising, swaying to one side and
// fading out at the end. A pure function of the clock and the singer.
export function choirNotes(i: number, place: Point, seconds: number): ChoirNote[] {
  const notes: ChoirNote[] = [];
  const spacing = 1.1;
  const first = Math.floor((seconds - NOTE_SECONDS) / spacing);
  for (let n = first; n * spacing <= seconds; n++) {
    const born = n * spacing + i * 0.31;
    const age = (seconds - born) / NOTE_SECONDS;
    if (age < 0 || age >= 1) continue;
    const side = (n + i) % 2 === 0 ? -1 : 1;
    notes.push({
      sprite: NOTE_SPRITES[(((n + i * 2) % NOTE_SPRITES.length) + NOTE_SPRITES.length) % NOTE_SPRITES.length]!,
      x: place.x + side * (3 + age * 5) + Math.sin(age * 6 + i) * 1.5,
      y: place.y - 13 - age * NOTE_RISE,
      alpha: age < 0.7 ? 1 : 1 - (age - 0.7) / 0.3, // fade only at the very end
    });
  }
  return notes;
}

// A running choir for the viewer. `start` it with the time now and how long it lasts; `update` gives the figures to draw.
export class Choir {
  private startedAt: number | undefined;
  private duration = 0;
  private walkers = new Walkers(CHOIR_WALK_SPEED, () => ({ ...CHOIR_EXIT }));
  private last = new Map<number, Point>();
  private side = new Map<number, "right" | "left">();
  private gone = new Set<number>(); // singers who have walked out through the gate
  private sangFrom: number | undefined; // when all four were in place and began to sing together
  private leaving = false; // once the first singer sets off, the singing is over

  start(seconds: number, duration: number): void {
    this.startedAt = seconds;
    this.duration = duration;
    this.walkers = new Walkers(CHOIR_WALK_SPEED, () => ({ ...CHOIR_EXIT }));
    this.gone.clear();
    this.last.clear();
    this.side.clear();
    this.sangFrom = undefined;
    this.leaving = false;
  }

  // Follows the choir of the frame being shown: a new choir (another id) starts now, at the phase its ticks say, so a viewer that
  // opens in the middle of a song (or a replay that jumps) finds the singers where they belong, walking there if need be.
  // A frame with no choir changes nothing: a choir that is already out finishes its walk out by itself.
  private id: string | undefined;
  sync(choir: { id: string; startTick: number; endTick: number } | undefined, tick: number, tickSeconds: number, seconds: number): void {
    if (!choir || choir.id === this.id) return;
    this.id = choir.id;
    const elapsed = Math.max(0, tick - choir.startTick) * tickSeconds;
    this.start(seconds - elapsed, Math.max(CHOIR_MIN_SECONDS, (choir.endTick - choir.startTick) * tickSeconds));
  }

  get running(): boolean {
    return this.startedAt !== undefined;
  }

  update(seconds: number, dt: number): ChoirFigure[] {
    if (this.startedAt === undefined) return [];
    const elapsed = seconds - this.startedAt;
    const targets = new Map<string, Point>();
    for (let i = 0; i < SINGERS; i++) {
      const target = choirTarget(i, elapsed, this.duration);
      if (target && !this.gone.has(i)) targets.set(String(i), target);
    }
    if (targets.size === 0 && (this.gone.size === SINGERS || elapsed > this.duration)) {
      this.startedAt = undefined;
      this.walkers.update(targets, dt);
      return [];
    }
    const places = this.walkers.update(targets, dt);
    // a singer who has reached the gate on the way out is gone
    for (const [id, place] of places) {
      if (targets.get(id) === CHOIR_EXIT && Math.hypot(place.x - CHOIR_EXIT.x, place.y - CHOIR_EXIT.y) < 1.5) {
        this.gone.add(Number(id));
        places.delete(id);
      }
    }
    // they wait, mouths closed, until all four stand at their places, then start together; the singing ends when the first sets off
    if (elapsed >= this.duration - CHOIR_LEAVE_SECONDS) {
      this.leaving = true;
      this.sangFrom = undefined;
    } else if (this.sangFrom === undefined && !this.leaving) {
      const inPlace = (i: number): boolean => {
        const p = places.get(String(i));
        return p !== undefined && Math.hypot(p.x - CHOIR_ROW[i]!.x, p.y - CHOIR_ROW[i]!.y) < 0.5;
      };
      if (Array.from({ length: SINGERS }, (_, i) => i).every(inPlace)) this.sangFrom = seconds;
    }
    const sangFrom = this.sangFrom;
    const figures: ChoirFigure[] = [];
    for (const [id, place] of places) {
      const i = Number(id);
      const before = this.last.get(i);
      const dx = before ? place.x - before.x : 0;
      const dy = before ? place.y - before.y : 0;
      this.last.set(i, place);
      const moving = Math.hypot(dx, dy) > 0.02;
      if (Math.abs(dx) > 0.02) this.side.set(i, dx > 0 ? "right" : "left");
      const singing = sangFrom !== undefined && targets.get(id) === CHOIR_ROW[i]; // all four, once they have begun
      let pose: ChoirPose;
      if (singing) pose = standingPose(i, seconds - sangFrom!);
      else if (moving) pose = dy < -0.02 && Math.abs(dy) > Math.abs(dx) ? "back" : this.side.get(i) === "left" ? "left_sing" : "right_sing";
      else pose = "front_smile";
      figures.push({ index: i, place, pose, singing });
    }
    return figures;
  }
}
