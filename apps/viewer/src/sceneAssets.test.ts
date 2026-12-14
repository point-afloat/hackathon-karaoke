import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The elf masks built by assets/build_masks.py sit in the atlas's layout: same size as sprites.png,
// and, inside each elf's frame, marks for the hat (R), scarf (G) and coat (B) only.
const dir = resolve(dirname(fileURLToPath(import.meta.url)), "../assets/scene");
const size = (file: string) => {
  const png = readFileSync(resolve(dir, file));
  return { w: png.readUInt32BE(16), h: png.readUInt32BE(20) };
};

describe("scene/elf_masks.png", () => {
  it("is as large as the atlas, so a frame of the atlas is a frame of the masks", () => {
    expect(size("elf_masks.png")).toEqual(size("sprites.png"));
  });

  it("has four elf frames in the atlas listing", () => {
    const { frames } = JSON.parse(readFileSync(resolve(dir, "sprites.json"), "utf8")) as { frames: Record<string, { w: number; h: number }> };
    for (let i = 0; i < 4; i++) expect(frames[`elf_${i}`]).toBeDefined();
  });
});
