import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Avatar } from "../../../../packages/shared/src/avatar";

// One avatar per GitHub user (the stable id), kept in a SQLite file. An avatar is only four
// small numbers and the name the player gave their elf: nothing in it is secret, everybody sees everybody's.
export interface AvatarStore {
  get(userId: number): Avatar | undefined;
  // Stores the avatar, replacing an earlier one of the same player, and gives back what is stored.
  save(userId: number, login: string, avatar: Avatar, now: number): Avatar;
  // Every stored avatar by lower-cased login, for the players list.
  all(): Map<string, Avatar>;
  close(): void;
}

type Row = { look: number; hat: number; scarf: number; coat: number; name: string | null };
const toAvatar = (row: Row): Avatar => ({ look: row.look, hat: row.hat, scarf: row.scarf, coat: row.coat, ...(row.name ? { name: row.name } : {}) });

// `path` is a file (its directories are created) or ":memory:".
export function openAvatarStore(path: string): AvatarStore {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`create table if not exists avatars (
    user_id integer primary key,
    login text not null,
    look integer not null,
    hat integer not null,
    scarf integer not null,
    coat integer not null,
    updated_at integer not null
  )`);
  // a file made before elves had names has no such column yet
  if (!(db.prepare("pragma table_info(avatars)").all() as { name: string }[]).some((c) => c.name === "name")) db.exec("alter table avatars add column name text");
  const select = db.prepare("select look, hat, scarf, coat, name from avatars where user_id = ?");
  const upsert = db.prepare(
    `insert into avatars (user_id, login, look, hat, scarf, coat, name, updated_at) values (?, ?, ?, ?, ?, ?, ?, ?)
     on conflict(user_id) do update set login = excluded.login, look = excluded.look, hat = excluded.hat,
       scarf = excluded.scarf, coat = excluded.coat, name = excluded.name, updated_at = excluded.updated_at`,
  );
  const everything = db.prepare("select login, look, hat, scarf, coat, name from avatars");

  const get = (userId: number): Avatar | undefined => {
    const row = select.get(userId) as Row | undefined;
    return row ? toAvatar(row) : undefined;
  };

  return {
    get,
    save(userId, login, avatar, now) {
      upsert.run(userId, login, avatar.look, avatar.hat, avatar.scarf, avatar.coat, avatar.name ?? null, now);
      return get(userId)!;
    },
    all: () => new Map((everything.all() as (Row & { login: string })[]).map((row) => [row.login.toLowerCase(), toAvatar(row)])),
    close: () => db.close(),
  };
}
