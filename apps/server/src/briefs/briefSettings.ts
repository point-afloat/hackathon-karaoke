// FRESH_BRIEFS (default on: 0, false or off turn it off) and BRIEF_REROLLS (a whole number from 0 to 10, default 3). A wrong value is
// named, never shown back.
export type BriefSettings = { freshBriefs: boolean; rerolls: number };
export type BriefSettingsResult = { ok: true; settings: BriefSettings } | { ok: false; error: string };

export function loadBriefSettings(env: Record<string, string | undefined>): BriefSettingsResult {
  const fresh = (env["FRESH_BRIEFS"] ?? "").trim().toLowerCase();
  if (fresh !== "" && !["0", "1", "false", "true", "off", "on"].includes(fresh)) return { ok: false, error: "FRESH_BRIEFS must be on or off (1, 0, true, false, on, off)" };
  const rerolls = (env["BRIEF_REROLLS"] ?? "").trim();
  if (rerolls !== "" && !/^\d{1,2}$/.test(rerolls)) return { ok: false, error: "BRIEF_REROLLS must be a whole number from 0 to 10" };
  const count = rerolls === "" ? 3 : Number(rerolls);
  if (count > 10) return { ok: false, error: "BRIEF_REROLLS must be a whole number from 0 to 10" };
  return { ok: true, settings: { freshBriefs: !["0", "false", "off"].includes(fresh), rerolls: count } };
}
