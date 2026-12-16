import { formatClock, type Clock } from "./clock.js";
import { messagesUpTo, type NameOf } from "./narrate.js";
import type { ViewRecording } from "./recording.js";
import type { TickView } from "./view.js";

// What the HUD says for one position of a run. Pure, so it is tested without a page.
export type HudTexts = {
  clock: string; // the date and time, or the tick when the run has no clock
  title: string;
  badge: string;
  tokens: string; // "128 Team Tokens": the whole team's coins (the page shows a signed-in player's own tokens instead, see tokensPlate)
  messages: string[]; // the latest messages, oldest first
};

export const TITLE = "LE SOUK-MERCATINO";
export const DEFAULT_BADGE = "Day 1 / Hackathon";
export const TICKER_LINES = 2;

// The team's coins: the sum over the workers at this position, whole numbers.
export const totalTokens = (view: TickView): number => view.workers.reduce((sum, w) => sum + w.coins, 0);

export const tokensText = (tokens: number): string => `${Math.floor(tokens)} Tokens`;
export const teamTokensText = (tokens: number): string => `${Math.floor(tokens)} Team Tokens`;

// The tokens plate: a signed-in player whose elf is in the frame sees their own tokens (the team's total is in its title); anyone else sees the
// team's total, labelled as such.
export function tokensPlate(view: TickView, ownId: string | undefined, signedIn: boolean): { text: string; title: string } {
  const team = totalTokens(view);
  const own = signedIn && ownId !== undefined ? view.workers.find((w) => w.id === ownId) : undefined;
  if (own) return { text: tokensText(own.coins), title: `Your tokens. The whole team has ${Math.floor(team)}.` };
  return { text: teamTokensText(team), title: "The whole team's tokens" };
}

export function hudTexts(
  view: TickView,
  recording: ViewRecording,
  position: number,
  clock: Clock | undefined,
  badge: string = DEFAULT_BADGE,
  nameOf?: NameOf,
): HudTexts {
  return {
    clock: clock ? formatClock(clock, view.tick) : `tick ${view.tick}`,
    title: TITLE,
    badge,
    tokens: teamTokensText(totalTokens(view)),
    messages: messagesUpTo(recording, position, TICKER_LINES, nameOf),
  };
}

// The pop-up panels behind the buttons. One is open at a time; pressing its own button, or
// Escape, closes it.
export type PanelName = "brief" | "tombola" | "gear" | "creator" | "guide" | "intro" | "surprise";
export type PanelState = { open: PanelName | undefined };

export const closedPanels: PanelState = { open: undefined };

export const togglePanel = (state: PanelState, name: PanelName): PanelState =>
  state.open === name ? { open: undefined } : { open: name };

export const closePanel = (_state: PanelState): PanelState => ({ open: undefined });

export const onKey = (state: PanelState, key: string): PanelState => (key === "Escape" ? closePanel(state) : state);

export const PANEL_TITLES: Record<PanelName, string> = {
  brief: "Your brief and the riddles",
  tombola: "Tombola",
  gear: "Settings",
  creator: "Make your elf",
  guide: "Join the market",
  intro: "Welcome to the market",
  surprise: "La Befana's surprise",
};
