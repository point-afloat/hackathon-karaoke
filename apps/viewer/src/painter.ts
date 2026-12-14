import type { Avatar } from "./avatar.js";
import { recolor } from "./recolor.js";
import type { SpriteAtlas } from "./sprites.js";

// Makes the recoloured elf pictures. One offscreen canvas per combination of look and colours,
// made the first time it is asked for and kept: four players, four combinations.
export type MakeCanvas = (width: number, height: number) => HTMLCanvasElement;

export class ElfPainter {
  private readonly cache = new Map<string, HTMLCanvasElement | null>();
  private readonly maskData = new Map<number, Uint8ClampedArray | null>();

  constructor(
    private readonly atlas: SpriteAtlas,
    private readonly maskImage: CanvasImageSource,
    private readonly make: MakeCanvas,
  ) {}

  private masksOf(look: number): Uint8ClampedArray | undefined {
    if (this.maskData.has(look)) return this.maskData.get(look) ?? undefined;
    let data: Uint8ClampedArray | null = null;
    const frame = this.atlas.frames.get(`elf_${look}`);
    if (frame) {
      try {
        const canvas = this.make(frame.w, frame.h);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(this.maskImage, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
          data = ctx.getImageData(0, 0, frame.w, frame.h).data;
        }
      } catch {
        data = null; // a picture the browser will not let us read: the default elf is drawn
      }
    }
    this.maskData.set(look, data);
    return data ?? undefined;
  }

  // The elf of an avatar as a picture of its own (the size of its frame in the atlas), or
  // undefined when it cannot be made (no such look, masks missing or unreadable).
  paint(avatar: Avatar): HTMLCanvasElement | undefined {
    const key = `${avatar.look}:${avatar.hat}:${avatar.scarf}:${avatar.coat}`;
    if (this.cache.has(key)) return this.cache.get(key) ?? undefined;
    const made = this.build(avatar);
    this.cache.set(key, made ?? null);
    return made;
  }

  private build(avatar: Avatar): HTMLCanvasElement | undefined {
    const frame = this.atlas.frames.get(`elf_${avatar.look}`);
    const masks = this.masksOf(avatar.look);
    if (!frame || !masks) return undefined;
    try {
      const canvas = this.make(frame.w, frame.h);
      const ctx = canvas.getContext("2d");
      if (!ctx) return undefined;
      ctx.drawImage(this.atlas.image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
      const image = ctx.getImageData(0, 0, frame.w, frame.h);
      image.data.set(recolor(image.data, masks, avatar));
      ctx.putImageData(image, 0, 0);
      return canvas;
    } catch {
      return undefined;
    }
  }
}
