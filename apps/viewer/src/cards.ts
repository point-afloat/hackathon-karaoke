import { parseAvatar, type Avatar } from "./avatar.js";
import type { TickView } from "./view.js";

// The player cards of the HUD: one per worker, with the player's name and picture when the
// server knows them, and what the elf is doing now. Pure, so it is tested without a page.
// `elf` is the player's own avatar, when they made one.
export type PlayerInfo = { id: string; name: string; displayName?: string; elf?: Avatar };

// The name to show for a player: the GitHub profile name when there is one, else the login.
export const shownName = (p: PlayerInfo): string => p.displayName ?? p.name;

// For the ticker: a worker id to the shown name of its player, or nothing for an elf nobody has named.
export const nameOfPlayer = (players: readonly PlayerInfo[]): ((id: string) => string | undefined) => {
  const byId = new Map(players.map((p) => [p.id, shownName(p)]));
  return (id) => byId.get(id);
};

export type Card = {
  id: string;
  name: string; // the player's name, or the short id of an elf nobody has named
  elf: Avatar | undefined; // the picture on the card is this elf's head (the default elf when undefined)
  subtitle: string;
  active: boolean; // working right now: the green dot
  coins: number; // what the elf can spend at the stalls
};

export const MAX_CARDS = 8;

const DOING: Record<string, string> = {
  refill: "Refilling a stall",
  polish_stall: "Polishing a stall",
  decorate_square: "Decorating the square",
  help_visitor: "Lending a hand",
};

export const subtitleFor = (status: string, taskType: string | undefined): string => {
  if (status === "releasing") return "Heading home";
  if (status === "busy") return (taskType && DOING[taskType]) || "Busy";
  return "Looking for work";
};

export function cardsOf(view: TickView, players: readonly PlayerInfo[]): Card[] {
  const byId = new Map(players.map((p) => [p.id, p]));
  const taskOf = new Map(view.tasks.flatMap((t) => (t.assignee ? [[t.assignee, t.type] as const] : [])));
  return view.workers.slice(0, MAX_CARDS).map((w) => {
    const player = byId.get(w.id);
    return {
      id: w.id,
      name: player ? shownName(player) : `Elf ${w.shortId}`,
      elf: player?.elf,
      subtitle: subtitleFor(w.status, taskOf.get(w.id)),
      active: w.status === "busy",
      coins: Math.floor(w.coins),
    };
  });
}

// Reads the list the server sends; anything that is not a list of players gives an empty one.
export function parsePlayers(json: unknown): PlayerInfo[] {
  const list = (json as { players?: unknown } | null)?.players;
  if (!Array.isArray(list)) return [];
  return list.flatMap((p) => {
    const o = p as Record<string, unknown> | null;
    if (!o || typeof o["id"] !== "string" || typeof o["name"] !== "string") return [];
    const elf = parseAvatar(o["elf"]);
    const displayName = typeof o["displayName"] === "string" && o["displayName"] !== "" ? o["displayName"] : undefined;
    return [{ id: o["id"], name: o["name"], ...(displayName ? { displayName } : {}), ...(elf ? { elf } : {}) }];
  });
}
