import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HEIGHT, WIDTH } from "./layout";
import { SNOW_LAYERS, SNOW_MARGIN, SNOW_NAMES, snowFlakes, type SnowLayer } from "./snow";

const LAYERS: SnowLayer[] = ["far", "mid", "near"];

describe("snowFlakes", () => {
  it("has the number of flakes the layer says, thinner with a lower density", () => {
    for (const layer of LAYERS) {
      expect(snowFlakes(layer, 10)).toHaveLength(SNOW_LAYERS[layer].count);
      expect(snowFlakes(layer, 10, 0.5)).toHaveLength(Math.round(SNOW_LAYERS[layer].count / 2));
      expect(snowFlakes(layer, 10, 0)).toHaveLength(0);
      expect(snowFlakes(layer, 10, 7)).toHaveLength(SNOW_LAYERS[layer].count); // more than 1 counts as 1
    }
  });

  it("is a pure function of the time: the same time gives the same snow", () => {
    for (const layer of LAYERS) expect(snowFlakes(layer, 123.456)).toEqual(snowFlakes(layer, 123.456));
  });

  it("keeps every flake on or just beyond the picture, at any time", () => {
    for (const layer of LAYERS) {
      const swing = SNOW_LAYERS[layer].sway[1];
      for (const t of [0, 1, 37.5, 600, 36000, 86400.25]) {
        for (const f of snowFlakes(layer, t)) {
          expect(f.x).toBeGreaterThanOrEqual(-SNOW_MARGIN - swing);
          expect(f.x).toBeLessThanOrEqual(WIDTH + SNOW_MARGIN + swing);
          expect(f.y).toBeGreaterThanOrEqual(-SNOW_MARGIN);
          expect(f.y).toBeLessThanOrEqual(HEIGHT + SNOW_MARGIN);
        }
      }
    }
  });

  it("falls: a flake is lower a moment later, and starts again at the top after leaving", () => {
    for (const layer of LAYERS) {
      const a = snowFlakes(layer, 100);
      const b = snowFlakes(layer, 100.5);
      const lower = a.filter((f, i) => b[i]!.y > f.y).length;
      expect(lower).toBeGreaterThan(a.length * 0.9); // only the ones that wrap in this instant are not
      const wrapped = a.filter((f, i) => b[i]!.y < f.y).length;
      expect(wrapped).toBeLessThanOrEqual(2);
    }
  });

  it("falls faster the nearer the layer", () => {
    const speed = (layer: SnowLayer) => SNOW_LAYERS[layer].speed[0];
    expect(speed("far")).toBeLessThan(speed("mid"));
    expect(speed("mid")).toBeLessThan(speed("near"));
    // and the flakes really do: the middle one moves further in a second than the far one
    const fall = (layer: SnowLayer) => {
      const a = snowFlakes(layer, 50);
      const b = snowFlakes(layer, 51);
      const moved = a.map((f, i) => b[i]!.y - f.y).filter((d) => d > 0);
      return moved.reduce((x, y) => x + y, 0) / moved.length;
    };
    expect(fall("mid")).toBeGreaterThan(fall("far"));
    expect(fall("near")).toBeGreaterThan(fall("mid"));
  });

  it("spreads the flakes over the whole picture, with several different looks", () => {
    for (const layer of LAYERS) {
      const flakes = snowFlakes(layer, 20);
      const quarters = new Set(flakes.filter((f) => f.x >= 0 && f.x < WIDTH && f.y >= 0 && f.y < HEIGHT).map((f) => `${Math.floor(f.x / (WIDTH / 2))}${Math.floor(f.y / (HEIGHT / 2))}`));
      if (layer !== "near") expect(quarters.size).toBe(4);
      expect(new Set(flakes.map((f) => f.sprite)).size).toBeGreaterThan(2);
    }
  });

  it("only names sprites that are in the atlas", () => {
    const { frames } = JSON.parse(readFileSync(new URL("../assets/scene/sprites.json", import.meta.url), "utf8")) as { frames: Record<string, unknown> };
    for (const name of SNOW_NAMES) expect(frames[name], name).toBeDefined();
    for (const layer of LAYERS) for (const f of snowFlakes(layer, 5)) expect(SNOW_NAMES).toContain(f.sprite);
  });
});
