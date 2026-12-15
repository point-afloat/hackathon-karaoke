import { secureRandom } from "../briefs/draw";
import { loadPool } from "../briefs/pool";

// The amendment of the ambo winner: one of the twists of the pool file (tombolaTwists), picked at random. No model is asked and
// nothing of the winner's brief is used.
export type AmendmentMaker = () => Promise<string>;

export function makeAmendmentMaker(options: { twists?: readonly string[]; random?: () => number } = {}): AmendmentMaker {
  const twists = options.twists ?? loadPool().tombolaTwists;
  const random = options.random ?? secureRandom;
  return async () => twists[Math.floor(random() * twists.length)]!;
}
