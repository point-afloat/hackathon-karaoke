import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { isValidCard, type Card } from "./card";
import type { Tier } from "./tiers";

export type StoredCard = { userId: number; login: string; card: Card };
export type StoredAward = { tier: Tier; userId: number; login: string; seq: number; amendment?: string };

export interface TombolaStore {
  draws(): number[]; // the drawn numbers, in order
  addDraw(number: number, at: number): number; // the 1-based position of the new draw
  getCard(userId: number): StoredCard | undefined;
  saveCard(entry: StoredCard): StoredCard; // keeps the first card of a player
  cards(): StoredCard[];
  awards(): StoredAward[]; // in order of tier
  saveAward(award: StoredAward): boolean; // false when the tier was already won
  close(): void;
}

type CardRow = { user_id: number; login: string; numbers: string };
type AwardRow = { tier: Tier; user_id: number; login: string; seq: number; amendment: string | null };

const toCard = (row: CardRow): StoredCard => {
  const card = JSON.parse(row.numbers) as unknown;
  if (!isValidCard(card)) throw new Error("stored card is invalid");
  return { userId: row.user_id, login: row.login, card };
};

export function openTombolaStore(path: string): TombolaStore {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("pragma busy_timeout = 2000");
  db.exec(`
    create table if not exists draws (seq integer primary key, number integer not null unique, drawn_at integer not null);
    create table if not exists cards (user_id integer primary key, login text not null, numbers text not null);
    create table if not exists awards (
      tier text primary key, user_id integer not null, login text not null, seq integer not null, amendment text
    );
  `);
  const selectDraws = db.prepare("select number from draws order by seq");
  const insertDraw = db.prepare("insert into draws (seq, number, drawn_at) values ((select coalesce(max(seq), 0) + 1 from draws), ?, ?) returning seq");
  const selectCard = db.prepare("select user_id, login, numbers from cards where user_id = ?");
  const insertCard = db.prepare("insert or ignore into cards (user_id, login, numbers) values (?, ?, ?)");
  const selectCards = db.prepare("select user_id, login, numbers from cards order by user_id");
  const selectAwards = db.prepare(
    "select tier, user_id, login, seq, amendment from awards order by case tier when 'ambo' then 1 when 'terno' then 2 when 'quaterna' then 3 when 'cinquina' then 4 else 5 end",
  );
  const insertAward = db.prepare("insert or ignore into awards (tier, user_id, login, seq, amendment) values (?, ?, ?, ?, ?)");

  const getCard = (userId: number): StoredCard | undefined => {
    const row = selectCard.get(userId) as CardRow | undefined;
    return row ? toCard(row) : undefined;
  };

  return {
    draws: () => (selectDraws.all() as { number: number }[]).map((r) => r.number),
    addDraw: (number, at) => (insertDraw.get(number, at) as { seq: number }).seq,
    getCard,
    saveCard(entry) {
      insertCard.run(entry.userId, entry.login, JSON.stringify(entry.card));
      return getCard(entry.userId)!;
    },
    cards: () => (selectCards.all() as CardRow[]).map(toCard),
    awards: () =>
      (selectAwards.all() as AwardRow[]).map((r) => ({
        tier: r.tier,
        userId: r.user_id,
        login: r.login,
        seq: r.seq,
        ...(r.amendment !== null ? { amendment: r.amendment } : {}),
      })),
    saveAward: (a) => Number(insertAward.run(a.tier, a.userId, a.login, a.seq, a.amendment ?? null).changes) === 1,
    close: () => db.close(),
  };
}
