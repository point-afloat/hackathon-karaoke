// The man in the striped hat, found: a red circle drawn around him, sparkles, a little hop, then he walks to the gate. Like the choir's
// singers and La Befana he is viewer state (he walks), started from the recorded find and timed by the clock; what is drawn is a pure
// function of how long ago he was found.
import { GATE_ENTRY, Walkers, type Point } from "./layout.js";

export const EFFECT_SECONDS = 4; // the circle and the sparkles; after that he walks off
export const HOP_SECONDS = 1.2;
export const STRIPES_WALK_SPEED = 14;
// His picture is 8.2 by 20 logical pixels with the feet at the place; a click counts a little around it.
export const STRIPES_SIZE = { halfWidth: 4.1, height: 20 } as const;
export const CLICK_MARGIN = 3;
export const STRIPES_EXIT: Point = { x: GATE_ENTRY.x, y: GATE_ENTRY.y + 5 };

// Whether a click at p is on him, standing at `place`.
export const hitStripes = (p: Point, place: Point): boolean =>
  Math.abs(p.x - place.x) <= STRIPES_SIZE.halfWidth + CLICK_MARGIN && p.y >= place.y - STRIPES_SIZE.height - CLICK_MARGIN && p.y <= place.y + CLICK_MARGIN;

// How far he is lifted (in logical pixels) `t` seconds after the find: two hops in the first seconds, then still.
export const hopOffset = (t: number): number => (t < 0 || t >= HOP_SECONDS ? 0 : Math.round(Math.abs(Math.sin((t / HOP_SECONDS) * Math.PI * 2)) * 3));

const RING_STEPS = 260; // enough points that the ring has no gaps
export const CIRCLE = { rx: 9, ry: 14, draw: 0.7 } as const; // radii in logical pixels; seconds the pen takes to go round

// The red circle as single pixels, drawn as if by hand: the pen goes once round in `CIRCLE.draw` seconds, a little wobbly, and stays.
export function circlePixels(t: number, centre: Point): Point[] {
  if (t < 0) return [];
  const turn = Math.min(1, t / CIRCLE.draw);
  const steps = Math.round(turn * RING_STEPS);
  const pixels: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = -Math.PI / 2 + (i / RING_STEPS) * Math.PI * 2;
    const wobble = 0.7 * Math.sin(angle * 3 + 1);
    pixels.push({ x: Math.round(centre.x + (CIRCLE.rx + wobble) * Math.cos(angle)), y: Math.round(centre.y + (CIRCLE.ry + wobble) * Math.sin(angle)) });
  }
  return pixels;
}

export type Sparkle = { x: number; y: number; alpha: number };
const SPARKLES = 8;
const SPARKLE_SECONDS = 2.4;

// The sparkles that fly out from the circle when he is found and fade.
export function sparkles(t: number, centre: Point): Sparkle[] {
  if (t < 0 || t >= SPARKLE_SECONDS) return [];
  const age = t / SPARKLE_SECONDS;
  return Array.from({ length: SPARKLES }, (_, i) => {
    const angle = (i / SPARKLES) * Math.PI * 2 + 0.3;
    const reach = CIRCLE.rx + 3 + age * 12 + (i % 2) * 3; // they start at the ring and fly out of it
    return { x: Math.round(centre.x + Math.cos(angle) * reach), y: Math.round(centre.y + Math.sin(angle) * reach * 1.3), alpha: age < 0.6 ? 1 : 1 - (age - 0.6) / 0.4 };
  });
}

export type StripesFigure = { place: Point; hop: number; t: number; effect: boolean; facing: 1 | -1 };

export class FoundStripes {
  private startedAt: number | undefined;
  private id: string | undefined;
  private origin: Point = { x: 0, y: 0 };
  private walkers = new Walkers(STRIPES_WALK_SPEED, () => ({ ...this.origin }));
  private last: Point | undefined;
  private facing: 1 | -1 = 1;

  // Follows the find of the frame being shown. The effect starts when the find is new (another id) and recent: a viewer that opens long after the
  // find (more than EFFECT_SECONDS of ticks) finds him gone and sees nothing. `lastPlace` is where this viewer's figure of him stands now.
  sync(stripes: { foundBy: string; tick: number } | undefined, tick: number, tickSeconds: number, seconds: number, lastPlace: Point | undefined): void {
    if (!stripes) return;
    const id = `${stripes.foundBy}@${stripes.tick}`;
    if (id === this.id) return;
    this.id = id;
    const elapsed = Math.max(0, tick - stripes.tick) * tickSeconds;
    if (elapsed >= EFFECT_SECONDS || !lastPlace) return;
    this.origin = { ...lastPlace };
    this.startedAt = seconds - elapsed;
    this.walkers = new Walkers(STRIPES_WALK_SPEED, () => ({ ...this.origin }));
    this.last = undefined;
  }

  get running(): boolean {
    return this.startedAt !== undefined;
  }

  update(seconds: number, dt: number): StripesFigure | undefined {
    if (this.startedAt === undefined) return undefined;
    const t = seconds - this.startedAt;
    if (t < EFFECT_SECONDS) return { place: this.origin, hop: hopOffset(t), t, effect: true, facing: this.facing };
    const targets = new Map<string, Point>([["s", STRIPES_EXIT]]);
    const place = this.walkers.update(targets, dt).get("s");
    if (!place || Math.hypot(place.x - STRIPES_EXIT.x, place.y - STRIPES_EXIT.y) < 1.5) {
      this.startedAt = undefined; // out through the gate
      return undefined;
    }
    if (this.last && Math.abs(place.x - this.last.x) > 0.02) this.facing = place.x > this.last.x ? 1 : -1;
    this.last = place;
    return { place, hop: 0, t, effect: false, facing: this.facing };
  }
}
