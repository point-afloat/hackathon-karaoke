// Falling snow. A flake's place is a pure function of the clock, like a visitor's wander used to be, so
// nothing about it is stored or recorded and any two viewers show the same snow. Three layers give it depth:
// the far one is tiny, slow and drawn behind the figures; the middle and the near one are larger, faster and
// drawn over everything.
import { HEIGHT, WIDTH } from "./layout.js";

export type SnowLayer = "far" | "mid" | "near";
export type Flake = { sprite: string; x: number; y: number };

type LayerSpec = { count: number; sprites: readonly string[]; speed: readonly [number, number]; sway: readonly [number, number]; wind: number };

const names = (kind: string, n: number): string[] => Array.from({ length: n }, (_, i) => `snow_${kind}_${i}`);

// speed in logical pixels a second, sway the sideways swing in pixels, wind the steady drift to the right
export const SNOW_LAYERS: Readonly<Record<SnowLayer, LayerSpec>> = {
  far: { count: 70, sprites: names("small", 8), speed: [5, 8], sway: [1, 3], wind: 1.5 },
  mid: { count: 26, sprites: names("mid", 6), speed: [9, 13], sway: [2, 5], wind: 2.5 },
  near: { count: 9, sprites: names("big", 6), speed: [15, 21], sway: [3, 7], wind: 3.5 },
};

export const SNOW_MARGIN = 8; // a flake leaves the picture by this much before it starts again at the top
export const SNOW_NAMES: readonly string[] = [...names("big", 6), ...names("mid", 6), ...names("small", 8)];

const LAYER_SEED: Record<SnowLayer, number> = { far: 11, mid: 23, near: 37 };

// A number from 0 to 1 that always comes out the same for the same two inputs.
function unit(a: number, b: number): number {
  let h = (Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const between = (range: readonly [number, number], t: number): number => range[0] + (range[1] - range[0]) * t;
const wrap = (value: number, size: number): number => ((value % size) + size) % size;

// The flakes of one layer at a time. `density` from 0 to 1 thins the snow (the first flakes stay).
export function snowFlakes(layer: SnowLayer, seconds: number, density = 1): Flake[] {
  const spec = SNOW_LAYERS[layer];
  const seed = LAYER_SEED[layer];
  const count = Math.round(spec.count * Math.max(0, Math.min(1, density)));
  const spanX = WIDTH + 2 * SNOW_MARGIN;
  const spanY = HEIGHT + 2 * SNOW_MARGIN;
  const flakes: Flake[] = [];
  for (let i = 0; i < count; i++) {
    const speed = between(spec.speed, unit(seed, i * 5 + 1));
    const sway = between(spec.sway, unit(seed, i * 5 + 2));
    const phase = unit(seed, i * 5 + 3) * Math.PI * 2;
    const x0 = unit(seed, i * 5 + 4) * spanX;
    const y0 = unit(seed, i * 5 + 5) * spanY;
    const x = wrap(x0 + spec.wind * seconds, spanX) - SNOW_MARGIN + Math.sin(seconds * 0.9 + phase) * sway;
    const y = wrap(y0 + speed * seconds, spanY) - SNOW_MARGIN;
    flakes.push({ sprite: spec.sprites[Math.floor(unit(seed, i * 5 + 6) * spec.sprites.length)]!, x, y });
  }
  return flakes;
}
