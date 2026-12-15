import type { MyBrief } from "./briefs.js";
import { briefLines } from "./briefs.js";

// What a new player goes through after the intro: wait for the others, click La Befana to take the surprise she hands out (the secret brief:
// nothing opens by itself, the click is the player's), then, when the market has opened, make an elf. Pure decisions; the page opens the
// panels. `surprise` only says the player still needs a brief (it shows the hint on her); it never holds the chain back for long: the market
// opens when everyone has theirs or after a wait, and a brief not taken can still be drawn from the brief panel.
export type Chain = { surprise: boolean; creator: boolean };
export type ChainContext = {
  waiting: boolean; // the others are not all ready yet
  marketOpen: boolean; // the market in the frame being shown is open (a day that did not wait counts as open)
};
export type Step = "wait" | "creator" | "done";

export function nextStep(chain: Chain, ctx: ChainContext): Step {
  if (ctx.waiting || !ctx.marketOpen) return "wait";
  if (chain.creator) return "creator";
  return "done";
}

// A player who was there while the market was still closed gets the elf creator when it opens, also with an elf from an earlier day (the
// creator shows that elf, so they can change it before the first stall opens). A player who comes later, with an elf, is not asked.
export const withCustomising = (chain: Chain, sawClosed: boolean, marketOpen: boolean): Chain => (sawClosed && marketOpen ? { ...chain, creator: true } : chain);

// Whether the hint "click La Befana" shows: she has said all her calls and is handing out the surprises, and this player has not taken theirs.
export const befanaHint = (needsBrief: boolean, visit: { handingOut: boolean } | undefined): string | undefined =>
  needsBrief && visit?.handingOut ? "Click La Befana for your surprise!" : undefined;

// The chain a signed-in player starts with: the surprise when they have no brief yet, the creator when they have no elf.
export const chainFor = (hasBrief: boolean, needsElf: boolean): Chain => ({ surprise: !hasBrief, creator: needsElf });

// The panel: La Befana's words before the draw, the brief (to its owner only) after it.
export type SurpriseView =
  | { kind: "offer"; text: string; button: string }
  | { kind: "drawing"; text: string }
  | { kind: "taken"; text: string; lines: { label: string; value: string }[]; button: string; rerollsLeft?: number }
  | { kind: "failed"; text: string; button: string };

export const surpriseOffer = (): SurpriseView => ({ kind: "offer", text: "Come closer, little elf! La Befana has something just for you, and only for you.", button: "Take my surprise" });
export const surpriseTaken = (brief: MyBrief): SurpriseView => ({ kind: "taken", text: "There it is. Keep it secret, keep it safe! You can read it again any time with the briefcase button at the top.", lines: briefLines(brief), button: "Continue", ...(brief.kind === "pool" && brief.rerollsLeft > 0 ? { rerollsLeft: brief.rerollsLeft } : {}) });
// While the draw runs (the server may wait for Mistral): her words and a moving sign, no button.
export const surpriseDrawing = (): SurpriseView => ({ kind: "drawing", text: "La Befana rummages in her bag ..." });
export const surpriseFailed = (): SurpriseView => ({ kind: "failed", text: "The bag is stuck. Try again in a moment, or take your surprise later in the brief panel.", button: "Try again" });
