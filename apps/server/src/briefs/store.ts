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

// A brief of the pool (brief-pools.json): one brief of it and one constraint.
export type PoolPick = { kind: "pool"; id: string; title: string; tagline: string; constraint: string };

export type Brief = PoolPick | ProblemBrief | OldBrief;
export const isPoolBrief = (brief: Brief): brief is PoolPick => (brief as PoolPick).kind === "pool";
export const isProblemBrief = (brief: Brief): brief is ProblemBrief => (brief as ProblemBrief).kind === "problem";

export type StoredBrief = {
  userId: number; // the GitHub user id
  login: string;
  brief: Brief;
  riddle: string;
  drawnAt: number; // milliseconds since the epoch
  rerolls?: number; // how often the player drew again (0 when not given)
};

export type PublicRiddle = { login: string; riddle: string };

export interface BriefStore {
  get(userId: number): StoredBrief | undefined;
  // Stores the entry unless the player already has a brief; either way gives the brief
  // that is now stored, so two simultaneous draws end with one brief for both.
  save(entry: StoredBrief): StoredBrief;
  // What anyone may see: the login and the riddle, never the brief.
  riddles(): PublicRiddle[];
  // The briefs and constraints of the pool that players other than `exceptUserId` hold (rows of the pool kind only).
  held(exceptUserId?: number): { briefIds: Set<string>; constraints: Set<string> };
  // The player gives up their brief for another: the new brief, the riddle and the new count of re-rolls.
  replace(userId: number, brief: Brief, riddle: string, rerolls: number): void;
  // The riddle that was written after the draw, kept only while the player still holds that pool brief.
  setRiddle(userId: number, briefId: string, riddle: string): void;
  // The fresh briefs Mistral wrote for the pool, kept across restarts.
  freshBriefs(): { id: string; title: string; tagline: string }[];
  saveFresh(briefs: { id: string; title: string; tagline: string }[]): void;
  // Hints bought from the fortune teller, private to the owner: saved with the brief they were written for, in the order bought.
  saveHint(userId: number, briefId: string, text: string): number; // gives the number of the hint (1, 2, 3)
  hintsOf(userId: number, briefId: string): string[]; // the hints for this brief, oldest first
  hintCount(userId: number): number; // all hints stored for the player, whatever the brief
  close(): void;
}

type Row = { user_id: number; login: string; brief: string; riddle: string; drawn_at: number; rerolls: number };

const toStored = (row: Row): StoredBrief => ({
  userId: row.user_id,
  login: row.login,
  brief: JSON.parse(row.brief) as Brief,
  riddle: row.riddle,
  drawnAt: row.drawn_at,
  rerolls: row.rerolls,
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
  // a database from before the re-rolls gets the column
  const columns = db.prepare("pragma table_info(briefs)").all() as { name: string }[];
  if (!columns.some((c) => c.name === "rerolls")) db.exec("alter table briefs add column rerolls integer not null default 0");
  db.exec(`create table if not exists fresh_briefs (
    id text primary key,
    title text not null,
    tagline text not null
  )`);
  const select = db.prepare("select user_id, login, brief, riddle, drawn_at, rerolls from briefs where user_id = ?");
  const insert = db.prepare("insert or ignore into briefs (user_id, login, brief, riddle, drawn_at, rerolls) values (?, ?, ?, ?, ?, ?)");
  const update = db.prepare("update briefs set brief = ?, riddle = ?, rerolls = ? where user_id = ?");
  const updateRiddle = db.prepare("update briefs set riddle = ? where user_id = ?");
  const allBriefs = db.prepare("select user_id, brief from briefs");
  // the riddle list reads only the public columns
  const publicRiddles = db.prepare("select login, riddle from briefs order by drawn_at, user_id");
  db.exec(`create table if not exists hints (
    user_id integer not null,
    n integer not null,
    brief_id text not null,
    text text not null,
    primary key (user_id, n)
  )`);
  const hintInsert = db.prepare("insert into hints (user_id, n, brief_id, text) values (?, ?, ?, ?)");
  const hintSelect = db.prepare("select text from hints where user_id = ? and brief_id = ? order by n");
  const hintTotal = db.prepare("select count(*) as c from hints where user_id = ?");
  const freshSelect = db.prepare("select id, title, tagline from fresh_briefs order by rowid");
  const freshInsert = db.prepare("insert or ignore into fresh_briefs (id, title, tagline) values (?, ?, ?)");

  const get = (userId: number): StoredBrief | undefined => {
    const row = select.get(userId) as Row | undefined;
    return row ? toStored(row) : undefined;
  };

  return {
    get,
    save(entry) {
      insert.run(entry.userId, entry.login, JSON.stringify(entry.brief), entry.riddle, entry.drawnAt, entry.rerolls ?? 0);
      return get(entry.userId)!;
    },
    riddles: () => publicRiddles.all() as PublicRiddle[],
    held(exceptUserId) {
      const briefIds = new Set<string>();
      const constraints = new Set<string>();
      for (const row of allBriefs.all() as { user_id: number; brief: string }[]) {
        if (row.user_id === exceptUserId) continue;
        try {
          const brief = JSON.parse(row.brief) as Brief;
          if (isPoolBrief(brief)) {
            briefIds.add(brief.id);
            constraints.add(brief.constraint);
          }
        } catch {
          /* a row that is not JSON holds nothing */
        }
      }
      return { briefIds, constraints };
    },
    replace(userId, brief, riddle, rerolls) {
      update.run(JSON.stringify(brief), riddle, rerolls, userId);
    },
    setRiddle(userId, briefId, riddle) {
      const current = get(userId);
      if (current && isPoolBrief(current.brief) && current.brief.id === briefId) updateRiddle.run(riddle, userId);
    },
    freshBriefs: () => freshSelect.all() as { id: string; title: string; tagline: string }[],
    saveFresh(briefs) {
      for (const b of briefs) freshInsert.run(b.id, b.title, b.tagline);
    },
    saveHint(userId, briefId, text) {
      const n = ((hintTotal.get(userId) as { c: number }).c ?? 0) + 1;
      hintInsert.run(userId, n, briefId, text);
      return n;
    },
    hintsOf: (userId, briefId) => (hintSelect.all(userId, briefId) as { text: string }[]).map((r) => r.text),
    hintCount: (userId) => (hintTotal.get(userId) as { c: number }).c,
    close: () => db.close(),
  };
}
