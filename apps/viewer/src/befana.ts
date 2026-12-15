// La Befana: she comes through the gate when the market opens, walks to a place in front of the tree, calls everyone to get their
// surprises, and walks out again. Like the choir she is an extra figure that is viewer state (she walks), started and timed from the
// frame's `befana` record. What she says and which picture she shows are pure functions of how long she has been there.
import { GATE_ENTRY, Walkers, type Point } from "./layout.js";

// where she stands to call: in front of the tree, below the choir's row, clear of the gate's arch
export const BEFANA_SPOT: Point = { x: 160, y: 118 };
export const BEFANA_EXIT: Point = { x: GATE_ENTRY.x, y: GATE_ENTRY.y + 5 };
export const BEFANA_WALK_SPEED = 5; // brisk: about 6 seconds from the gate to her place
export const BEFANA_WALK_SECONDS = 7; // walking in, and the last seconds when she walks out
export const BEFANA_LINE_SECONDS = 4; // how long one of her calls stays
// she hands out the surprises once she has said all her calls: from then on a player can click her
export const BEFANA_HANDOUT_TICKS = 30; // she starts handing the surprises out this many ticks after she arrives (the server accepts them from then on)
export const BEFANA_HANDOUT_SECONDS = BEFANA_WALK_SECONDS + 5 * BEFANA_LINE_SECONDS; // the default when the length of a tick is not known
export const BEFANA_POSE_HOLD = 0.4; // seconds a new pose must last before she shows it
export const BEFANA_GOODBYE_SECONDS = 4; // how long her goodbye stays when she sets off
export const BEFANA_GOODBYE = "Goodbye, little elves! Enjoy the market!";
// a visit with no end yet lasts for ever: she waits at her place until the market opens
export const OPEN_ENDED = Number.POSITIVE_INFINITY;

// Whether a click at p is on her, standing at `place` (her figure and a little margin, like the man in the striped hat).
export const BEFANA_SIZE = { halfWidth: 6, height: 22 } as const;
const CLICK_MARGIN = 3;
export const hitBefana = (p: Point, place: Point): boolean =>
  Math.abs(p.x - place.x) <= BEFANA_SIZE.halfWidth + CLICK_MARGIN && p.y >= place.y - BEFANA_SIZE.height - CLICK_MARGIN && p.y <= place.y + CLICK_MARGIN;

export type BefanaPose = "front" | "back" | "left" | "right" | "call";
export type BefanaFigure = { place: Point; pose: BefanaPose; calling: boolean; line: string | undefined; handingOut: boolean };


// her calls, one after the other (the same on every screen)
export const BEFANA_LINES: readonly string[] = [
  "Hoo hoo! La Befana is here! Come, come, little elves!",
  "Everyone gets a surprise from La Befana's bag!",
  "Take yours, take yours. Don't tell anyone what is in it!",
  "My daughter reads the stars in the tent. I bring the surprises.",
  "Sweets for the good, coal for the clever. Let's see which you are!",
];

// Where she is heading after `elapsed` seconds of a visit that lasts `duration`; missing when she is not in the picture.
export function befanaTarget(elapsed: number, duration: number): Point | undefined {
  if (elapsed < 0) return undefined;
  if (elapsed < duration - BEFANA_WALK_SECONDS) return BEFANA_SPOT;
  if (elapsed < duration + 1) return BEFANA_EXIT;
  return undefined;
}

// Her call: one line, changing every few seconds, from the moment she has arrived to the moment she sets off.
export function befanaLine(elapsed: number, duration: number): string | undefined {
  const from = BEFANA_WALK_SECONDS;
  const to = duration - BEFANA_WALK_SECONDS;
  if (elapsed >= to && elapsed < to + BEFANA_GOODBYE_SECONDS && elapsed >= from) return BEFANA_GOODBYE;
  if (elapsed < from || elapsed >= to) return undefined;
  return BEFANA_LINES[Math.floor((elapsed - from) / BEFANA_LINE_SECONDS) % BEFANA_LINES.length];
}

// The picture and the sprite name: her own sprites when the atlas has them, otherwise a townsfolk figure stands in.
export const befanaSprite = (pose: BefanaPose, has: (name: string) => boolean): string => (has(`befana_${pose}`) ? `befana_${pose}` : has("befana_front") ? "befana_front" : "folk_12");

export class Befana {
  private startedAt: number | undefined;
  private duration = 0;
  private walkers = new Walkers(BEFANA_WALK_SPEED, () => ({ ...BEFANA_EXIT }));
  private last: Point | undefined;
  private side: "right" | "left" = "right";
  private id: string | undefined;
  private heading: Point = { x: 0, y: 0 };
  private shown: BefanaPose | undefined;
  private candidate: BefanaPose | undefined;
  private candidateSince = 0;
  private handoutAt = BEFANA_HANDOUT_SECONDS;

  start(seconds: number, duration: number): void {
    this.startedAt = seconds;
    this.duration = duration;
    this.walkers = new Walkers(BEFANA_WALK_SPEED, () => ({ ...BEFANA_EXIT }));
    this.last = undefined;
    this.heading = { x: 0, y: 0 };
    this.shown = undefined;
    this.candidate = undefined;
  }

  // Follows the visit of the frame being shown: a new one (another id) starts now at the phase its ticks say. A frame with no visit changes nothing:
  // she finishes her walk out by herself.
  sync(befana: { id: string; startTick: number; endTick?: number } | undefined, tick: number, tickSeconds: number, seconds: number): void {
    if (!befana) return;
    const duration = befana.endTick === undefined ? OPEN_ENDED : (befana.endTick - befana.startTick) * tickSeconds;
    if (befana.id === this.id) {
      // the end is set when the market opens: she sets off then
      if (this.startedAt !== undefined) this.duration = duration;
      return;
    }
    this.id = befana.id;
    this.handoutAt = Math.max(BEFANA_WALK_SECONDS, BEFANA_HANDOUT_TICKS * tickSeconds);
    this.start(seconds - Math.max(0, tick - befana.startTick) * tickSeconds, duration);
  }

  get running(): boolean {
    return this.startedAt !== undefined;
  }

  update(seconds: number, dt: number): BefanaFigure | undefined {
    if (this.startedAt === undefined) return undefined;
    const elapsed = seconds - this.startedAt;
    const target = befanaTarget(elapsed, this.duration);
    const targets = new Map<string, Point>(target ? [["b", target]] : []);
    const place = this.walkers.update(targets, dt).get("b");
    if (!target || !place || (target === BEFANA_EXIT && Math.hypot(place.x - BEFANA_EXIT.x, place.y - BEFANA_EXIT.y) < 1.5)) {
      if (!target || (place && target === BEFANA_EXIT)) this.startedAt = undefined; // out of the picture
      return undefined;
    }
    const dx = this.last ? place.x - this.last.x : 0;
    const dy = this.last ? place.y - this.last.y : 0;
    this.last = place;
    // her heading is smoothed: a single frame's step is tiny and noisy (frame times differ), so reading the pose from it makes her flicker
    this.heading = { x: this.heading.x * 0.9 + dx * 0.1, y: this.heading.y * 0.9 + dy * 0.1 };
    if (Math.abs(this.heading.x) > 0.004) this.side = this.heading.x > 0 ? "right" : "left";
    // she is walking while she is not yet where she is heading
    const moving = target !== undefined && Math.hypot(place.x - target.x, place.y - target.y) > 0.5;
    const arrived = Math.hypot(place.x - BEFANA_SPOT.x, place.y - BEFANA_SPOT.y) < 0.5;
    const calling = arrived && target === BEFANA_SPOT;
    // her calls at her place; her goodbye (only) once she has set off
    const line = target === BEFANA_SPOT ? (calling ? befanaLine(elapsed, this.duration) : undefined) : befanaLine(elapsed, this.duration);
    const wanted: BefanaPose = calling ? "call" : moving ? (this.heading.y < -0.004 && Math.abs(this.heading.y) > Math.abs(this.heading.x) ? "back" : this.side) : "front";
    // a pose is kept for a moment before it changes, so a path that bends does not make her flip between pictures
    if (wanted !== this.candidate) {
      this.candidate = wanted;
      this.candidateSince = seconds;
    }
    if (this.shown === undefined || wanted === "call" || seconds - this.candidateSince >= BEFANA_POSE_HOLD) this.shown = wanted;
    const pose = this.shown;
    return { place, pose, calling: calling && line !== undefined, line, handingOut: calling && elapsed >= this.handoutAt && elapsed < this.duration - BEFANA_WALK_SECONDS };
  }
}
