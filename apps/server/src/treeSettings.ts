import { DEFAULT_TREE_TZ } from "./hookEvents";
import { loadMarketSettings } from "./marketSettings";

// How the Christmas tree's time line runs (see the viewer's treeLights.ts): from `start` (the foot) to `end` (the star), one row of
// bulbs per `slotMinutes`, one bulb per player in a row for the first `players` players. Times are "HH:MM".
export type TreeSettings = { start: string; end: string; slotMinutes: number; tz: string; players: number };

export const DEFAULT_TREE_SETTINGS: TreeSettings = { start: "09:00", end: "14:00", slotMinutes: 60, tz: DEFAULT_TREE_TZ, players: 4 };

export type LoadedTreeSettings = { ok: true; settings: TreeSettings } | { ok: false; error: string };

const toMinutes = (hhmm: string): number | undefined => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return undefined;
  const [h, min] = [Number(m[1]), Number(m[2])];
  return h <= 23 && min <= 59 ? h * 60 + min : undefined;
};
const pad = (n: number): string => String(n).padStart(2, "0");
const toText = (minutes: number): string => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

const knownZone = (tz: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

// Reads TREE_START, TREE_END, TREE_SLOT_MINUTES, TREE_TZ and the players (MARKET_PLAYERS or TREE_PLAYERS, see marketSettings.ts). A setting that is set but wrong gives an error naming it
// (the server then does not start); one that is missing or empty takes its default.
export function loadTreeSettings(env: Record<string, string | undefined>): LoadedTreeSettings {
  const given = (name: string): string | undefined => (env[name]?.trim() ? env[name]!.trim() : undefined);
  const d = DEFAULT_TREE_SETTINGS;

  const startText = given("TREE_START") ?? d.start;
  const endText = given("TREE_END") ?? d.end;
  const start = toMinutes(startText);
  const end = toMinutes(endText);
  if (start === undefined) return { ok: false, error: `TREE_START must be a time like 09:00 (got "${startText}")` };
  if (end === undefined) return { ok: false, error: `TREE_END must be a time like 14:00 (got "${endText}")` };
  if (end <= start) return { ok: false, error: `TREE_END (${endText}) must be after TREE_START (${startText})` };

  const slotText = given("TREE_SLOT_MINUTES") ?? String(d.slotMinutes);
  const slotMinutes = Number(slotText);
  if (!Number.isInteger(slotMinutes) || slotMinutes < 5 || slotMinutes % 5 !== 0) {
    return { ok: false, error: `TREE_SLOT_MINUTES must be a multiple of 5, at least 5 (got "${slotText}")` };
  }

  const tz = given("TREE_TZ") ?? d.tz;
  if (!knownZone(tz)) return { ok: false, error: `TREE_TZ must be a time zone like Europe/Berlin (got "${tz}")` };

  // the number of players is the market's own setting (MARKET_PLAYERS, or TREE_PLAYERS as its old name)
  const market = loadMarketSettings(env);
  if (!market.ok) return { ok: false, error: market.error };
  const players = market.settings.players;
  return { ok: true, settings: { start: toText(start), end: toText(end), slotMinutes, tz, players } };
}
