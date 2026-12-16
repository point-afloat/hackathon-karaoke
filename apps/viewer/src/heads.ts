import type { Frame } from "./sprites.js";

// The head of an elf for the player cards: a square cut from the top of the elf's picture
// (hat and face). `frame` is where the elf is in the atlas; for a painted elf, which is a
// picture of its own, the origin is (0, 0).
export type SourceRect = { sx: number; sy: number; sw: number; sh: number };

export function headRect(frame: Pick<Frame, "w" | "h">, origin: { x: number; y: number } = { x: 0, y: 0 }): SourceRect {
  const sw = Math.min(frame.w * 0.8, frame.h);
  return { sx: origin.x + (frame.w - sw) / 2, sy: origin.y, sw, sh: sw };
}

type Draw = Pick<CanvasRenderingContext2D, "drawImage" | "clearRect">;

// Draws the head scaled to fill a square canvas of `size` pixels, hard-edged.
export function drawHead(ctx: Draw, source: CanvasImageSource, rect: SourceRect, size: number): void {
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(source, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, size, size);
}
