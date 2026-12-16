import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The HUD pictures built by assets/build_ui.py: every name the page's CSS uses has to exist,
// with the size ui.json says it has.
const dir = resolve(dirname(fileURLToPath(import.meta.url)), "../assets/ui");

export const UI_PICTURES = [
  "clock_plate",
  "title_plate",
  "laurel_left",
  "laurel_right",
  "message_box",
  "frame_round",
  "frame_square",
  "tile_snowflake",
  "tile_briefcase",
  "tile_star",
  "tile_gear",
  "tile_coin",
  "tile_star_lit",
  "tile_star_dim",
  "icon_snowflake",
  "icon_briefcase",
  "icon_star",
  "icon_gear",
  "icon_coin",
  "signin",
] as const;

function pngSize(path: string): { w: number; h: number } {
  const bytes = readFileSync(path);
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");
  return { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) };
}

describe("the HUD pictures", () => {
  const description = JSON.parse(readFileSync(resolve(dir, "ui.json"), "utf8")) as {
    factor: number;
    images: Record<string, { w: number; h: number }>;
  };

  it("lists every picture the HUD needs, and nothing else", () => {
    expect(Object.keys(description.images).sort()).toEqual([...UI_PICTURES].sort());
  });

  it.each(UI_PICTURES)("has %s, with the size ui.json says", (name) => {
    const file = resolve(dir, `${name}.png`);
    expect(existsSync(file)).toBe(true);
    expect(pngSize(file)).toEqual(description.images[name]);
  });
});
