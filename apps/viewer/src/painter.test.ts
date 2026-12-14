import { describe, expect, it } from "vitest";
import { ElfPainter } from "./painter";
import type { SpriteAtlas } from "./sprites";

function fakeCanvas(width: number, height: number, source: Uint8ClampedArray) {
  const data = new Uint8ClampedArray(source);
  const ctx = {
    drawImage: () => {},
    getImageData: () => ({ data }),
    putImageData: () => {},
  };
  return { width, height, getContext: () => ctx, data } as unknown as HTMLCanvasElement & { data: Uint8ClampedArray };
}

const atlas = (frames: string[]): SpriteAtlas => ({
  image: {} as CanvasImageSource,
  scale: 5,
  frames: new Map(frames.map((n) => [n, { x: 0, y: 0, w: 1, h: 1, dw: 1, dh: 1 }])),
});

describe("ElfPainter", () => {
  const green = new Uint8ClampedArray([120, 140, 80, 255]);
  const hatMask = new Uint8ClampedArray([255, 0, 0, 255]);
  const makeFactory = () => {
    let made = 0;
    // the first canvas of a look reads the masks, the others read the elf's pixels
    const make = (w: number, h: number) => {
      made++;
      return fakeCanvas(w, h, made % 2 === 1 ? hatMask : green);
    };
    return { make, count: () => made };
  };

  it("makes a recoloured picture of the avatar's look", () => {
    const f = makeFactory();
    const painter = new ElfPainter(atlas(["elf_0"]), {} as CanvasImageSource, f.make);
    const out = painter.paint({ look: 0, hat: 3, scarf: 0, coat: 0 }) as unknown as { data: Uint8ClampedArray } | undefined;
    expect(out).toBeDefined();
    expect(Array.from(out!.data.slice(0, 3))).not.toEqual([120, 140, 80]);
  });

  it("makes each combination once and keeps it", () => {
    const f = makeFactory();
    const painter = new ElfPainter(atlas(["elf_0"]), {} as CanvasImageSource, f.make);
    const a = painter.paint({ look: 0, hat: 3, scarf: 0, coat: 0 });
    const made = f.count();
    expect(painter.paint({ look: 0, hat: 3, scarf: 0, coat: 0 })).toBe(a);
    expect(f.count()).toBe(made);
    expect(painter.paint({ look: 0, hat: 4, scarf: 0, coat: 0 })).not.toBe(a);
  });

  it("gives nothing for a look the atlas does not have", () => {
    const painter = new ElfPainter(atlas(["elf_0"]), {} as CanvasImageSource, (w, h) => fakeCanvas(w, h, green));
    expect(painter.paint({ look: 2, hat: 0, scarf: 0, coat: 0 })).toBeUndefined();
  });

  it("gives nothing, without throwing, when the pictures cannot be read", () => {
    const broken = () => ({ getContext: () => ({ drawImage: () => {}, getImageData: () => { throw new Error("tainted"); } }) }) as unknown as HTMLCanvasElement;
    const painter = new ElfPainter(atlas(["elf_0"]), {} as CanvasImageSource, broken);
    expect(painter.paint({ look: 0, hat: 0, scarf: 0, coat: 0 })).toBeUndefined();
  });
});
