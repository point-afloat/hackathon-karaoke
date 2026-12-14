import type { FetchLike } from "../auth/github";
import { askModel, extractField, promptFor } from "../briefs/mistral";
import type { MistralConfig } from "../briefs/mistralConfig";
import { secureRandom } from "../briefs/draw";
import type { Brief } from "../briefs/store";

export const MIN_AMENDMENT = 10;
export const MAX_AMENDMENT = 300;

// Absurd changes that can be built in 20 to 30 minutes. The fallback when Mistral is off or fails.
export const AMENDMENTS: readonly string[] = [
  "Add a tiny hat to every button. The hat may not do anything.",
  "Add a loading message that says: 'The elves are still warming their fingers.'",
  "Make the app bow politely once when it starts.",
  "Add a secret page that is only reachable by clicking the title five times, and let it hold a very short poem.",
  "Replace one sound or word of the app with a trumpet or 'fanfare'.",
  "Give the app a mascot that appears only after the user has waited ten seconds.",
  "Let the app thank the user in a second language whenever something succeeds.",
  "Add a countdown to midnight somewhere on the page, and let it end with confetti.",
  "Rename the main action to something a pirate would say.",
  "Add a recipe for mulled wine in the footer, formatted as an official notice.",
  "Add a tiny snowfall in the background that gets heavier the longer the user stays.",
  "Make the app sigh audibly (a text 'sigh...') when nothing has happened for a while.",
];

export type AmendmentMaker = (brief: Brief | undefined) => Promise<string>;

export function checkAmendment(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").replace(/ {2,}/g, " ").trim();
  return text.length >= MIN_AMENDMENT && text.length <= MAX_AMENDMENT ? text : undefined;
}

const SYSTEM = [
  "You write one absurd, cozy amendment for a hackathon participant's secret brief at a Christmas market game. The brief is a problem to solve with an app (ingredients, a title, a problem and three constraints) or, for older briefs, a product with an audience, a twist and articles.",
  "The amendment is one change to the app that a person with an AI coding agent can build in 20 to 30 minutes.",
  "Make it funny and kind, tailored to the brief, and not a rewrite of the whole app. Do not break one of the three constraints. Nothing unhappy.",
  'Answer only with JSON: {"amendment": "..."} with at most 40 words.',
].join(" ");

const fromList = (random: () => number): string => AMENDMENTS[Math.floor(random() * AMENDMENTS.length)]!;

// Mistral writes it for the brief when configured; any failure, or a bad answer,
// gives an entry of the list. Never throws.
export function makeAmendmentMaker(options: {
  mistral?: MistralConfig;
  fetch?: FetchLike;
  random?: () => number;
  log?: (line: string) => void;
}): AmendmentMaker {
  const random = options.random ?? secureRandom;
  const log = options.log ?? ((line: string) => console.warn(line));
  const fetchFn: FetchLike = options.fetch ?? ((url, init) => fetch(url, init));
  return async (brief) => {
    if (options.mistral && brief) {
      try {
        const user = promptFor(brief);
        const text = await askModel(options.mistral, fetchFn, { system: SYSTEM, user, maxTokens: 400 });
        const amendment = checkAmendment(extractField(text, "amendment"));
        if (amendment) return amendment;
        log("Amendment from Mistral was unusable: using the list.");
      } catch (error) {
        log(`Amendment from Mistral failed (${error instanceof Error ? error.message : "error"}): using the list.`);
      }
    }
    return fromList(random);
  };
}
