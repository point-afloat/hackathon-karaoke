import type { CatNow } from "./cats.js";
import type { Avatar } from "./avatar.js";
import type { ElfPainter } from "./painter.js";
import {
  GATE,
  GATE_DEPTH,
  GATE_SPRITE_FOOT,
  DECOS,
  FRONT_SLOTS,
  HEIGHT,
  HOUSES,
  LAMPS,
  STALL_SLOTS,
  OWNERS,
  ownerMirrored,
  TENT,
  TENT_DEPTH,
  TREE,
  TREE_BASE_Y,
  WIDTH,
  catPose,
  catPosition,
  catSprite,
  stallDepth,
  visitorPosition,
  type Facing,
  type CatName,
  type Point,
  type Rect,
} from "./layout.js";
import { PALETTE } from "./palette.js";
import { choirNotes, type ChoirFigure } from "./choir.js";
import { befanaSprite, type BefanaFigure } from "./befana.js";
import { circlePixels, sparkles, type StripesFigure } from "./stripesFound.js";
import type { MusicianFigure } from "./musician.js";
import { snowFlakes, type SnowLayer } from "./snow.js";
import { drawSprite, drawSpriteCentered, drawSpriteMirrored, type SpriteAtlas } from "./sprites.js";
import { BULB_NAMES, DEFAULT_TREE_SETTINGS, bulbPoint, shownStage, treeBulbs, wirePath, type TreeSettings, type ViewTree } from "./treeLights.js";
import type { SceneModel, SceneStall, SceneWorker } from "./sceneModel.js";

type Ctx = CanvasRenderingContext2D;

const MAX_TREE_LIGHTS = 48;
export const treeLightCount = (tick: number): number => Math.min(MAX_TREE_LIGHTS, Math.floor(tick / 20));

function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// A small deterministic pseudo-random number from an integer, for static decoration.
const noise = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function drawBackground(ctx: Ctx, seconds: number): void {
  rect(ctx, PALETTE.night, 0, 0, WIDTH, HEIGHT);
  rect(ctx, PALETTE.sky, 0, 0, WIDTH, 44);
  for (let i = 0; i < 40; i++) {
    const twinkle = Math.sin(seconds * 2 + i) > 0.6;
    rect(ctx, twinkle ? PALETTE.goldGlow : PALETTE.snowShade, noise(i) * WIDTH, noise(i + 99) * 36, 1, 1);
  }
  // cobblestones
  for (let y = 40; y < HEIGHT; y += 6) {
    for (let x = ((y / 6) % 2) * 4; x < WIDTH; x += 8) {
      rect(ctx, ((x / 8 + y / 6) | 0) % 3 === 0 ? PALETTE.cobbleA : PALETTE.cobbleB, x, y, 7, 5);
    }
  }
  // snow drifts along the edges
  for (let i = 0; i < 90; i++) {
    const edge = noise(i + 7) < 0.5;
    const x = edge ? noise(i) * 26 : WIDTH - noise(i) * 26;
    rect(ctx, PALETTE.snow, x, 40 + noise(i + 3) * 140, 2 + noise(i + 5) * 3, 1 + noise(i + 11) * 2);
  }
}

export function drawHouses(ctx: Ctx, seconds: number): void {
  HOUSES.forEach((h, i) => {
    rect(ctx, PALETTE.woodDark, h.x, h.y + 6, h.w, h.h - 6);
    rect(ctx, PALETTE.stoneDark, h.x, h.y + 6, h.w, 2);
    rect(ctx, PALETTE.snow, h.x - 1, h.y + 2, h.w + 2, 5); // snowy roof
    rect(ctx, PALETTE.snowShade, h.x - 1, h.y + 7, h.w + 2, 1);
    rect(ctx, PALETTE.stone, h.x + h.w - 8, h.y - 2, 4, 6); // chimney
    for (let w = 0; w < Math.max(1, Math.floor(h.w / 14)); w++) {
      const lit = noise(i * 7 + w) > 0.25 || Math.sin(seconds + i + w) > 0.95;
      rect(ctx, lit ? PALETTE.window : PALETTE.shutter, h.x + 4 + w * 12, h.y + 12, 6, 7);
    }
  });
}

export function drawTent(ctx: Ctx, seconds: number): void {
  const { x, y, w, h } = TENT;
  const rows = h - 8;
  for (let r = 0; r < rows; r++) {
    const half = Math.round(((r + 2) / rows) * (w / 2));
    rect(ctx, r % 4 < 2 ? PALETTE.roof : PALETTE.plum, x + w / 2 - half, y + 4 + r, half * 2, 1);
  }
  rect(ctx, PALETTE.gold, x + w / 2 - 1, y, 3, 3); // finial
  rect(ctx, PALETTE.goldGlow, x + 8, y + 6, 3, 3); // crescent
  const glow = 0.6 + 0.4 * Math.sin(seconds * 3);
  rect(ctx, glow > 0.8 ? PALETTE.rose : PALETTE.roof, x + w / 2 - 3, y + h - 12, 6, 6); // crystal ball
  rect(ctx, PALETTE.gold, x + w / 2 - 12, y + h - 8, 2, 4); // candles
  rect(ctx, PALETTE.gold, x + w / 2 + 10, y + h - 8, 2, 4);
}

export function drawLamps(ctx: Ctx, seconds: number): void {
  LAMPS.forEach((l, i) => {
    rect(ctx, PALETTE.woodDark, l.x, l.y, 2, 16);
    const flicker = Math.sin(seconds * 4 + i) > 0.9;
    rect(ctx, flicker ? PALETTE.goldGlow : PALETTE.lantern, l.x - 2, l.y - 5, 6, 6);
    rect(ctx, PALETTE.goldGlow, l.x, l.y - 3, 2, 2);
  });
}

// Strings of lights between the lamps.
export function drawGarlands(ctx: Ctx, seconds: number): void {
  const strings: [Point, Point][] = [
    [LAMPS[0]!, LAMPS[1]!],
    [LAMPS[2]!, LAMPS[3]!],
  ];
  for (const [a, b] of strings) {
    for (let i = 0; i <= 14; i++) {
      const f = i / 14;
      const sag = Math.sin(f * Math.PI) * 6;
      const on = Math.sin(seconds * 3 + i) > -0.4;
      rect(ctx, on ? (i % 2 ? PALETTE.gold : PALETTE.rose) : PALETTE.stone, a.x + (b.x - a.x) * f, a.y - 4 + sag, 1, 1);
    }
  }
}

export function drawGate(ctx: Ctx, seconds: number): void {
  const { x, y, w, h } = GATE;
  rect(ctx, PALETTE.stoneDark, x - 8, y + 4, 8, h - 4);
  rect(ctx, PALETTE.stoneDark, x + w, y + 4, 8, h - 4);
  rect(ctx, PALETTE.snow, x - 9, y + 2, 10, 3);
  rect(ctx, PALETTE.snow, x + w - 1, y + 2, 10, 3);
  for (let i = 0; i < w; i++) {
    const arch = Math.round(Math.sin((i / w) * Math.PI) * 8);
    rect(ctx, PALETTE.green, x + i, y + 4 - arch, 1, 4);
    if (i % 5 === 0) rect(ctx, Math.sin(seconds * 3 + i) > 0 ? PALETTE.gold : PALETTE.rose, x + i, y + 2 - arch, 1, 1);
  }
}

export function drawTree(ctx: Ctx, tick: number, seconds: number): void {
  const tiers = [
    { y: TREE.y - 28, half: 12 },
    { y: TREE.y - 14, half: 18 },
    { y: TREE.y, half: 24 },
  ];
  rect(ctx, PALETTE.woodDark, TREE.x - 3, TREE_BASE_Y - 6, 6, 8);
  rect(ctx, PALETTE.snow, TREE.x - 26, TREE_BASE_Y + 1, 52, 2);
  tiers.forEach((t, ti) => {
    for (let r = 0; r < 18; r++) {
      const half = Math.round(((r + 1) / 18) * t.half);
      rect(ctx, r % 5 === 4 ? PALETTE.greenDark : PALETTE.green, TREE.x - half, t.y + r, half * 2, 1);
    }
    rect(ctx, PALETTE.snow, TREE.x - 2 - ti, t.y + 1, 3 + ti, 1);
  });
  // lights spiral down the tree
  const lights = treeLightCount(tick);
  for (let i = 0; i < lights; i++) {
    const f = (i + 1) / MAX_TREE_LIGHTS;
    const y = TREE.y - 26 + f * 50;
    const half = 3 + f * 20;
    const x = TREE.x + Math.sin(i * 2.1) * half;
    const on = Math.sin(seconds * 3 + i * 1.7) > -0.5;
    rect(ctx, on ? (i % 3 === 0 ? PALETTE.rose : PALETTE.gold) : PALETTE.goldGlow, x, y, 2, 2);
  }
  // the star on top
  const pulse = Math.sin(seconds * 2) > 0 ? PALETTE.gold : PALETTE.goldGlow;
  rect(ctx, pulse, TREE.x - 2, TREE.y - 34, 5, 5);
  rect(ctx, pulse, TREE.x, TREE.y - 36, 1, 9);
  rect(ctx, pulse, TREE.x - 4, TREE.y - 32, 9, 1);
}

// Twinkling stars over a stall that is popular right now.
export function drawSparkles(ctx: Ctx, { x, y, w }: Rect, seconds: number): void {
  for (let i = 0; i < 4; i++) {
    const phase = Math.sin(seconds * 3 + i * 1.7);
    const sx = x + 4 + (i * w) / 4;
    const sy = y - 5 - Math.round((phase + 1) * 2);
    const color = phase > 0 ? PALETTE.goldGlow : PALETTE.gold;
    rect(ctx, color, sx, sy, 1, 3);
    rect(ctx, color, sx - 1, sy + 1, 3, 1);
  }
}

// A stall with its goods in proportion to the stock; a closed one has shutters.
export function drawStall(ctx: Ctx, area: Rect, stall: SceneStall | undefined, seconds: number): void {
  const { x, y, w, h } = area;
  rect(ctx, PALETTE.woodDark, x + 2, y + 10, w - 4, h - 10); // back
  for (let i = 0; i < w; i += 6) {
    rect(ctx, (i / 6) % 2 === 0 ? PALETTE.roof : PALETTE.roofStripe, x + i, y + 2, Math.min(6, w - i), 8);
  }
  rect(ctx, PALETTE.snow, x - 1, y, w + 2, 3);
  if (!stall) {
    rect(ctx, PALETTE.shutter, x + 3, y + 12, w - 6, h - 14); // shutters down
    for (let i = 0; i < w - 8; i += 4) rect(ctx, PALETTE.plum, x + 4 + i, y + 12, 1, h - 14);
    rect(ctx, PALETTE.gold, x + w / 2 - 1, y + h - 8, 3, 3); // a lock
    return;
  }
  rect(ctx, PALETTE.wood, x + 2, y + h - 8, w - 4, 6); // counter
  rect(ctx, PALETTE.window, x + 4, y + 13, w - 8, 3); // warm light behind
  const goods = Math.round(Math.max(0, Math.min(1, stall.fraction)) * 8);
  for (let i = 0; i < goods; i++) {
    rect(ctx, PALETTE.goods[i % PALETTE.goods.length]!, x + 4 + i * 4.5, y + h - 12, 3, 4);
  }
  if (stall.low) drawLowSign(ctx, area, seconds);
}

// The little sign that bobs above a stall that is nearly out of stock.
function drawLowSign(ctx: Ctx, { x, y, w }: Rect, seconds: number): void {
  const bob = Math.sin(seconds * 3) > 0 ? 0 : 1;
  rect(ctx, PALETTE.alert, x + w - 9, y - 9 + bob, 8, 8);
  rect(ctx, PALETTE.cream, x + w - 6, y - 7 + bob, 2, 3);
  rect(ctx, PALETTE.cream, x + w - 6, y - 3 + bob, 2, 1);
}

const STALL_LOOKS = 4;
// The two stalls at the back have their own look when a stall is open there: the stargazer's stall (globe, books, stars)
// on the left and the cheese stall on the right. With no stall in the slot they are the plain straight closed stall.
export const CHEESE_SLOT = 5;
export const CHEESE_SPRITE = "stallx_5";
export const TOYS_SLOT = 3; // Wood & Toys: its own stall sprite (stall_toys, mirrored on the right side like the other angled stalls)
export const STARGAZER_SLOT = 4;
export const STARGAZER_SPRITE = "stallx_6";
// The owners wave now and then: they stand still most of the time, then raise a hand, wave, and lower it again, each owner at
// its own moment. A pure function of the clock.
export const OWNER_PERIOD = 6;
export const OWNER_WAVE_START = 4.6;
export const OWNER_FRAME_SECONDS = 0.45;
export function ownerSprite(slot: number, seconds: number): string {
  const t = (((seconds + slot * 1.7) % OWNER_PERIOD) + OWNER_PERIOD) % OWNER_PERIOD;
  const frame = t < OWNER_WAVE_START ? 0 : Math.min(3, 1 + Math.floor((t - OWNER_WAVE_START) / OWNER_FRAME_SECONDS));
  return frame === 0 ? `owner_${slot}` : `owner_${slot}_${frame}`;
}

// A warm lamp-coloured glow behind an owner and on the ground at their feet, so they stand out from the cobbles and the crowd.
// Stacked flat blocks, like the rest of the pixel art; it breathes very slowly, each owner at its own moment.
export const OWNER_GLOW = "255, 205, 120";
export function drawOwnerGlow(ctx: CanvasRenderingContext2D, x: number, y: number, seconds: number, slot: number): void {
  const k = 0.85 + 0.15 * Math.sin(seconds * 1.3 + slot * 2);
  // flat ellipses made of one-pixel rows: [alpha, centre above the feet, half width, half height]
  const ellipses: readonly (readonly [number, number, number, number])[] = [
    [0.1, 13, 12, 16],
    [0.1, 12, 8, 12],
    [0.14, 0, 14, 3],
    [0.16, 0, 9, 2],
  ];
  for (const [alpha, up, rx, ry] of ellipses) {
    ctx.fillStyle = `rgba(${OWNER_GLOW}, ${(alpha * k).toFixed(3)})`;
    for (let row = -ry; row < ry; row++) {
      const half = Math.round(rx * Math.sqrt(1 - ((row + 0.5) / ry) ** 2));
      if (half > 0) ctx.fillRect(Math.round(x - half), Math.round(y - up + row), half * 2, 1);
    }
  }
}

const FIXED_STALLS: ReadonlyMap<number, string> = new Map([[STARGAZER_SLOT, STARGAZER_SPRITE], [CHEESE_SLOT, CHEESE_SPRITE]]);
const FOLK = 39;
// The look of the visitor figure with this index. The first figures all differ: the 39 townsfolk, with Howl, Sophie and
// the man in the striped hat among them at fixed places, each of them there once and never again. Only when a market has more
// figures than looks do the ordinary townsfolk start over (the named three never do).
// The man in the striped hat comes later: he is only in the picture once the plaza is quite busy, and only ever one of him.
export const STRIPES_INDEX = 24;
const SPECIAL_AT: Readonly<Record<number, string>> = { 6: "folk_howl", 18: "folk_sophie", [STRIPES_INDEX]: "folk_stripes" };
const SPECIALS = Object.keys(SPECIAL_AT).length;
export function folkSprite(index: number): string {
  const special = SPECIAL_AT[index];
  if (special) return special;
  const before = Object.keys(SPECIAL_AT).filter((at) => Number(at) < index).length; // the places taken by named ones
  const ordinary = index - before;
  return `folk_${ordinary % FOLK}`;
}
export const DISTINCT_FOLK = FOLK + SPECIALS;

// A stall sprite: open for a stall in the slot, closed for an empty one, with the same
// look. The stock shows as a thin bar under the stall.
export function drawStallSprite(ctx: Ctx, atlas: SpriteAtlas, slot: number, area: Rect, stall: SceneStall | undefined): void {
  const state = stall ? "open" : "closed";
  const foot = { x: area.x + area.w / 2, y: area.y + area.h };
  const fixed = stall ? FIXED_STALLS.get(slot) : undefined;
  if (fixed && atlas.frames.has(fixed)) {
    drawSprite(ctx, atlas, fixed, foot.x, foot.y);
    return;
  }
  if (stall && slot === TOYS_SLOT) {
    const side = foot.x > WIDTH / 2 ? "_m" : "";
    if (atlas.frames.has(`stall_toys${side}`)) {
      drawSprite(ctx, atlas, `stall_toys${side}`, foot.x, foot.y);
      return;
    }
  }
  if (FRONT_SLOTS.has(slot)) {
    // the two at the back stand straight on; a different look from their neighbours
    drawSprite(ctx, atlas, `stallf_${state}_${(slot + 2) % STALL_LOOKS}`, foot.x, foot.y);
    return;
  }
  // drawn at an angle facing right; the stalls right of the middle are mirrored so they face the tree
  const mirrored = foot.x > WIDTH / 2 ? "_m" : "";
  drawSprite(ctx, atlas, `stall_${state}_${slot % STALL_LOOKS}${mirrored}`, foot.x, foot.y);
}

// The low-stock sign, drawn after every stall so a stall in front never covers it. The
// stock itself is not shown: only a stall that is nearly out says so.
export function drawStallMarks(ctx: Ctx, area: Rect, stall: SceneStall, seconds: number): void {
  if (stall.low) drawLowSign(ctx, area, seconds);
}

// The tree sprite with its string lights. A state with a recorded tree shows its commits as bulbs on a wire strung back and forth from the foot to the
// star, a row for each time slot. Nothing else hangs on the tree: no ornaments, they would clash with the lights. A state without a tree (a day
// recorded before trees were kept) shows the bare tree.
export function drawTreeSprite(ctx: Ctx, atlas: SpriteAtlas, tick: number, tree?: ViewTree, settings: TreeSettings = DEFAULT_TREE_SETTINGS, seconds = 0): void {
  const foot = TREE_BASE_Y + 2;
  drawSprite(ctx, atlas, "tree", TREE.x, foot);
  if (!tree) return;
  // the wire, a pixel at a time
  for (const line of wirePath(settings, TREE.x)) for (const pt of line) rect(ctx, PALETTE.woodDark, Math.round(pt.x), Math.round(pt.y), 1, 1);
  // the bulbs, the ones further down in front
  for (const bulb of [...treeBulbs(tree, settings)].sort((a, b) => a.slot - b.slot || a.player - b.player)) {
    const at = bulbPoint(bulb, settings, TREE.x);
    drawSpriteCentered(ctx, atlas, BULB_NAMES(bulb.player, shownStage(bulb, seconds)), at.x, at.y + 1); // hangs a little below the wire
  }
}

// Presents at the foot of the tree.
export function drawPresents(ctx: Ctx, atlas: SpriteAtlas): void {
  [-21, -13, 13, 21].forEach((dx, i) => drawSprite(ctx, atlas, `present_${i}`, TREE.x + dx, TREE_BASE_Y + 3 + (i % 2)));
}

export function drawVisitorSprite(ctx: Ctx, atlas: SpriteAtlas, index: number, seconds: number, place?: Point, facing: Facing = 1): void {
  const p = place ?? visitorPosition(index, seconds);
  const look = folkSprite(index);
  const name = atlas.frames.has(look) ? look : `folk_${index % FOLK}`;
  (facing < 0 ? drawSpriteMirrored : drawSprite)(ctx, atlas, name, p.x, p.y + (Math.sin(seconds * 3 + index) > 0 ? 0 : -1));
}

const idSum = (id: string): number => [...id].reduce((sum, c) => sum + c.charCodeAt(0), 0);

export const elfSprite = (level: number, id: string): string => (level >= 3 ? "elf_3" : level === 2 ? "elf_2" : idSum(id) % 2 === 0 ? "elf_0" : "elf_1");

// What is needed to draw an elf in its player's colours: the avatar and the painter that makes the picture.
export type ElfLook = { avatar: Avatar; painter: ElfPainter };

// The level badge over the head of an avatar elf: silver at level 2, gold at level 3, none at 1.
export function drawLevelBadge(ctx: Ctx, level: number, x: number, y: number): void {
  if (level < 2) return;
  const color = level >= 3 ? PALETTE.badgeGold : PALETTE.badgeSilver;
  rect(ctx, color, x - 1, y, 3, 1);
  rect(ctx, color, x, y - 1, 1, 3);
  if (level >= 3) rect(ctx, PALETTE.cream, x, y, 1, 1);
}

export function drawWorkerSprite(ctx: Ctx, atlas: SpriteAtlas, worker: SceneWorker, place: Point, seconds: number, look?: ElfLook, facing: Facing = 1): void {
  const walking = Math.hypot(place.x - worker.target.x, place.y - worker.target.y) > 1;
  const working = worker.status !== "idle" && !walking;
  // a player's own elf keeps its look at every level; one without an avatar is drawn by the old rule
  const painted = look?.painter.paint(look.avatar);
  const name = painted && look ? `elf_${look.avatar.look}` : elfSprite(worker.level, worker.id);
  const frame = atlas.frames.get(name);
  const height = frame?.dh ?? 24;
  const bob = walking || working ? (Math.sin(seconds * 5) > 0 ? 0 : -1) : 0;
  if (painted && frame) {
    const left = Math.round(place.x - frame.dw / 2);
    const top = Math.round(place.y + bob - frame.dh);
    if (facing < 0) {
      ctx.save();
      ctx.translate(left + frame.dw, 0); // mirrored around its own middle
      ctx.scale(-1, 1);
      ctx.drawImage(painted, 0, 0, frame.w, frame.h, 0, top, frame.dw, frame.dh);
      ctx.restore();
    } else {
      ctx.drawImage(painted, 0, 0, frame.w, frame.h, left, top, frame.dw, frame.dh);
    }
    drawLevelBadge(ctx, worker.level, Math.round(place.x + frame.dw / 2 - 1), Math.round(place.y + bob - frame.dh + 3));
  } else {
    (facing < 0 ? drawSpriteMirrored : drawSprite)(ctx, atlas, name, place.x, place.y + bob);
  }
  if (worker.treated) {
    // a treat shows as a twinkling star over the head, not as a box behind the elf
    const lit = Math.sin(seconds * 2) > 0 ? PALETTE.goldGlow : PALETTE.gold;
    rect(ctx, lit, place.x - 1, place.y - height - 6 + bob, 1, 5);
    rect(ctx, lit, place.x - 3, place.y - height - 4 + bob, 5, 1);
  }
  drawWorn(ctx, worker, place.x, place.y + bob, height, seconds, facing < 0 ? -1 : 1, atlas);
  if (worker.status === "releasing") {
    rect(ctx, PALETTE.releasing, place.x - 4, place.y - height - 3, 8, 1); // halo: this one is leaving
    rect(ctx, PALETTE.releasing, place.x - 4, place.y - height - 2, 1, 1);
    rect(ctx, PALETTE.releasing, place.x + 3, place.y - height - 2, 1, 1);
  }
  if (working) drawSprite(ctx, atlas, "prop_bubble", place.x + 9, place.y - height + 4 + bob);
}

// Hearts around a petted cat: a handful, each rising and starting over at another place near the cat.
export const PETTING_HEARTS = 5;
export function pettingHeartSpots(x: number, y: number, seconds: number): Point[] {
  return Array.from({ length: PETTING_HEARTS }, (_, k) => {
    const phase = seconds * 0.8 + k / PETTING_HEARTS;
    const round = Math.floor(phase);
    const rise = (phase - round) * 12;
    const side = ((round * 37 + k * 53) % 21) - 10; // a place beside or over the cat, new every round
    return { x: Math.round(x + side), y: Math.round(y - 8 - rise - ((round + k) % 3) * 2) };
  });
}

function drawHeart(ctx: Ctx, hx: number, hy: number): void {
  rect(ctx, PALETTE.rose, hx, hy, 2, 2);
  rect(ctx, PALETTE.rose, hx + 3, hy, 2, 2);
  rect(ctx, PALETTE.rose, hx, hy + 1, 5, 2);
  rect(ctx, PALETTE.rose, hx + 1, hy + 3, 3, 1);
  rect(ctx, PALETTE.rose, hx + 2, hy + 4, 1, 1);
}

// Cats and a pigeon about in the plaza. The cats are where `cats` puts them (their route by the
// clock, or still while petted); without it they are taken at the clock.
export function drawAnimals(ctx: Ctx, atlas: SpriteAtlas, seconds: number, cats?: ReadonlyMap<string, CatNow>): { y: number; draw: () => void }[] {
  const pigeonX = 118 + 24 * (0.5 + 0.5 * Math.sin(seconds * 0.12));
  const cat = (name: CatName): { y: number; draw: () => void } => {
    const at = catPosition(name, seconds);
    const now = cats?.get(name) ?? { place: at, sitting: at.sitting, petted: false, facing: at.facing, stop: at.stop };
    const { x, y } = now.place;
    const sprite = catSprite(name, catPose(now));
    return {
      y,
      draw: () => {
        (now.facing < 0 ? drawSpriteMirrored : drawSprite)(ctx, atlas, sprite, x, y);
        if (now.petted) for (const h of pettingHeartSpots(x, y, seconds)) drawHeart(ctx, h.x - 2, h.y);
      },
    };
  };
  return [
    cat("white"),
    cat("black"),
    { y: 131, draw: () => drawSprite(ctx, atlas, "prop_pigeon", pigeonX, 131 + (Math.sin(seconds * 4) > 0.8 ? -1 : 0)) },
  ];
}

type FigureLook = {
  coat: string;
  hair: string;
  hat?: string;
  marked?: boolean;
  bob?: number;
  glow?: boolean;
  level?: number;
};

// What an elf wears (bought at a stall; an id this viewer does not know draws nothing) and the sleepy look of a sluggish one, from the frame only.
// The real stars the star stalls sell, drawn as a telescope sees a star: a point of light with a soft glow around it and the four thin
// diffraction spikes of a reflector, on a patch of night sky, in the colour of the star's surface. Sirius A is a blue-white A1 star
// (about 9,900 K) and the brightest in the sky; it scintillates strongly, so it flickers quickly with a hint of colour. Polaris is a
// yellow-white F7 supergiant (about 6,000 K), a Cepheid that swells and fades a little over four days (here: slowly); it is the pole star.
export const STAR_LOOKS = {
  sirius: { core: "#ffffff", glow: "#a9c4ff", spike: "#cfe0ff", flicker: 9 },
  polaris: { core: "#fffdf5", glow: "#ffe3a0", spike: "#fff0c8", flicker: 1.1 },
} as const;

export function drawStar(ctx: Ctx, which: "sirius" | "polaris", x: number, y: number, seconds: number): void {
  const look = STAR_LOOKS[which];
  // brightness: scintillation for Sirius (quick, uneven), the slow pulse of a Cepheid for Polaris
  const unrest = which === "sirius" ? 0.6 + 0.4 * Math.abs(Math.sin(seconds * look.flicker) * Math.cos(seconds * 3.7)) : 0.8 + 0.2 * Math.sin(seconds * look.flicker);
  const reach = which === "sirius" ? 5 : 4; // the brighter star has the longer spikes
  const alpha = ctx.globalAlpha;
  // a patch of night sky, so the star shows on the pale street
  ctx.globalAlpha = alpha * 0.6;
  rect(ctx, "#0a0620", x - 3, y - 4, 7, 9);
  rect(ctx, "#0a0620", x - 4, y - 3, 9, 7);
  // the glow (the wings of the point-spread function): wider, fainter, round
  ctx.globalAlpha = alpha * 0.35 * unrest;
  rect(ctx, look.glow, x - 2, y - 2, 5, 5);
  ctx.globalAlpha = alpha * 0.6 * unrest;
  rect(ctx, look.glow, x - 1, y - 1, 3, 3);
  // the four diffraction spikes, fading with the distance from the core
  for (let d = 1; d <= reach; d++) {
    ctx.globalAlpha = alpha * unrest * (1 - (d - 1) / (reach + 1));
    rect(ctx, look.spike, x + d, y, 1, 1);
    rect(ctx, look.spike, x - d, y, 1, 1);
    rect(ctx, look.spike, x, y + d, 1, 1);
    rect(ctx, look.spike, x, y - d, 1, 1);
  }
  // the bright core
  ctx.globalAlpha = alpha;
  rect(ctx, look.core, x, y, 1, 1);
  // Sirius is a double: the faint white dwarf Sirius B sits close beside the glare of Sirius A
  if (which === "sirius") {
    ctx.globalAlpha = alpha * 0.55;
    rect(ctx, "#e8f0ff", x + 3, y - 2, 1, 1);
  }
  ctx.globalAlpha = alpha;
}

// `side` is which way a sprite elf faces (1 right, -1 left): the art is lopsided (head and body left of the frame's middle when it faces left),
// so the things worn are fitted to it. Without `side` (the plain figure) they are centred.
export function drawWorn(ctx: Ctx, worker: Pick<SceneWorker, "wears" | "sluggish">, x: number, y: number, height: number, seconds: number, side?: 1 | -1, atlas?: SpriteAtlas): void {
  const cx = Math.round(x);
  const top = Math.round(y - height);
  const s = side ?? 1;
  const hs = side === undefined ? 0 : 2 * s; // where the head and body are, from the middle (the art sits left of it when facing left)
  // the hat, the scarf and the lantern are pictures from the sheet of goods when the atlas has them (worn_<id>), anchored where the code
  // drawing below sits; without the atlas (the plain figure, a test) they are drawn from rectangles
  const picture = (id: string, px: number, bottom: number): boolean => {
    if (!atlas?.frames.has(`worn_${id}`)) return false;
    (s < 0 && side !== undefined ? drawSpriteMirrored : drawSprite)(ctx, atlas, `worn_${id}`, px, bottom);
    return true;
  };
  for (const id of worker.wears ?? []) {
    switch (id) {
      case "red_scarf": {
        if (picture(id, cx + hs, top + Math.round(height * 0.38) + 5)) break;
        // wound round the neck, just under the face, with one end hanging down in front
        const neck = top + Math.round(height * 0.38);
        rect(ctx, PALETTE.scarfRed, cx + hs - 3, neck, 6, 2);
        rect(ctx, PALETTE.cream, cx + hs - 3, neck + 1, 6, 1); // a pale stripe along the lower edge
        rect(ctx, PALETTE.scarfRed, cx + hs - 1, neck + 2, 2, 2);
        break;
      }
      case "green_hat": {
        if (picture(id, cx + hs + 1, top + 3)) break;
        // a knitted hat with a bobble, worn on top of the elf's own cap (which starts a little below the top of the picture): a tall
        // stepped cone of green with a pale brim and a cream pom-pom, each row on a dark rim so it shows against the elf's green
        const hx = cx + hs;
        const base = top + 3; // the row of the brim, on the top of the head
        const cone: [number, number, number][] = [
          [base - 5, 0, 2], // tip: row, left from the middle, width
          [base - 4, -1, 4],
          [base - 3, -1, 4],
          [base - 2, -2, 6],
          [base - 1, -2, 6],
        ];
        for (const [row, left, w] of cone) rect(ctx, PALETTE.panel, hx + left - 1, row, w + 2, 1);
        rect(ctx, PALETTE.panel, hx - 4, base, 8, 2); // the rim round the brim
        rect(ctx, PALETTE.panel, hx - 1, base - 8, 4, 3); // the rim of the pom-pom
        for (const [row, left, w] of cone) rect(ctx, PALETTE.hatGreen, hx + left, row, w, 1);
        rect(ctx, PALETTE.cream, hx - 3, base, 6, 1); // the brim
        rect(ctx, PALETTE.cream, hx, base - 7, 2, 2); // the pom-pom
        break;
      }
      case "wooden_horse": {
        if (picture(id, side === undefined ? cx + 7 : s > 0 ? cx + 7 : cx - 6, top + Math.round(height * 0.62) + 5)) break;
        // a toy rocking horse carried at the side: a wooden body on two curved rockers, a head with a mane and a tail
        const hand = top + Math.round(height * 0.62);
        const hx = side === undefined ? cx + 4 : s > 0 ? cx + 4 : cx - 8;
        rect(ctx, PALETTE.lanternWood, hx + 1, hand, 5, 2); // body
        rect(ctx, PALETTE.lanternWood, hx + 5, hand - 2, 2, 2); // neck and head
        rect(ctx, PALETTE.gold, hx + 4, hand - 2, 1, 2); // mane
        rect(ctx, PALETTE.lanternWood, hx, hand + 1, 1, 2); // tail
        rect(ctx, PALETTE.cream, hx + 6, hand - 2, 1, 1); // eye side of the muzzle
        rect(ctx, PALETTE.panel, hx, hand + 3, 7, 1); // the rocker
        break;
      }
      case "book_of_stars": {
        if (picture(id, side === undefined ? cx - 5 : s > 0 ? cx - 4 : cx + 5, top + Math.round(height * 0.55) + 6)) break;
        // a small book held at the other hip from the horse and lantern: a plum cover with a gold star and a cream page edge
        const bx = side === undefined ? cx - 6 : s > 0 ? cx - 5 : cx + 2;
        const by = top + Math.round(height * 0.55);
        rect(ctx, PALETTE.panel, bx, by, 4, 5); // the rim
        rect(ctx, PALETTE.scarfRed, bx + 1, by + 1, 2, 3); // the cover
        rect(ctx, PALETTE.gold, bx + 1, by + 2, 1, 1); // the star
        rect(ctx, PALETTE.cream, bx + 3, by + 1, 1, 3); // the pages
        break;
      }
      case "candle_lantern": {
        if (picture(id, side === undefined ? cx + 6 : s > 0 ? cx + 5 : cx - 4, top + Math.round(height * 0.55) + 5)) break;
        // hanging from the hand at the front: a handle, a brown frame and the candle's glow
        const hand = top + Math.round(height * 0.55);
        const lx = side === undefined ? cx + 4 : s > 0 ? cx + 3 : cx - 6;
        rect(ctx, PALETTE.lanternWood, lx + 1, hand - 1, 1, 1);
        rect(ctx, PALETTE.lanternWood, lx, hand, 3, 4);
        rect(ctx, PALETTE.goldGlow, lx + 1, hand + 1, 1, 2);
        break;
      }
      case "sirius":
      case "polaris":
        drawStar(ctx, id, cx + hs + (id === "sirius" ? 4 : -5), top - 9, seconds);
        break;
      default:
        break; // a cosmetic of a newer game: nothing to draw
    }
  }
  if (worker.sluggish) {
    // sleepy: a small "z" that drifts up and fades back, slowly
    const t = (seconds / 1.5) % 1;
    const zy = top - 3 - Math.round(t * 4);
    const zx = cx + 4 + Math.round(t * 2);
    rect(ctx, PALETTE.cream, zx, zy, 3, 1);
    rect(ctx, PALETTE.cream, zx + 1, zy + 1, 1, 1);
    rect(ctx, PALETTE.cream, zx, zy + 2, 3, 1);
  }
}

function drawFigure(ctx: Ctx, p: Point, look: FigureLook): void {
  const x = Math.round(p.x);
  const y = Math.round(p.y + (look.bob ?? 0));
  if (look.glow) rect(ctx, PALETTE.treatGlow, x - 5, y - 17, 11, 19); // a warm glow behind
  rect(ctx, PALETTE.shadow, x - 3, p.y + 1, 7, 2);
  rect(ctx, look.coat, x - 2, y - 6, 5, 6); // body
  rect(ctx, PALETTE.cream, x - 1, y - 10, 3, 4); // face
  rect(ctx, look.hair, x - 2, y - 11, 5, 2);
  if (look.hat) {
    rect(ctx, look.hat, x - 2, y - 12, 5, 2);
    rect(ctx, look.hat, x, y - 15, 2, 3); // pointed elf cap
  }
  if (look.level !== undefined && look.level >= 2) {
    // a little pin on the chest: silver for level 2, gold with a sparkle for level 3
    const pin = look.level >= 3 ? PALETTE.badgeGold : PALETTE.badgeSilver;
    rect(ctx, pin, x - 1, y - 5, 3, 1);
    rect(ctx, pin, x - 2, y - 4, 5, 1);
    rect(ctx, pin, x - 1, y - 3, 3, 1);
    if (look.level >= 3) rect(ctx, Math.sin(p.x + y) > 0 ? PALETTE.cream : PALETTE.badgeGold, x + 3, y - 7, 1, 1);
  }
  if (look.marked) {
    rect(ctx, PALETTE.releasing, x - 3, y - 17, 7, 1); // halo: this one is leaving
    rect(ctx, PALETTE.releasing, x - 3, y - 16, 1, 1);
    rect(ctx, PALETTE.releasing, x + 3, y - 16, 1, 1);
  }
}

export function drawVisitor(ctx: Ctx, index: number, seconds: number, place?: Point): void {
  const p = place ?? visitorPosition(index, seconds);
  drawFigure(ctx, p, {
    coat: PALETTE.coats[index % PALETTE.coats.length]!,
    hair: PALETTE.hair[(index * 3) % PALETTE.hair.length]!,
  });
}

export function drawWorker(ctx: Ctx, worker: SceneWorker, place: Point, seconds: number): void {
  const walking = Math.hypot(place.x - worker.target.x, place.y - worker.target.y) > 1;
  const working = worker.status !== "idle" && !walking;
  drawFigure(ctx, place, {
    coat: worker.status === "idle" ? PALETTE.elfGreen : PALETTE.elfRed,
    hair: PALETTE.hair[0]!,
    hat: PALETTE.elfRed,
    marked: worker.status === "releasing",
    glow: worker.treated,
    level: worker.level,
    bob: walking || working ? (Math.sin(seconds * 10) > 0 ? 0 : -1) : 0,
  });
  drawWorn(ctx, worker, place.x, place.y, 14, seconds);
}

const elfLookOf = (state: { avatars?: ReadonlyMap<string, Avatar>; painter?: ElfPainter }, id: string): ElfLook | undefined => {
  const avatar = state.avatars?.get(id);
  return avatar && state.painter ? { avatar, painter: state.painter } : undefined;
};

export type SceneState = {
  seconds: number;
  workerPlaces: ReadonlyMap<string, Point>;
  facing?: ReadonlyMap<string, Facing>; // which way each figure walks: worker ids and `v<index>` for visitors; missing means right
  snow?: number; // how hard it snows, 0 to 1 (with a sprite atlas that has the flakes); missing means 1
  musicians?: readonly MusicianFigure[]; // the street musicians now (from Musicians.update): drawn when the atlas has them
  stripesFound?: StripesFigure; // the man in the striped hat, found: his effect and walk (from FoundStripes.update)
  befana?: BefanaFigure; // La Befana now (from Befana.update): drawn with her own sprites, or a townsfolk figure standing in
  choir?: readonly ChoirFigure[]; // the singers now (from Choir.update): drawn when the atlas has them
  visitorPlaces?: readonly Point[]; // where the visitor figures walk now (from Crowd.update); else their wander loop
  // The picture of the square. Until it has loaded the ground is drawn from rectangles.
  background?: CanvasImageSource;
  // Stalls, tree, visitors and elves are drawn from this when it has loaded.
  sprites?: SpriteAtlas;
  // The elves of players who made an avatar, by worker id, and the painter that colours them.
  avatars?: ReadonlyMap<string, Avatar>;
  cats?: ReadonlyMap<string, CatNow>; // where the cats are (from Cats.update)
  treeSettings?: TreeSettings; // the tree's time line (start, end, slot length, wires); the defaults when missing
  painter?: ElfPainter;
};

function drawNote(ctx: Ctx, atlas: SpriteAtlas, n: { sprite: string; x: number; y: number; alpha: number }): void {
  const f = atlas.frames.get(n.sprite);
  if (!f) return;
  ctx.globalAlpha = n.alpha;
  ctx.drawImage(atlas.image, f.x, f.y, f.w, f.h, Math.round(n.x * 5 - (f.dw * 5) / 2) / 5, Math.round((n.y - f.dh) * 5) / 5, f.dw, f.dh);
  ctx.globalAlpha = 1;
}

// One layer of falling snow. Flakes sit on whole device pixels so they stay crisp as they move.
export function drawSnow(ctx: Ctx, atlas: SpriteAtlas, seconds: number, layer: SnowLayer, density = 1): void {
  for (const flake of snowFlakes(layer, seconds, density)) {
    const f = atlas.frames.get(flake.sprite);
    if (!f) continue;
    ctx.drawImage(atlas.image, f.x, f.y, f.w, f.h, Math.round(flake.x * 5) / 5, Math.round(flake.y * 5) / 5, f.dw, f.dh);
  }
}

export function drawScene(ctx: Ctx, model: SceneModel, state: SceneState): void {
  const { seconds, background, sprites } = state;
  if (background) ctx.drawImage(background, 0, 0, WIDTH, HEIGHT);
  else {
    drawBackground(ctx, seconds);
    drawHouses(ctx, seconds);
  }
  if (!background) {
    drawGate(ctx, seconds);
    drawLamps(ctx, seconds);
    drawGarlands(ctx, seconds);
  }

  // things that stand in the plaza are drawn back to front
  // Stalls and the tent are among them, sorted by their feet like everyone else: a figure behind a
  // stall is hidden by it, one in front stands over it.
  type Item = { y: number; draw: () => void };
  const structures: Item[] = [
    { y: TENT_DEPTH, draw: () => (sprites?.frames.has("tent") ? drawSprite(ctx, sprites, "tent", TENT.x + TENT.w / 2, TENT.y + TENT.h) : drawTent(ctx, seconds)) },
    ...STALL_SLOTS.map((slot, i): Item => ({
      y: stallDepth(i),
      draw: () => {
        const stall = model.stalls.find((s) => s.slot === i);
        if (sprites) drawStallSprite(ctx, sprites, i, slot.rect, stall);
        else drawStall(ctx, slot.rect, stall, seconds);
      },
    })),
  ];
  // the gate's frame goes over whoever is behind it; the walkers at its entry (and in front) over it
  if (sprites?.frames.has("gate") && background) structures.push({ y: GATE_DEPTH, draw: () => drawSprite(ctx, sprites, "gate", GATE_SPRITE_FOOT.x, GATE_SPRITE_FOOT.y) });
  // the owners of the open stalls, beside them, sorted by their feet
  // (an owner stands there only once the stall exists in the market: a closed market has none)
  if (sprites) {
    for (const slot of new Set(model.stalls.map((s) => s.slot))) {
      const at = OWNERS[slot];
      const name = ownerSprite(slot, seconds);
      if (at && sprites.frames.has(name)) structures.push({ y: at.y, draw: () => {
        drawOwnerGlow(ctx, at.x, at.y, seconds, slot);
        (ownerMirrored(slot) ? drawSpriteMirrored : drawSprite)(ctx, sprites, name, at.x, at.y);
      } });
    }
  }
  // the plaza's decorations, sorted by their feet like everything else
  if (sprites) for (const d of DECOS) if (sprites.frames.has(d.sprite)) structures.push({ y: d.y, draw: () => drawSprite(ctx, sprites, d.sprite, d.x, d.y) });
  const items: Item[] = sprites
    ? [...structures, { y: TREE_BASE_Y, draw: () => drawTreeSprite(ctx, sprites, model.tick, model.tree, state.treeSettings, seconds) }, { y: TREE_BASE_Y + 3, draw: () => drawPresents(ctx, sprites) }, ...drawAnimals(ctx, sprites, seconds, state.cats)]
    : [...structures, { y: TREE_BASE_Y, draw: () => drawTree(ctx, model.tick, seconds) }];
  // the choir's singers, sorted by their feet with everyone else
  const singers = state.choir ?? [];
  if (sprites) for (const f of singers) if (sprites.frames.has(`choir_${f.index}_${f.pose}`)) items.push({ y: f.place.y, draw: () => drawSprite(ctx, sprites, `choir_${f.index}_${f.pose}`, f.place.x, f.place.y) });
  // the street musicians, sorted by their feet with everyone else; a walking one bobs a little like a visitor
  const musicians = state.musicians ?? [];
  if (sprites) {
    for (const m of musicians) {
      const name = m.back && sprites.frames.has("musician_back") ? "musician_back" : `musician_${m.frame}`;
      if (!sprites.frames.has(name)) continue;
      const bob = m.playing || Math.sin(seconds * 8 + m.slot) > 0 ? 0 : -1;
      items.push({ y: m.place.y, draw: () => (m.facing < 0 ? drawSpriteMirrored : drawSprite)(ctx, sprites, name, m.place.x, m.place.y + bob) });
    }
  }
  // La Befana, sorted by her feet with everyone else
  if (sprites && state.befana) {
    const b = state.befana;
    const name = befanaSprite(b.pose, (n) => sprites.frames.has(n));
    if (sprites.frames.has(name)) items.push({ y: b.place.y, draw: () => drawSprite(ctx, sprites, name, b.place.x, b.place.y) });
  }
  for (let i = 0; i < model.visitorFigures; i++) {
    if (model.stripes && i === STRIPES_INDEX) continue; // found: he is gone from the crowd (the found figure below is his walk off)
    const place = state.visitorPlaces?.[i] ?? visitorPosition(i, seconds);
    items.push({ y: place.y, draw: () => (sprites ? drawVisitorSprite(ctx, sprites, i, seconds, place, state.facing?.get(`v${i}`)) : drawVisitor(ctx, i, seconds, place)) });
  }
  // the found man in the striped hat: hopping in his circle, then walking to the gate
  const found = state.stripesFound;
  if (sprites && found && sprites.frames.has("folk_stripes")) {
    items.push({ y: found.place.y, draw: () => (found.facing < 0 ? drawSpriteMirrored : drawSprite)(ctx, sprites, "folk_stripes", found.place.x, found.place.y - found.hop) });
  }
  for (const w of model.workers) {
    const place = state.workerPlaces.get(w.id) ?? w.target;
    items.push({ y: place.y, draw: () => (sprites ? drawWorkerSprite(ctx, sprites, w, place, seconds, elfLookOf(state, w.id), state.facing?.get(w.id)) : drawWorker(ctx, w, place, seconds)) });
  }
  // snow falls behind the figures at the far end and over them in front; stronger snow is a larger `snow`
  const snowing = sprites?.frames.has("snow_small_0") === true && (state.snow ?? 1) > 0;
  if (snowing) drawSnow(ctx, sprites!, seconds, "far", state.snow ?? 1);
  items.sort((a, b) => a.y - b.y).forEach((item) => item.draw());
  // the red circle round the found man and the sparkles that fly out of it, over everything but the snow
  if (found?.effect) {
    const centre = { x: found.place.x, y: found.place.y - 10 };
    for (const p of circlePixels(found.t, centre)) rect(ctx, "#e0362f", p.x, p.y, 1, 1);
    for (const s of sparkles(found.t, centre)) {
      ctx.globalAlpha = s.alpha;
      rect(ctx, PALETTE.goldGlow, s.x, s.y - 2, 1, 5);
      rect(ctx, PALETTE.goldGlow, s.x - 2, s.y, 5, 1);
      rect(ctx, PALETTE.cream, s.x, s.y, 1, 1);
      ctx.globalAlpha = 1;
    }
  }
  // the singers' notes float over everything but the snow
  if (sprites) for (const f of singers) if (f.singing) for (const n of choirNotes(f.index, f.place, seconds)) drawNote(ctx, sprites, n);
  // and the musicians' notes: the choir's notes, one set for each playing musician
  if (sprites) for (const m of musicians) if (m.playing) for (const n of choirNotes(10 + m.slot, m.place, seconds)) drawNote(ctx, sprites, n);
  if (snowing) {
    drawSnow(ctx, sprites!, seconds, "mid", state.snow ?? 1);
    drawSnow(ctx, sprites!, seconds, "near", state.snow ?? 1);
  }
  // The signs and sparkles of the stalls go over everything: a stall in front never covers them.
  if (sprites) model.stalls.forEach((s) => drawStallMarks(ctx, STALL_SLOTS[s.slot]!.rect, s, seconds));
  model.stalls.forEach((s) => {
    if (s.boosted) drawSparkles(ctx, STALL_SLOTS[s.slot]!.rect, seconds);
  });

}
