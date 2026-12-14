import { createHash, type UUID } from "node:crypto";

export const HOOK_EVENTS = [
  "SessionStart",
  "UserPromptSubmit",
  "PostToolUse",
  "Notification",
  "Stop",
  "StopFailure",
  "SubagentStart",
  "SubagentStop",
  "SessionEnd",
  "Commit", // sent by a git post-commit hook, not by Claude Code
] as const;

export type HookEventName = (typeof HOOK_EVENTS)[number];

// The only things read from a hook call. Anything else in the body is ignored.
export type HookEvent = { event: HookEventName; player: string; session: string };

export const MAX_PLAYER_LENGTH = 40;
export const MAX_SESSION_LENGTH = 200;

export type ParsedHookEvent = { ok: true; event: HookEvent } | { ok: false; error: string };

export function parseHookEvent(body: unknown): ParsedHookEvent {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "body must be a JSON object" };
  }
  const { event, player, session } = body as Record<string, unknown>;

  if (typeof event !== "string" || !(HOOK_EVENTS as readonly string[]).includes(event)) {
    return { ok: false, error: "unknown event" };
  }
  if (typeof player !== "string" || player.length < 1 || player.length > MAX_PLAYER_LENGTH) {
    return { ok: false, error: `player must be 1 to ${MAX_PLAYER_LENGTH} characters` };
  }
  if (typeof session !== "string" || session.length < 1 || session.length > MAX_SESSION_LENGTH) {
    return { ok: false, error: `session must be 1 to ${MAX_SESSION_LENGTH} characters` };
  }
  return { ok: true, event: { event: event as HookEventName, player, session } };
}

// A player is one worker all day: the id comes from the player name alone (ignoring case and
// surrounding spaces), so every event and every session of a player names the same worker.
// The session of an event is never used for it.
export function workerIdFor(player: string): UUID {
  const bytes = createHash("sha256").update(`player:${player.trim().toLowerCase()}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40; // version 4 shape
  bytes[8] = (bytes[8]! & 0x3f) | 0x80; // variant bits
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` as UUID;
}

export const DEFAULT_TREE_TZ = "Europe/Berlin";
const BIN_MINUTES = 5;

// The 5-minute part of the day (0 to 287) a moment falls in, by the clock on the wall in `timeZone`. The server's own clock
// decides it, never the request, so a hook cannot put a commit in another slot.
export function treeBin(epochMs: number, timeZone: string = DEFAULT_TREE_TZ): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date(epochMs));
  const num = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return Math.floor((num("hour") * 60 + num("minute")) / BIN_MINUTES);
}
