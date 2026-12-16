import type { SimContext } from "../../../types/SimContext";
import type { SimEvent } from "../../../types/SimEvent";
import { makeChoirEvents, makeStallBoost, makeWeather, makeWorkerTreat } from "../cozy";
import type { EventProducer } from "./EventProducer";

// The chance that each kind of event happens in a tick. They are first guesses, kept low so the market stays calm: a few of each in an hour.
export const BOOST_CHANCE = 0.004;
export const WEATHER_CHANCE = 0.001;
export const TREAT_CHANCE = 0.003;
export const CHOIR_CHANCE = 0.003; // about every five and a half minutes of play (a long day is sure to have several)

// Each producer draws its chance first and the details only when it hits, so the
// draws of a tick are the same for the same seed.

export class StallBoostProducer implements EventProducer {
  produceEvent({ rng, state }: SimContext): SimEvent[] {
    if (rng() >= BOOST_CHANCE) return [];
    const stall = state.Stalls[Math.floor(rng() * state.Stalls.length)];
    return stall ? [makeStallBoost(rng, stall.id)] : [];
  }
}

export class WeatherProducer implements EventProducer {
  produceEvent({ rng }: SimContext): SimEvent[] {
    return rng() < WEATHER_CHANCE ? [makeWeather(rng)] : [];
  }
}

export class WorkerTreatProducer implements EventProducer {
  produceEvent({ rng, state }: SimContext): SimEvent[] {
    if (rng() >= TREAT_CHANCE) return [];
    const candidates = state.Workers.filter((w) => !w.releasing);
    const worker = candidates[Math.floor(rng() * candidates.length)];
    return worker ? [makeWorkerTreat(rng, worker.id)] : [];
  }
}

// A choir: visitors, and up to two different stalls get a boost for as long as it sings. None while one is running.
export class ChoirProducer implements EventProducer {
  produceEvent({ rng, state }: SimContext): SimEvent[] {
    if (rng() >= CHOIR_CHANCE || state.choir) return [];
    return makeChoirEvents(rng, state.Stalls);
  }
}
