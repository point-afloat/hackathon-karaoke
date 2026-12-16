import type { UUID } from "node:crypto";
import { workerIdFor } from "./hookEvents";

// The names behind the worker ids. The sim only knows ids (a hash of the player's name), so the
// cards of the HUD need this list. It lives in memory, is never recorded, and holds only what
// the players themselves send: their name. Nothing secret.
export type PlayerEntry = { id: UUID; name: string };

export const MAX_PLAYERS = 1000;

export class PlayerRegistry {
  private readonly players = new Map<UUID, string>();

  constructor(private readonly max = MAX_PLAYERS) {}

  // Remembers a player; the first spelling of the name is kept, since all spellings are one
  // player. A new name is ignored once the registry is full.
  record(player: string): void {
    const name = player.trim();
    if (name === "") return;
    const id = workerIdFor(name);
    if (!this.players.has(id)) {
      if (this.players.size >= this.max) return;
      this.players.set(id, name);
    }
  }

  list(): PlayerEntry[] {
    return [...this.players].map(([id, name]) => ({ id, name }));
  }

  size(): number {
    return this.players.size;
  }
}
