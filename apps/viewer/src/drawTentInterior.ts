import { HEIGHT, WIDTH } from "./layout.js";
import { PALETTE } from "./palette.js";
import { drawSprite, type SpriteAtlas } from "./sprites.js";
import { TENT_REGIONS, liveHearts, sandLeft, HEART_SECONDS, type TentState } from "./tent.js";

type Ctx = CanvasRenderingContext2D;

const CURTAIN = "#6a2d9a";
const CURTAIN_DARK = "#4a1f73";
const WALL = "#2a1248";
const CLOTH = "#8a3f9a";
const CLOTH_DARK = "#6b2f7c";
const CAT = "#1d1426";
const HAIR = "#d9a066";
const SHAWL = "#4a2a70";

function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function lantern(ctx: Ctx, x: number, y: number, seconds: number): void {
  rect(ctx, PALETTE.woodDark, x + 5, y - 22, 1, 22); // chain
  rect(ctx, PALETTE.wood, x, y, 12, 3);
  rect(ctx, PALETTE.window, x + 1, y + 3, 10, 14);
  rect(ctx, Math.sin(seconds * 5 + x) > 0.8 ? PALETTE.goldGlow : PALETTE.lantern, x + 4, y + 6, 4, 8);
  rect(ctx, PALETTE.wood, x, y + 17, 12, 3);
}

function star(ctx: Ctx, x: number, y: number, seconds: number): void {
  const c = Math.sin(seconds * 2 + x) > 0 ? PALETTE.gold : PALETTE.goldGlow;
  rect(ctx, c, x - 1, y - 3, 3, 7);
  rect(ctx, c, x - 3, y - 1, 7, 3);
}

function drawTeller(ctx: Ctx): void {
  rect(ctx, PALETTE.woodDark, 92, 78, 22, 60); // chair back
  rect(ctx, SHAWL, 98, 94, 38, 42); // shawl and body
  rect(ctx, PALETTE.gold, 104, 104, 2, 2);
  rect(ctx, PALETTE.gold, 118, 112, 2, 2);
  rect(ctx, HAIR, 100, 66, 26, 24); // hair
  rect(ctx, "#f3c9a0", 105, 72, 16, 18); // face
  rect(ctx, "#2b1b14", 108, 78, 2, 2); // eyes
  rect(ctx, "#2b1b14", 116, 78, 2, 2);
  rect(ctx, "#b5483f", 109, 84, 8, 1); // smile
  rect(ctx, "#3d2362", 104, 62, 16, 6); // hair bow
  rect(ctx, "#f3c9a0", 124, 96, 14, 6); // hand on chin... resting on the table
}

function drawBall(ctx: Ctx, seconds: number): void {
  const r = TENT_REGIONS.ball;
  rect(ctx, PALETTE.plum, r.x + 8, r.y + 32, 24, 8); // stand
  const pulse = Math.sin(seconds * 2) > 0 ? "#b58cff" : "#c9a4ff";
  for (let row = 0; row < 32; row++) {
    const half = Math.round(Math.sqrt(Math.max(0, 16 * 16 - (row - 16) * (row - 16))));
    rect(ctx, row < 8 ? "#d9c2ff" : pulse, r.x + 20 - half, r.y + row, half * 2, 1);
  }
  rect(ctx, "#f4ecff", r.x + 26, r.y + 8, 3, 3); // gleam
  rect(ctx, PALETTE.goldGlow, r.x + 14, r.y + 10, 6, 14); // moon
  rect(ctx, pulse, r.x + 17, r.y + 12, 6, 10);
}

function drawCat(ctx: Ctx, seconds: number): void {
  const r = TENT_REGIONS.cat;
  rect(ctx, CAT, r.x, r.y + 8, r.w, 14); // body
  rect(ctx, CAT, r.x + 2, r.y + 2, 14, 12); // head
  rect(ctx, CAT, r.x + 2, r.y, 3, 3); // ears
  rect(ctx, CAT, r.x + 13, r.y, 3, 3);
  rect(ctx, Math.sin(seconds * 0.7) > 0.9 ? CAT : PALETTE.gold, r.x + 5, r.y + 7, 3, 2); // eyes blink
  rect(ctx, Math.sin(seconds * 0.7) > 0.9 ? CAT : PALETTE.gold, r.x + 11, r.y + 7, 3, 2);
  rect(ctx, CAT, r.x + r.w - 4, r.y + 14 + Math.round(Math.sin(seconds * 3)), 8, 3); // tail
}

function drawCandles(ctx: Ctx, state: TentState, seconds: number): void {
  const r = TENT_REGIONS.candles;
  const candles = [
    { x: r.x, h: 12 },
    { x: r.x + 9, h: 22 },
    { x: r.x + 18, h: 8 },
  ];
  for (const [i, c] of candles.entries()) {
    const top = r.y + r.h - c.h;
    rect(ctx, PALETTE.cream, c.x, top, 6, c.h);
    if (state.candlesLit) {
      const flick = Math.round(Math.sin(seconds * 9 + i * 2));
      rect(ctx, PALETTE.gold, c.x + 2, top - 5 + flick, 2, 4);
      rect(ctx, PALETTE.goldGlow, c.x + 2, top - 3 + flick, 2, 2);
    } else {
      rect(ctx, PALETTE.stone, c.x + 2, top - 7 - Math.floor((seconds * 6 + i * 5) % 6), 1, 2); // smoke
    }
  }
}

function drawHourglass(ctx: Ctx, state: TentState, seconds: number): void {
  const r = TENT_REGIONS.hourglass;
  rect(ctx, PALETTE.wood, r.x, r.y, r.w, 3);
  rect(ctx, PALETTE.wood, r.x, r.y + r.h - 3, r.w, 3);
  rect(ctx, PALETTE.snowShade, r.x + 3, r.y + 3, r.w - 6, r.h - 6); // glass
  const left = sandLeft(state, seconds);
  const top = Math.round(left * 8);
  rect(ctx, PALETTE.gold, r.x + 4, r.y + 3 + (8 - top), r.w - 8, top); // upper sand
  rect(ctx, PALETTE.gold, r.x + 4, r.y + r.h - 4 - Math.round((1 - left) * 8), r.w - 8, Math.round((1 - left) * 8)); // lower
  if (left > 0 && left < 1) rect(ctx, PALETTE.gold, r.x + r.w / 2 - 0.5, r.y + 11, 1, 5); // falling thread
}

function drawHearts(ctx: Ctx, state: TentState, seconds: number): void {
  for (const h of liveHearts(state, seconds)) {
    const age = (seconds - h.bornAt) / HEART_SECONDS;
    const x = h.x + Math.round(Math.sin(age * 8) * 2);
    const y = TENT_REGIONS.cat.y - age * 28;
    rect(ctx, PALETTE.rose, x, y, 2, 2);
    rect(ctx, PALETTE.rose, x + 3, y, 2, 2);
    rect(ctx, PALETTE.rose, x, y + 1, 5, 2);
    rect(ctx, PALETTE.rose, x + 1, y + 3, 3, 1);
    rect(ctx, PALETTE.rose, x + 2, y + 4, 1, 1);
  }
}

// The Back button: the arrow pill from the sprite atlas, or a plain box with text when there is no atlas.
export function drawBack(ctx: Ctx, sprites?: SpriteAtlas): void {
  const r = TENT_REGIONS.back;
  if (sprites?.frames.has("ui_back")) {
    drawSprite(ctx, sprites, "ui_back", r.x + r.w / 2, r.y + r.h);
    return;
  }
  rect(ctx, PALETTE.panelBorder, r.x, r.y, r.w, r.h);
  rect(ctx, PALETTE.panel, r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  ctx.font = "7px monospace";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.cream;
  ctx.fillText("< Back", r.x + 5, r.y + r.h / 2);
}

// The fortune on a panel between the Back button and the player cards of the HUD (the cards start at x 262 of the 320), so it never runs
// under either; a long fortune is set a little smaller instead of wider.
export const FORTUNE_PANEL = { x: 36, w: 222 } as const;
function drawFortune(ctx: Ctx, fortune: string, y: number): void {
  const { x, w } = FORTUNE_PANEL;
  rect(ctx, PALETTE.panelBorder, x, y, w, 16);
  rect(ctx, PALETTE.panel, x + 1, y + 1, w - 2, 14);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = PALETTE.goldGlow;
  let size = 7;
  ctx.font = `${size}px monospace`;
  // measureText is missing in a test stand-in: then the text is simply drawn at full size
  while (size > 4 && typeof ctx.measureText === "function" && (ctx.measureText(fortune)?.width ?? 0) > w - 8) {
    size -= 0.5;
    ctx.font = `${size}px monospace`;
  }
  ctx.fillText(fortune, x + w / 2, y + 8.5);
}

// The inside as one picture, with the things you can touch drawn over it: lights down when the candles are out, a few
// sparks while the hourglass runs, hearts for the cat, and the fortune on a panel just under the top bar of the HUD.
function drawInsidePicture(ctx: Ctx, state: TentState, seconds: number, picture: CanvasImageSource, sprites?: SpriteAtlas): void {
  ctx.drawImage(picture, 0, 0, WIDTH, HEIGHT);
  if (!state.candlesLit) {
    ctx.fillStyle = "rgba(12, 4, 28, 0.5)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
  const left = sandLeft(state, seconds);
  if (left > 0 && left < 1) {
    const r = TENT_REGIONS.hourglass;
    for (let i = 0; i < 4; i++) {
      const age = (seconds * 0.8 + i * 0.25) % 1;
      rect(ctx, PALETTE.goldGlow, r.x + 2 + ((i * 7) % (r.w - 4)), r.y + r.h - age * (r.h + 10), 1, 1);
    }
  }
  drawHearts(ctx, state, seconds);
  if (state.fortune) drawFortune(ctx, state.fortune, 21);
  drawBack(ctx, sprites);
}

// The inside of the fortune-teller tent. The HUD is drawn over it by the caller. With the picture of the inside it is
// drawn from that; until it has loaded, from rectangles.
export function drawTentInterior(ctx: Ctx, state: TentState, seconds: number, sprites?: SpriteAtlas, picture?: CanvasImageSource): void {
  if (picture) return drawInsidePicture(ctx, state, seconds, picture, sprites);
  rect(ctx, WALL, 0, 0, WIDTH, HEIGHT);
  // stars in the dark behind the curtains
  for (let i = 0; i < 24; i++) rect(ctx, PALETTE.goldGlow, (i * 53) % WIDTH, 22 + ((i * 37) % 70), 1, 1);
  // curtains with fringe
  for (const side of [0, 1]) {
    const x = side === 0 ? 0 : WIDTH - 52;
    for (let i = 0; i < 52; i++) {
      rect(ctx, i % 8 < 4 ? CURTAIN : CURTAIN_DARK, x + i, 0, 1, 20 + Math.round((1 - Math.abs(i - 26) / 26) * 120) * (side === 0 ? 1 : 1));
    }
    rect(ctx, PALETTE.gold, x, 0, 52, 3);
  }
  rect(ctx, PALETTE.gold, 0, 20, WIDTH, 2); // valance fringe
  for (let x = 0; x < WIDTH; x += 4) rect(ctx, PALETTE.gold, x, 22, 1, 3);

  lantern(ctx, 60, 36, seconds);
  lantern(ctx, 250, 36, seconds);
  star(ctx, 150, 36, seconds);
  star(ctx, 180, 48, seconds);
  star(ctx, 210, 34, seconds);
  star(ctx, 40, 80, seconds);

  // a glimpse of the snowy plaza through the opening
  rect(ctx, "#3b2d6b", 268, 70, 34, 70);
  rect(ctx, PALETTE.window, 274, 90, 12, 10);
  rect(ctx, PALETTE.snow, 268, 68, 34, 4);

  drawTeller(ctx);

  // the table
  rect(ctx, CLOTH, 80, 132, 190, 48);
  for (let x = 84; x < 266; x += 14) rect(ctx, CLOTH_DARK, x, 150, 6, 4);
  rect(ctx, PALETTE.gold, 80, 132, 190, 2);

  // things on the table
  drawCandles(ctx, state, seconds);
  drawBall(ctx, seconds);
  drawHourglass(ctx, state, seconds);
  drawCat(ctx, seconds);
  // the stack of books
  rect(ctx, PALETTE.roof, 246, 120, 24, 8);
  rect(ctx, PALETTE.woodDark, 248, 128, 22, 6);
  rect(ctx, "#d58bd0", 252, 112, 8, 8); // crystals

  // a basket and a broom at the left edge
  rect(ctx, PALETTE.wood, 24, 134, 32, 30);
  rect(ctx, PALETTE.woodDark, 24, 144, 32, 2);
  rect(ctx, PALETTE.green, 30, 124, 4, 10);
  rect(ctx, "#b58cff", 40, 128, 6, 6);
  rect(ctx, PALETTE.gold, 10, 84, 3, 70); // broom handle
  rect(ctx, PALETTE.goods[1]!, 4, 150, 14, 24); // straw

  drawHearts(ctx, state, seconds);

  if (state.fortune) drawFortune(ctx, state.fortune, 40);

  drawBack(ctx, sprites);
}
