import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

// A brief drawn before the generator rework: parts and articles. Still read, never written.
export type OldBrief = { product: string; audience: string; twist: string; articles: string[] };

// A brief of the generator in generator.json: what was drawn and the text written from it. `kind` tells the shapes apart.
export type ProblemBrief = {
  kind: "problem";
  service: string;
  item: string;
  verb: string;
  tech: string;
  absurd: [string, string];
  title: string;
  problem: string;
  question: string;
  constraints: string[];
};

export type Brief = ProblemBrief | OldBrief;
export const isProblemBrief = (brief: Brief): brief is ProblemBrief => (brief as ProblemBrief).kind === "problem";

export type StoredBrief = {
  userId: number; // the GitHub user id
  login: string;
  brief: Brief;
  riddle: string;
  drawnAt: number; // milliseconds since the epoch
};

export type PublicRiddle = { login: string; riddle: string };

export interface BriefStore {
  get(userId: number): StoredBrief | undefined;
  // Stores the entry unless the player already has a brief; either way gives the brief
  // that is now stored, so two simultaneous draws end with one brief for both.
  save(entry: StoredBrief): StoredBrief;
  // What anyone may see: the login and the riddle, never the brief.
  riddles(): PublicRiddle[];
  close(): void;
}

type Row = { user_id: number; login: string; brief: string; riddle: string; drawn_at: number };

const toStored = (row: Row): StoredBrief => ({
  userId: row.user_id,
  login: row.login,
  brief: JSON.parse(row.brief) as Brief,
  riddle: row.riddle,
  drawnAt: row.drawn_at,
});

// `path` is a file (its directories are created) or ":memory:".
export function openBriefStore(path: string): BriefStore {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`create table if not exists briefs (
    user_id integer primary key,
    login text not null,
    brief text not null,
    riddle text not null,
    drawn_at integer not null
  )`);
  const select = db.prepare("select user_id, login, brief, riddle, drawn_at from briefs where user_id = ?");
  const insert = db.prepare("insert or ignore into briefs (user_id, login, brief, riddle, drawn_at) values (?, ?, ?, ?, ?)");
  // the riddle list reads only the public columns
  const publicRiddles = db.prepare("select login, riddle from briefs order by drawn_at, user_id");

  const get = (userId: number): StoredBrief | undefined => {
    const row = select.get(userId) as Row | undefined;
    return row ? toStored(row) : undefined;
  };

  return {
    get,
    save(entry) {
      insert.run(entry.userId, entry.login, JSON.stringify(entry.brief), entry.riddle, entry.drawnAt);
      return get(entry.userId)!;
    },
    riddles: () => publicRiddles.all() as PublicRiddle[],
    close: () => db.close(),
  };
}
