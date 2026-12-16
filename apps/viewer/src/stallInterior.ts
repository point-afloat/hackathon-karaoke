import { ownerSprite } from "./draw.js";
import { HEIGHT, WIDTH } from "./layout.js";
import { PALETTE } from "./palette.js";
import { drawBack } from "./drawTentInterior.js";
import type { SpriteAtlas } from "./sprites.js";

type Ctx = CanvasRenderingContext2D;

// What each stall is called inside (by slot, like the owners and the looks of the stalls).
export const STALL_NAMES: readonly string[] = ["Mulled Wine", "Gifts & Stars", "Bakery", "Wood & Toys", "Stars & Books", "Cheese"];

// What is known about the stall the viewer stepped into: its slot, and how full it is (1 for a stall that always shows its goods).
export type StallInside = { slot: number; fraction: number; boosted: boolean };

// The stalls whose inside is a picture (scene/stall_inside_<slot>.png, from assets/build_assets.py); the others get the placeholder.
export const STALL_PICTURES: ReadonlySet<number> = new Set([0, 1, 2, 3, 4, 5]);

// The stock of a stall with a picture: a slim upright bar on the left wall under the Back button, filling from the bottom; gold (brighter while the stall is boosted).
export const STOCK_BAR = { x: 3, y: 44, w: 5, h: 80 } as const;

export const OWNER_SCALE = 5;
export const SHELF_SLOTS = 8; // goods boxes on a shelf: as many as the stock fills of eight

// The inside as one picture (the owner, the counter and the goods are in it), with the stock as a slim bar and the Back button over it.
function drawInsidePicture(ctx: Ctx, stall: StallInside, picture: CanvasImageSource, sprites?: SpriteAtlas): void {
  ctx.drawImage(picture, 0, 0, WIDTH, HEIGHT);
  const b = STOCK_BAR;
  const fraction = Math.max(0, Math.min(1, stall.fraction));
  ctx.fillStyle = PALETTE.panelBorder;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
  ctx.fillStyle = stall.boosted ? PALETTE.goldGlow : PALETTE.gold;
  const inner = b.h - 2;
  const height = Math.round(inner * fraction);
  ctx.fillRect(b.x + 1, b.y + 1 + inner - height, b.w - 2, height);
  drawBack(ctx, sprites);
}

// Placeholder interior: a plank wall, a sign, two shelves with boxes that show the stock, the owner behind a counter. The
// pictures for each stall come later; the layout (owner, shelves, counter, Back) is what they will keep.
export function drawStallInterior(ctx: Ctx, stall: StallInside, seconds: number, sprites?: SpriteAtlas, picture?: CanvasImageSource): void {
  if (picture) return drawInsidePicture(ctx, stall, picture, sprites);
  const fill = (color: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  // back wall of planks, warm in the middle
  fill(PALETTE.woodDark, 0, 0, WIDTH, HEIGHT);
  for (let x = 0; x < WIDTH; x += 16) fill(x % 32 === 0 ? PALETTE.wood : "#5f3a2b", x, 0, 15, 124);
  ctx.fillStyle = "rgba(255, 198, 92, 0.18)";
  ctx.fillRect(0, 0, WIDTH, 124);
  // sign with the stall's name
  fill(PALETTE.panelBorder, 92, 26, 136, 18);
  fill(PALETTE.panel, 93, 27, 134, 16);
  ctx.font = "8px monospace";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = PALETTE.cream;
  ctx.fillText(STALL_NAMES[stall.slot] ?? "Stall", WIDTH / 2, 35);
  // two shelves with boxes: the stock fills them from the left
  const filled = Math.round(stall.fraction * SHELF_SLOTS);
  for (const [i, y] of [66, 96].entries()) {
    for (const x of [18, 218]) {
      fill(PALETTE.woodDark, x, y, 84, 4);
      for (let k = 0; k < 4; k++) {
        const n = i * 4 + k;
        fill(n < filled ? (stall.boosted ? PALETTE.goldGlow : PALETTE.gold) : "#3a2a3f", x + 4 + k * 20, y - 14, 14, 14);
      }
    }
  }
  // the owner, large, behind the counter
  const name = ownerSprite(stall.slot, seconds);
  const f = sprites?.frames.get(name);
  if (sprites && f) {
    const w = f.dw * OWNER_SCALE;
    const h = f.dh * OWNER_SCALE;
    ctx.drawImage(sprites.image, f.x, f.y, f.w, f.h, Math.round(WIDTH / 2 - w / 2), Math.round(132 - h), w, h);
  }
  // counter in front
  fill(PALETTE.wood, 0, 120, WIDTH, HEIGHT - 120);
  fill(PALETTE.woodDark, 0, 120, WIDTH, 3);
  for (let x = 0; x < WIDTH; x += 24) fill(PALETTE.woodDark, x, 123, 1, HEIGHT - 123);
  ctx.font = "6px monospace";
  ctx.fillStyle = PALETTE.cream;
  ctx.fillText("(the inside of this stall is still a placeholder)", WIDTH / 2, 141);
  drawBack(ctx, sprites);
}
