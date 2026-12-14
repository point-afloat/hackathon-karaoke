// The plaza on a 320 by 180 canvas. The layout is the viewer's own: the sim has no
// positions yet, so none of this is part of a recording.
import { buildGrid, findPath } from "./nav.js";

export const WIDTH = 320;
export const HEIGHT = 180;

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

export type StallSlot = {
  rect: Rect; // the stall: roof and counter
  work: Point; // where a worker stands to work on it
};

// The work point is in front of the counter unless that falls off the canvas.
const slot = (x: number, y: number, work?: Point): StallSlot => ({
  rect: { x, y, w: 44, h: 40 },
  work: work ?? { x: x + 22, y: y + 36 },
});

// The open ground of the background picture: x 30 to 292, y 36 to 138 (the two back stalls stand against the back wall, straight on, and close the circle). A stall sprite is
// 44 by 40, drawn at an angle (the left ones face right, the right ones are mirrored). Two stalls on each side, one above the other, and one on each side of the tree
// below the bunting; workers stand at the counter, never in the tent.
export const STALL_SLOTS: readonly StallSlot[] = [
  slot(34, 52, { x: 56, y: 95 }),
  slot(34, 92, { x: 56, y: 134 }),
  slot(238, 52, { x: 260, y: 95 }),
  slot(238, 92, { x: 260, y: 134 }),
  slot(92, 36, { x: 113, y: 80 }),
  slot(186, 36, { x: 207, y: 80 }),
];

// Where each stall's owner stands: beside the stall, feet on the ground (owner_<slot> in the atlas). Only when the stall is open.
export const OWNERS: readonly Point[] = [
  { x: 75, y: 94 },
  { x: 75, y: 133 },
  { x: 243, y: 94 },
  { x: 243, y: 134 },
  { x: 97, y: 78 },
  { x: 192, y: 77 },
];

// The owners on the right of the plaza are drawn mirrored, so they look towards the middle like the ones on the left.
export const ownerMirrored = (slot: number): boolean => OWNERS[slot]!.x > WIDTH / 2;

// The two stalls at the back are drawn straight on; the other four are angled.
export const FRONT_SLOTS: ReadonlySet<number> = new Set([4, 5]);

// Which stall a point on the plaza is on among the given open slots: the stall's picture, a click anywhere on it steps inside.
export function stallAt(p: Point, openSlots: readonly number[]): number | undefined {
  const hit = openSlots.filter((i) => inside(STALL_SLOTS[i]!.rect, p.x, p.y));
  return hit.sort((a, b) => stallDepth(b) - stallDepth(a))[0]; // the one standing in front wins
}

// How far forward a stall or the tent stands: the line of their feet. Figures with a smaller y are behind them.
export const stallDepth = (slot: number): number => STALL_SLOTS[slot]!.rect.y + STALL_SLOTS[slot]!.rect.h;

export const TREE: Point = { x: 160, y: 78 }; // base centre of the tree is TREE.y + 28
export const TREE_BASE_Y = TREE.y + 28;
export const TENT: Rect = { x: 89, y: 100, w: 46, h: 36 };
export const TENT_DEPTH = TENT.y + TENT.h;
export const GATE: Rect = { x: 140, y: 134, w: 40, h: 18 };
// The gate's frame is drawn over everyone behind it: it sorts by its feet, level with the entry.
// Its picture (cut out of the background, same pixels) has its bottom centre here.
export const GATE_DEPTH = GATE.y + GATE.h;
export const GATE_SPRITE_FOOT: Point = { x: 160, y: 164 };
export const HOUSES_Y = 6;
export const HOUSES: readonly Rect[] = [
  { x: 6, y: HOUSES_Y, w: 40, h: 30 },
  { x: 54, y: HOUSES_Y, w: 30, h: 22 },
  { x: 118, y: HOUSES_Y, w: 36, h: 24 },
  { x: 166, y: HOUSES_Y, w: 36, h: 24 },
  { x: 236, y: HOUSES_Y, w: 30, h: 22 },
  { x: 274, y: HOUSES_Y, w: 40, h: 30 },
];

export const LAMPS: readonly Point[] = [
  { x: 124, y: 58 },
  { x: 196, y: 58 },
  { x: 98, y: 126 },
  { x: 222, y: 126 },
];

export const GATE_ENTRY: Point = { x: GATE.x + GATE.w / 2, y: GATE.y + GATE.h };

export const MAX_VISITOR_FIGURES = 60;

// The tree's trunk and its presents are in the way as well.
const TREE_FOOT: Rect = { x: TREE.x - 22, y: TREE_BASE_Y - 8, w: 44, h: 14 };
// Decorations standing in the plaza: a sprite and where its feet are. Each takes up a small patch of ground.
export type Deco = { sprite: string; x: number; y: number; w: number };
export const DECOS: readonly Deco[] = [
  { sprite: "deco_snowman", x: 31, y: 98, w: 10 },
  { sprite: "deco_sled", x: 273, y: 135, w: 12 },
  { sprite: "deco_snowcat", x: 232, y: 139, w: 10 },
];
// Each owner keeps a little room around them that nobody walks through: a bit wider than the body and from the head down to the feet.
export const OWNER_SPACE = { halfWidth: 7, above: 6, below: 0 } as const;
const OWNER_FEET: readonly Rect[] = OWNERS.map((o) => ({ x: o.x - OWNER_SPACE.halfWidth, y: o.y - OWNER_SPACE.above, w: OWNER_SPACE.halfWidth * 2, h: OWNER_SPACE.above + OWNER_SPACE.below }));
const DECO_FEET: readonly Rect[] = DECOS.map((d) => ({ x: d.x - d.w / 2, y: d.y - 3, w: d.w, h: 3 }));
const AVOID: readonly Rect[] = [...STALL_SLOTS.map((slot) => slot.rect), TENT, TREE_FOOT, ...DECO_FEET, ...OWNER_FEET];

const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
const blocked = (x: number, y: number): boolean => AVOID.some((r) => inside(r, x, y));
// Where a visitor may stand: the open ground of the plaza, not the wall or the trees around it.
const onGround = (x: number, y: number): boolean => x >= 30 && x <= 292 && y >= 56 && y <= 136;

// What walkers keep clear of: the stalls, the tent and the tree's foot, with a margin so nobody
// brushes along them. The opening of the gate is the only way in from below the plaza.
// A stall's picture is 44 by 40 with its roof overhanging; what a figure cannot walk through is the stall's body,
// and the strip in front of it is where its worker stands (the work points are in it).
const bodyOf = (r: Rect, top: number, bottom: number): Rect => ({ x: r.x + 2, y: r.y + top, w: r.w - 4, h: r.h - top - bottom });
const SOLIDS: readonly Rect[] = [...STALL_SLOTS.map((slot) => bodyOf(slot.rect, 12, 6)), bodyOf(TENT, 10, 4), TREE_FOOT, ...DECO_FEET, ...OWNER_FEET];
export const isSolid = (x: number, y: number): boolean => SOLIDS.some((r) => inside(r, x, y));
const NAV_MARGIN = 2;
const NAV_BLOCKS: readonly Rect[] = SOLIDS.map((r) => ({ x: r.x - NAV_MARGIN, y: r.y - NAV_MARGIN, w: r.w + 2 * NAV_MARGIN, h: r.h + 2 * NAV_MARGIN }));
const GATE_WAY: Rect = { x: 146, y: 134, w: 26, h: 24 };
const passable = (x: number, y: number): boolean => (onGround(x, y) || inside(GATE_WAY, x, y)) && !NAV_BLOCKS.some((r) => inside(r, x, y));
const NAV = buildGrid(WIDTH, HEIGHT, 2, passable);

// While a choir sings, the ground round the singers is kept clear so nobody stands in front of them (the way in from
// the gate stays open below it), and some visitors gather on the free side of the row to listen.
export const CHOIR_ZONE: Rect = { x: 116, y: 84, w: 80, h: 50 };
// Elves are also kept this far from the zone when they choose where to stand, so none idles close to the singers.
export const CHOIR_STANDOFF = 14;
export const CHOIR_AUDIENCE: readonly Point[] = [
  { x: 200, y: 111 },
  { x: 206, y: 117 },
  { x: 211, y: 123 },
  { x: 202, y: 124 },
  { x: 208, y: 130 },
  { x: 218, y: 117 },
];
const NAV_CHOIR = buildGrid(WIDTH, HEIGHT, 2, (x, y) => passable(x, y) && !inside(CHOIR_ZONE, x, y));

// Where idle workers wait: the ground in front of the gate and around the foot of the tree, never
// inside anything. Rows run from the gate upward, left to right.
export const IDLE_SPOTS: readonly Point[] = Array.from({ length: 80 }, (_, i) => ({
  x: 140 + (i % 8) * 16,
  y: 128 - Math.floor(i / 8) * 7,
}))
  .filter((p) => passable(p.x, p.y))
  .slice(0, 24);

// A point inside one of the rectangles is moved to the nearest spot just outside it that is
// free (not inside another rectangle, on the open ground), so the crowd gathers at the fronts of
// the stalls instead of standing in them.
function pushOut(point: Point, rects: readonly Rect[] = AVOID, depth = 0): Point {
  const { x, y } = point;
  const hit = rects.find((r) => inside(r, x, y));
  if (!hit) return point;
  const exits: Point[] = [
    { x: hit.x - 1, y },
    { x: hit.x + hit.w + 1, y },
    { x, y: hit.y - 1 },
    { x, y: hit.y + hit.h + 1 },
  ];
  const free = exits.filter((e) => onGround(e.x, e.y) && !rects.some((r) => inside(r, e.x, e.y)));
  const best = (free.length > 0 ? free : exits).reduce((a, b) => (Math.hypot(a.x - x, a.y - y) <= Math.hypot(b.x - x, b.y - y) ? a : b));
  // no free way out beside this rectangle: step out of it anyway and then out of whatever that landed in
  return free.length === 0 && depth < 4 && rects.some((r) => inside(r, best.x, best.y)) ? pushOut(best, rects, depth + 1) : best;
}

// The open ground the visitors roam: the whole plaza between the stalls' columns and the gate.
const ROAM = { cx: 165, cy: 98, maxX: 122, maxY: 36 };

// A visitor figure's place from its index and the time in seconds: a slow wander over the
// whole plaza (two sines with their own reach, speed and phase per figure), so the crowd
// is spread out and moves with no state. A place inside a stall or the tent is moved out.
export function visitorPosition(index: number, seconds: number): Point {
  const reachX = 40 + ((index * 37) % 83);
  const reachY = 14 + ((index * 13) % 23);
  const speedX = 0.018 + (index % 5) * 0.006; // slow: crossing the plaza takes about a minute
  const speedY = 0.022 + (index % 7) * 0.005;
  const phaseX = (index * 2.399963) % (Math.PI * 2); // golden angle spreads the figures
  const phaseY = (index * 1.618034 * Math.PI) % (Math.PI * 2);
  return pushOut({
    x: ROAM.cx + Math.min(reachX, ROAM.maxX) * Math.sin(speedX * seconds + phaseX),
    y: ROAM.cy + Math.min(reachY, ROAM.maxY) * Math.sin(speedY * seconds + phaseY),
  });
}

// The cats: each walks a loop of waypoints over the open ground and sits a while at each one.
// A cat's place depends only on the time, like a visitor's, so nothing about it is recorded.
export const CAT_NAMES = ["white", "black"] as const;
export type CatName = (typeof CAT_NAMES)[number];
export const isCatName = (value: unknown): value is CatName => typeof value === "string" && (CAT_NAMES as readonly string[]).includes(value);
export const CAT_SPEED = 6; // pixels per second: a stroll

export const CAT_ROUTES: Record<CatName, readonly Point[]> = {
  white: [{ x: 196, y: 111 }, { x: 228, y: 122 }, { x: 205, y: 131 }, { x: 165, y: 124 }, { x: 150, y: 120 }, { x: 186, y: 120 }, { x: 188, y: 92 }, { x: 226, y: 100 }],
  black: [{ x: 210, y: 113 }, { x: 222, y: 96 }, { x: 190, y: 90 }, { x: 120, y: 88 }, { x: 85, y: 96 }, { x: 120, y: 89 }, { x: 188, y: 94 }, { x: 186, y: 120 }, { x: 150, y: 128 }, { x: 186, y: 126 }],
};
const CAT_OFFSET: Record<CatName, number> = { white: 0, black: 53 };

export const isBlocked = (x: number, y: number): boolean => blocked(x, y);
export const isOnGround = (x: number, y: number): boolean => onGround(x, y);

// How long a cat sits at waypoint i: 20 to 32 seconds, a little different at every stop.
const sitSeconds = (cat: CatName, i: number): number => 20 + ((i * 5 + (cat === "white" ? 1 : 4)) % 13);

type CatLeg = { from: Point; to: Point; sit: number; walk: number };
// Which way a leg goes: 1 to the right, -1 to the left (a pure vertical leg keeps the right).
const facingOf = (leg: CatLeg): 1 | -1 => (leg.to.x < leg.from.x ? -1 : 1);
const legsOf = (cat: CatName): CatLeg[] => {
  const route = CAT_ROUTES[cat];
  return route.map((from, i) => {
    const to = route[(i + 1) % route.length]!;
    return { from, to, sit: sitSeconds(cat, i), walk: Math.hypot(to.x - from.x, to.y - from.y) / CAT_SPEED };
  });
};
const LEGS: Record<CatName, CatLeg[]> = { white: legsOf("white"), black: legsOf("black") };
const CYCLE: Record<CatName, number> = {
  white: LEGS.white.reduce((n, l) => n + l.sit + l.walk, 0),
  black: LEGS.black.reduce((n, l) => n + l.sit + l.walk, 0),
};

// Where a cat is at a time, whether it is sitting (not walking), which way it faces, and which stop
// (waypoint) it is at or has last left: the stop decides if it sits up or lies down there.
export type CatState = Point & { sitting: boolean; facing: 1 | -1; stop: number };
export function catPosition(cat: CatName, seconds: number): CatState {
  let t = (((seconds + CAT_OFFSET[cat]) % CYCLE[cat]) + CYCLE[cat]) % CYCLE[cat];
  const legs = LEGS[cat];
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i]!;
    const facing = facingOf(leg);
    if (t < leg.sit) return { ...pushOut(leg.from), sitting: true, facing, stop: i };
    t -= leg.sit;
    if (t < leg.walk) {
      const f = t / leg.walk;
      return { ...pushOut({ x: leg.from.x + (leg.to.x - leg.from.x) * f, y: leg.from.y + (leg.to.y - leg.from.y) * f }), sitting: false, facing, stop: i };
    }
    t -= leg.walk;
  }
  return { ...pushOut(CAT_ROUTES[cat][0]!), sitting: true, facing: facingOf(legs[0]!), stop: 0 };
}

// The picture of a cat: walking, sitting up or lying down (each cat has all three in the atlas, cut
// from its own sheets by build_assets.py). A petted cat lies down for it, one at rest sits up at one
// stop and lies at the next.
export type CatPose = "walk" | "sit" | "lie";
export const catPose = (now: { sitting: boolean; petted: boolean; stop: number }): CatPose => (now.petted ? "lie" : !now.sitting ? "walk" : now.stop % 2 === 0 ? "sit" : "lie");
export const catSprite = (cat: CatName, pose: CatPose): string =>
  pose === "walk" ? `prop_cat_${cat}_walk` : pose === "sit" ? (cat === "black" ? "prop_cat_black" : "prop_cat_white_sit") : cat === "white" ? "prop_cat_white" : "prop_cat_black_lie";

// The time at which a cat that is at time `t` of its clock next sets off: `t` itself when it is
// walking already, else the end of its sit. A cat that has had enough of petting jumps its clock there.
export function nextWalkStart(cat: CatName, t: number): number {
  const cycle = CYCLE[cat];
  const base = Math.floor((t + CAT_OFFSET[cat]) / cycle) * cycle - CAT_OFFSET[cat];
  let at = (t + CAT_OFFSET[cat]) - Math.floor((t + CAT_OFFSET[cat]) / cycle) * cycle;
  let start = 0;
  for (const leg of LEGS[cat]) {
    if (at < start + leg.sit) return base + start + leg.sit + 0.01; // a hair past the end of the sit
    if (at < start + leg.sit + leg.walk) return t;
    start += leg.sit + leg.walk;
  }
  return t;
}

// Where an elf stands to pet a cat: beside it, to its left.
export const besideCat = (place: Point): Point => ({ x: place.x - 8, y: place.y + 1 });

// One step toward a target at `speed` pixels per second, never past it.
export function stepToward(position: Point, target: Point, speed: number, dt: number): Point {
  const dx = target.x - position.x;
  const dy = target.y - position.y;
  const distance = Math.hypot(dx, dy);
  const step = speed * dt;
  if (distance <= step || distance === 0) return { x: target.x, y: target.y };
  return { x: position.x + (dx / distance) * step, y: position.y + (dy / distance) * step };
}

// A step that never ends inside a solid: one that would is slid along the edge instead (or not taken).
function stepClear(from: Point, to: Point): Point {
  if (!isSolid(to.x, to.y)) return to;
  if (!isSolid(to.x, from.y)) return { x: to.x, y: from.y };
  if (!isSolid(from.x, to.y)) return { x: from.x, y: to.y };
  return from;
}

// Each walker's current place: newcomers start at the gate, everyone walks toward their target
// by the way round the stalls, the tent and the tree (never through them), and a walker that is
// no longer present is forgotten. `spawn` says where a newcomer first appears.
type Walk = { pos: Point; goal: Point; path: Point[] };

export class Walkers {
  private walks = new Map<string, Walk>();

  private nav = NAV;
  private clear = false;
  private standOff = 0;
  private zones: readonly Rect[] = []; // more ground to keep clear (round street musicians), besides the choir's zone
  private zonesKey = "";

  constructor(
    private readonly speed = 18,
    private readonly spawn: (target: Point) => Point = () => ({ ...GATE_ENTRY }),
  ) {}

  // Keep clear of the choir's zone (or stop doing so): every walker plans its way again.
  // `standOff`: how far from the zone the places to stand are kept as well (the paths only avoid the zone itself).
  setClear(on: boolean, standOff = 0): void {
    this.standOff = on ? standOff : 0;
    if (on === this.clear) return;
    this.clear = on;
    this.replan();
  }

  // Keep clear of these rectangles as well (or of none: an empty list). Every walker plans its way again when they change.
  setZones(zones: readonly Rect[]): void {
    const key = JSON.stringify(zones);
    if (key === this.zonesKey) return;
    this.zonesKey = key;
    this.zones = zones;
    this.replan();
  }

  private replan(): void {
    this.nav = this.zones.length === 0 ? (this.clear ? NAV_CHOIR : NAV) : buildGrid(WIDTH, HEIGHT, 2, (x, y) => passable(x, y) && !(this.clear && inside(CHOIR_ZONE, x, y)) && !this.zones.some((z) => inside(z, x, y)));
    for (const walk of this.walks.values()) walk.path = findPath(this.nav, walk.pos, walk.goal);
  }

  update(targets: ReadonlyMap<string, Point>, dt: number): Map<string, Point> {
    for (const id of [...this.walks.keys()]) if (!targets.has(id)) this.walks.delete(id);
    for (const [id, wanted] of targets) {
      let target = isSolid(wanted.x, wanted.y) ? pushOut(wanted, SOLIDS) : wanted; // never aim for a spot inside a stall
      if (this.zones.some((z) => inside(z, target.x, target.y))) target = pushOut(target, [...this.zones, ...SOLIDS]); // nor close to a musician
      if (this.clear) {
        const keep: Rect = { x: CHOIR_ZONE.x - this.standOff, y: CHOIR_ZONE.y - this.standOff, w: CHOIR_ZONE.w + 2 * this.standOff, h: CHOIR_ZONE.h + 2 * this.standOff };
        if (inside(keep, target.x, target.y)) target = pushOut(target, [keep, ...SOLIDS]);
      }
      let walk = this.walks.get(id);
      if (!walk) {
        walk = { pos: this.spawn(target), goal: target, path: findPath(this.nav, this.spawn(target), target) };
        this.walks.set(id, walk);
      } else if (Math.hypot(target.x - walk.goal.x, target.y - walk.goal.y) > 3) {
        walk.goal = target;
        walk.path = findPath(this.nav, walk.pos, target);
      }
      // a little drift of the target, or no way found at all: the last bit is a straight hop
      if (walk.path.length === 0 && (walk.pos.x !== target.x || walk.pos.y !== target.y)) walk.path = [target];
      let left = this.speed * dt;
      while (left > 0 && walk.path.length > 0) {
        const next = walk.path[0]!;
        const distance = Math.hypot(next.x - walk.pos.x, next.y - walk.pos.y);
        if (distance <= left) {
          walk.pos = { x: next.x, y: next.y };
          walk.path.shift();
          left -= distance;
        } else {
          walk.pos = stepClear(walk.pos, stepToward(walk.pos, next, left, 1));
          left = 0;
        }
      }
    }
    return new Map([...this.walks].map(([id, walk]) => [id, { ...walk.pos }]));
  }
}

// Which way each figure faces: the way it last walked sideways. The pictures are drawn facing right (1),
// so a figure walking left (-1) is drawn mirrored. A turn needs half a pixel of walking the other way, so a
// figure that shuffles or whose path wobbles does not flicker; one that stands still keeps its facing.
const TURN_DISTANCE = 0.5;
export type Facing = 1 | -1;
export class Facings {
  private state = new Map<string, { dir: Facing; extreme: number }>();

  update(places: ReadonlyMap<string, Point>): Map<string, Facing> {
    for (const id of [...this.state.keys()]) if (!places.has(id)) this.state.delete(id);
    const result = new Map<string, Facing>();
    for (const [id, { x }] of places) {
      const was = this.state.get(id);
      if (!was) {
        this.state.set(id, { dir: 1, extreme: x });
      } else if (was.dir === 1) {
        if (x > was.extreme) was.extreme = x;
        else if (was.extreme - x >= TURN_DISTANCE) this.state.set(id, { dir: -1, extreme: x });
      } else if (x < was.extreme) {
        was.extreme = x;
      } else if (x - was.extreme >= TURN_DISTANCE) {
        this.state.set(id, { dir: 1, extreme: x });
      }
      result.set(id, this.state.get(id)!.dir);
    }
    return result;
  }
}

// The visitors: each wanders along its own slow loop (visitorPosition) and walks after it, round
// the obstacles, so none goes through a stall.
export const VISITOR_SPEED = 14;
export class Crowd {
  private readonly walkers = new Walkers(VISITOR_SPEED, (target) => ({ ...target }));

  // `audience`: places where the first visitors stand instead of wandering (a choir is singing); the ground round
  // the singers is kept clear while it is given.
  update(count: number, seconds: number, dt: number, audience?: readonly Point[], zones: readonly Rect[] = []): Point[] {
    this.walkers.setClear(audience !== undefined);
    this.walkers.setZones(zones);
    const targets = new Map<string, Point>();
    for (let i = 0; i < count; i++) targets.set(`v${i}`, audience?.[i] ?? visitorPosition(i, seconds));
    const places = this.walkers.update(targets, dt);
    return Array.from({ length: count }, (_, i) => places.get(`v${i}`)!);
  }
}
