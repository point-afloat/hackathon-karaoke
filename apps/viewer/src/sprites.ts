// The sprite atlas: one image and a list of where each sprite is in it and how big it is
// in the scene. Made offline by assets/build_assets.py; every sprite is already at the
// device resolution (3 pixels per logical pixel), so drawing it is 1:1.

export type Frame = { x: number; y: number; w: number; h: number; dw: number; dh: number };
export type SpriteAtlas = { image: CanvasImageSource; scale: number; frames: ReadonlyMap<string, Frame> };

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

function parseFrame(value: unknown): Frame | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { x, y, w, h, dw, dh } = value as Record<string, unknown>;
  if (![x, y, w, h, dw, dh].every(isNumber)) return undefined;
  if ((w as number) <= 0 || (h as number) <= 0 || (dw as number) <= 0 || (dh as number) <= 0) return undefined;
  return { x: x as number, y: y as number, w: w as number, h: h as number, dw: dw as number, dh: dh as number };
}

// Bad frames are left out; a description without a usable scale or frame list is refused.
export function parseAtlas(image: CanvasImageSource, description: unknown): SpriteAtlas | undefined {
  if (typeof description !== "object" || description === null) return undefined;
  const { scale, frames } = description as { scale?: unknown; frames?: unknown };
  if (!isNumber(scale) || scale <= 0) return undefined;
  if (typeof frames !== "object" || frames === null || Array.isArray(frames)) return undefined;
  const parsed = new Map<string, Frame>();
  for (const [name, value] of Object.entries(frames)) {
    const frame = parseFrame(value);
    if (frame) parsed.set(name, frame);
  }
  return { image, scale, frames: parsed };
}

export type LoadDeps = {
  fetchJson: (url: string) => Promise<unknown>;
  loadImage: (url: string) => Promise<CanvasImageSource>;
};

// Both files must load; any failure gives no atlas, and the scene keeps its rectangles.
export async function loadAtlas(baseUrl: string, deps: LoadDeps): Promise<SpriteAtlas | undefined> {
  try {
    const [description, image] = await Promise.all([deps.fetchJson(`${baseUrl}/sprites.json`), deps.loadImage(`${baseUrl}/sprites.png`)]);
    return parseAtlas(image, description);
  } catch {
    return undefined;
  }
}

// Draws a sprite with its bottom centre at x, y (logical pixels). Unknown names draw nothing.
export function drawSprite(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, name: string, x: number, y: number): void {
  const f = atlas.frames.get(name);
  if (!f) return;
  ctx.drawImage(atlas.image, f.x, f.y, f.w, f.h, Math.round(x - f.dw / 2), Math.round(y - f.dh), f.dw, f.dh);
}

// Draws a sprite centred on x, y; for the round things that have no bottom, like a bulb.
export function drawSpriteCentered(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, name: string, x: number, y: number): void {
  const f = atlas.frames.get(name);
  if (!f) return;
  ctx.drawImage(atlas.image, f.x, f.y, f.w, f.h, Math.round(x - f.dw / 2), Math.round(y - f.dh / 2), f.dw, f.dh);
}

// The same, mirrored left to right around its centre: for a sprite drawn facing right that goes left.
export function drawSpriteMirrored(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, name: string, x: number, y: number): void {
  const f = atlas.frames.get(name);
  if (!f) return;
  const cx = Math.round(x);
  ctx.save();
  ctx.translate(cx, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(atlas.image, f.x, f.y, f.w, f.h, Math.round(-f.dw / 2), Math.round(y - f.dh), f.dw, f.dh);
  ctx.restore();
}

export const hasSprite = (atlas: SpriteAtlas, name: string): boolean => atlas.frames.has(name);
