import type { UUID } from "node:crypto";
import { createId } from "../../rng";
import {
  STALL_BOOST_REASONS,
  TREAT_REASONS,
  WEATHER_KINDS,
  type ChoirEvent,
  type StallBoostEvent,
  type StallBoostReason,
  type WeatherEvent,
  type WorkerTreatEvent,
} from "../../types/SimEvent";

// The ranges of the cozy events. They are all kind: factors above 1, positive
// visitor deltas, and treats that only speed an elf up.
export const BOOST_FACTOR = { min: 1.5, max: 2.5 } as const;
export const BOOST_DURATION = { min: 15, max: 34 } as const;
export const WEATHER_DELTA = { min: 1, max: 3 } as const;
export const TREAT_DURATION = { min: 10, max: 24 } as const;
export const CHOIR_DURATION = { min: 35, max: 50 } as const;
export const CHOIR_DELTA = { min: 3, max: 6 } as const;
export const CHOIR_BOOST_FACTOR = { min: 1.3, max: 1.8 } as const;
export const CHOIR_BOOSTS = 2; // stalls that get a boost while the choir sings

const pick = <T>(items: readonly T[], rng: () => number): T => items[Math.floor(rng() * items.length)]!;
const between = (range: { min: number; max: number }, rng: () => number): number =>
  range.min + Math.floor(rng() * (range.max - range.min + 1));

// The reasons a random boost can have: "choir_nearby" is left out, it belongs to a choir that is really singing (makeChoirBoost).
export const RANDOM_BOOST_REASONS = STALL_BOOST_REASONS.filter((r) => r !== "choir_nearby");

export function makeStallBoost(rng: () => number, stallId: UUID, reason?: StallBoostReason): StallBoostEvent {
  const factor = Math.round((BOOST_FACTOR.min + rng() * (BOOST_FACTOR.max - BOOST_FACTOR.min)) * 10) / 10;
  const id = createId(rng);
  const drawn = pick(RANDOM_BOOST_REASONS, rng); // drawn even when the reason is given, so the random numbers go as with a drawn one
  return {
    id,
    type: "stall_boost",
    stallId,
    reason: reason ?? drawn,
    factor,
    durationTicks: between(BOOST_DURATION, rng),
  };
}

export function makeWeather(rng: () => number): WeatherEvent {
  return {
    id: createId(rng),
    type: "weather",
    kind: pick(WEATHER_KINDS, rng),
    delta: between(WEATHER_DELTA, rng),
  };
}

export function makeWorkerTreat(rng: () => number, workerId: UUID): WorkerTreatEvent {
  return {
    id: createId(rng),
    type: "worker_treat",
    workerId,
    reason: pick(TREAT_REASONS, rng),
    durationTicks: between(TREAT_DURATION, rng),
  };
}

export function makeChoir(rng: () => number): ChoirEvent {
  return {
    id: createId(rng),
    type: "choir",
    durationTicks: between(CHOIR_DURATION, rng),
    delta: between(CHOIR_DELTA, rng),
  };
}

// The boost a choir gives a stall: it lasts as long as the choir, so it ends with it.
export function makeChoirBoost(rng: () => number, stallId: UUID, durationTicks: number): StallBoostEvent {
  const factor = Math.round((CHOIR_BOOST_FACTOR.min + rng() * (CHOIR_BOOST_FACTOR.max - CHOIR_BOOST_FACTOR.min)) * 10) / 10;
  return { id: createId(rng), type: "stall_boost", stallId, reason: "choir_nearby", factor, durationTicks };
}

// A choir with its boosts: the choir event, then a boost for up to CHOIR_BOOSTS different stalls picked at random.
export function makeChoirEvents(rng: () => number, stalls: readonly { id: UUID }[]): [ChoirEvent, ...StallBoostEvent[]] {
  const choir = makeChoir(rng);
  const left = [...stalls];
  const boosts: StallBoostEvent[] = [];
  for (let i = 0; i < CHOIR_BOOSTS && left.length > 0; i++) {
    const [stall] = left.splice(Math.floor(rng() * left.length), 1);
    boosts.push(makeChoirBoost(rng, stall!.id, choir.durationTicks));
  }
  return [choir, ...boosts];
}
