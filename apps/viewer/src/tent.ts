import { HEIGHT, WIDTH, type Point, type Rect } from "./layout.js";

export type Region = "ball" | "cat" | "candles" | "hourglass" | "back";

// Where things are inside the tent, in canvas coordinates: measured on the picture of the inside (scene/tent_inside.png),
// and used to find what a click hit and where the little effects are drawn.
export const TENT_REGIONS: Record<Region, Rect> = {
  ball: { x: 138, y: 95, w: 35, h: 39 },
  cat: { x: 83, y: 119, w: 54, h: 28 },
  candles: { x: 208, y: 95, w: 33, h: 52 },
  hourglass: { x: 187, y: 90, w: 20, h: 37 },
  back: { x: 6, y: 22, w: 34, h: 15 }, // the size of the Back button's picture
};

// Checked in this order: the first region holding the point wins.
const ORDER: Region[] = ["back", "ball", "hourglass", "cat", "candles"];

export const inRect = (p: Point, r: Rect): boolean =>
  p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;

export function hitTest(p: Point): Region | undefined {
  return ORDER.find((region) => inRect(p, TENT_REGIONS[region]));
}

// Maps a pointer position to canvas coordinates, whatever size the canvas is shown at.
export function canvasPoint(client: Point, box: { left: number; top: number; width: number; height: number }): Point {
  return {
    x: ((client.x - box.left) / box.width) * WIDTH,
    y: ((client.y - box.top) / box.height) * HEIGHT,
  };
}

export const FORTUNES: readonly string[] = [
  "A stranger will bring you warm bread before noon.",
  "The tree will remember who hung the first light.",
  "Beware of pigeons offering inspections.",
  "Your next idea is already waiting in the snow.",
  "Someone is about to restock the stall you worry about.",
  "A small thing you finish today will be loved on Friday.",
  "The cat knows. The cat will not tell.",
];

export const HOURGLASS_SECONDS = 4;

export type Heart = { x: number; bornAt: number };

export type TentState = {
  fortune: string | undefined;
  fortuneCount: number;
  candlesLit: boolean;
  hearts: Heart[];
  hourglassFlippedAt: number | undefined;
};

export const initialTent = (): TentState => ({
  fortune: undefined,
  fortuneCount: 0,
  candlesLit: true,
  hearts: [],
  hourglassFlippedAt: undefined,
});

// The state after a click on a region at the given time (seconds). "back" is the
// caller's business and changes nothing here.
export function click(state: TentState, region: Region, now: number): TentState {
  switch (region) {
    case "ball":
      return {
        ...state,
        fortune: FORTUNES[state.fortuneCount % FORTUNES.length]!,
        fortuneCount: state.fortuneCount + 1,
      };
    case "cat": {
      const r = TENT_REGIONS.cat;
      const n = state.hearts.length;
      return { ...state, hearts: [...state.hearts, { x: r.x + 10 + ((n * 13) % 24), bornAt: now }] };
    }
    case "candles":
      return { ...state, candlesLit: !state.candlesLit };
    case "hourglass":
      return { ...state, hourglassFlippedAt: now };
    case "back":
      return state;
  }
}

export const HEART_SECONDS = 1.6;

// Hearts that are still rising, for drawing; the state keeps only the live ones.
export const liveHearts = (state: TentState, now: number): Heart[] =>
  state.hearts.filter((h) => now - h.bornAt < HEART_SECONDS);

// How much sand is still in the top of the hourglass, 1 right after a flip down to 0.
export function sandLeft(state: TentState, now: number): number {
  if (state.hourglassFlippedAt === undefined) return 1;
  return Math.max(0, 1 - (now - state.hourglassFlippedAt) / HOURGLASS_SECONDS);
}
