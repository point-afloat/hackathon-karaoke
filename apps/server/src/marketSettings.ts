import { DEFAULT_STALL_THRESHOLDS } from "../../../packages/sim/src/types/market";

// How many players the day waits for (and the tree shows), and how much team activity opens each stall.
export type MarketSettings = { players: number; playersFrom: "MARKET_PLAYERS" | "TREE_PLAYERS" | "default"; stallThresholds: number[] };

export const DEFAULT_PLAYERS = 4;
export const MAX_THRESHOLDS = 5;

export type LoadedMarketSettings = { ok: true; settings: MarketSettings } | { ok: false; error: string };

// MARKET_PLAYERS (a whole number from 1 to 8, default 4; TREE_PLAYERS is its old name and is used when MARKET_PLAYERS is not set) and
// MARKET_STALL_THRESHOLDS (up to five rising whole numbers, "5,15,30,50,80" by default). A setting that is set but wrong gives an error
// naming it; one that is missing or empty takes its default.
export function loadMarketSettings(env: Record<string, string | undefined>): LoadedMarketSettings {
  const given = (name: string): string | undefined => (env[name]?.trim() ? env[name]!.trim() : undefined);

  const playersFrom = given("MARKET_PLAYERS") ? "MARKET_PLAYERS" : given("TREE_PLAYERS") ? "TREE_PLAYERS" : "default";
  const playersText = playersFrom === "default" ? String(DEFAULT_PLAYERS) : given(playersFrom)!;
  const players = Number(playersText);
  if (!Number.isInteger(players) || players < 1 || players > 8) {
    return { ok: false, error: `${playersFrom} must be a whole number from 1 to 8 (got "${playersText}")` };
  }

  const listText = given("MARKET_STALL_THRESHOLDS");
  const stallThresholds = listText === undefined ? [...DEFAULT_STALL_THRESHOLDS] : listText.split(",").map((part) => Number(part.trim()));
  const sorted = stallThresholds.every((n, i) => Number.isInteger(n) && n >= 1 && (i === 0 || n > stallThresholds[i - 1]!));
  if (!sorted || stallThresholds.length < 1 || stallThresholds.length > MAX_THRESHOLDS) {
    return { ok: false, error: `MARKET_STALL_THRESHOLDS must be 1 to ${MAX_THRESHOLDS} rising whole numbers like 5,15,30,50,80 (got "${listText}")` };
  }
  return { ok: true, settings: { players, playersFrom, stallThresholds } };
}
