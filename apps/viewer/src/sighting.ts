import { STRIPES_INDEX } from "./draw.js";

// The ticker line for the man in the striped hat, shown once when he first comes into the picture (a figure at his place exists).
export const STRIPES_LINE = "Someone in a striped hat has been spotted on the plaza";
export const SIGHTING_SECONDS = 10; // how long the line takes the first row of the ticker

// The line to show now: only when he is in the picture and has not been announced on this page yet.
export const stripesSighting = (announced: boolean, figureCount: number): string | undefined =>
  !announced && figureCount > STRIPES_INDEX ? STRIPES_LINE : undefined;

// The line for his being found, held in the ticker like the sighting (the plain message of the event scrolls away in a busy market).
// Only for a find that is recent: a viewer that opens long after it says nothing. `nameOf` gives the finder's name, if known.
export const foundLine = (
  stripes: { foundBy: string; tick: number } | undefined,
  tick: number,
  tickSeconds: number,
  nameOf?: (workerId: string) => string | undefined,
): string | undefined =>
  stripes && Math.max(0, tick - stripes.tick) * tickSeconds < SIGHTING_SECONDS ? `${nameOf?.(stripes.foundBy) ?? "Someone"} found Waldo!` : undefined;
