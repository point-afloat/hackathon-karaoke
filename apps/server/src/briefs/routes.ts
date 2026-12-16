import type { IncomingMessage, ServerResponse } from "node:http";
import type { Session } from "../auth/session";
import { loadPool, type Pool, type PoolBrief } from "./pool";
import { createPoolSource } from "./poolSource";
import { genericRiddle } from "./poolWriter";
import { drawPair } from "./seed";
import { isPoolBrief, isProblemBrief, type Brief, type BriefStore, type PoolPick } from "./store";

export type BriefOptions = {
  store: BriefStore;
  pool?: Pool; // brief-pools.json; the file of the code when not given
  seed?: string; // the seed of the day's draw (logged at start)
  rerolls?: number; // how often a player may draw again (default 3)
  riddle?: (brief: PoolBrief) => Promise<string>; // writes the public riddle (see writeRiddle); a generic riddle when not given
  fresh?: () => Promise<PoolBrief[]>; // writes fresh briefs for the pool (see writeFreshBriefs); none when not given
  // Writes a hint for a brief of the pool (see writeHint): the generic nudges of the file when not given. Used by the hint route.
  hint?: (brief: PoolBrief, userId: number, n: number, have: string[]) => Promise<string>;
  now?: () => number;
  // Told that this player asked for their surprise (a POST), whether or not they already had a brief: only who, never what.
  onTaken?: (userId: number) => void;
  // Whether a brief may be drawn again right now: only while La Befana hands the surprises out (always when not given).
  canReroll?: () => boolean;
  // Told that this player pressed "Continue" in La Befana's panel (they have read their brief and are done with her): only who.
  onContinued?: (userId: number) => void;
};

export type BriefRoutes = {
  // Prepares the pool early (asks for the fresh briefs, once): called when the first player is ready, so the first draw need not wait.
  prefetch(): void;
  matches(method: string, pathname: string): boolean;
  handle(req: IncomingMessage, res: ServerResponse, pathname: string, method: string): Promise<void>;
};

const ROUTES = new Set(["GET /api/brief", "POST /api/brief", "POST /api/brief/reroll", "POST /api/brief/continue", "GET /api/riddles"]);

export function createBriefRoutes(options: BriefOptions & { sessionOf: (req: IncomingMessage) => Session | undefined }): BriefRoutes {
  const { store, sessionOf } = options;
  const pool = options.pool ?? loadPool();
  const seed = options.seed ?? "seed";
  const maxRerolls = options.rerolls ?? 3;
  const now = options.now ?? Date.now;
  const canReroll = options.canReroll ?? (() => true);
  const source = createPoolSource({ pool, store, ...(options.fresh ? { fetchFresh: options.fresh } : {}), now });
  const writeRiddle = options.riddle ?? (async (brief: PoolBrief) => genericRiddle(brief));

  const send = (res: ServerResponse, status: number, body: unknown): void => {
    // nothing here may be kept by a browser or a proxy
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify(body));
  };

  const sameOrigin = (req: IncomingMessage): boolean => {
    const origin = req.headers.origin;
    if (origin === undefined) return true;
    try {
      return new URL(origin).host === req.headers.host;
    } catch {
      return false;
    }
  };

  // What the owner sees of a stored brief. The hosting rules come from the file each time (not stored); a brief of the pool also says
  // how many re-rolls are left.
  const view = (stored: { userId: number; brief: Brief; riddle: string; drawnAt: number; rerolls?: number }) => ({
    brief: stored.brief,
    riddle: stored.riddle,
    drawnAt: stored.drawnAt,
    ...(isPoolBrief(stored.brief) || isProblemBrief(stored.brief) ? { hostingRules: pool.hostingRules } : {}),
    ...(isPoolBrief(stored.brief) ? { rerollsLeft: canReroll() ? Math.max(0, maxRerolls - (stored.rerolls ?? 0)) : 0, hints: store.hintsOf(stored.userId, stored.brief.id) } : {}),
  });

  const toPick = (pair: { brief: PoolBrief; constraint: string }): PoolPick => ({ kind: "pool", id: pair.brief.id, title: pair.brief.title, tagline: pair.brief.tagline, constraint: pair.constraint });

  // The riddle is written after the brief is stored and the answer is sent, so a slow Mistral never holds the player or a place in
  // the draw: the generic riddle stands until the written one replaces it (the public list shows it from then on).
  function writeAndKeep(userId: number, pick: PoolPick): void {
    void writeRiddle({ id: pick.id, title: pick.title, tagline: pick.tagline })
      .then((riddle) => store.setRiddle(userId, pick.id, riddle))
      .catch(() => {}); // a failed write keeps the generic riddle
  }

  return {
    prefetch() {
      void source.current().catch(() => {});
    },
    matches: (method, pathname) => ROUTES.has(`${method} ${pathname}`),
    async handle(req, res, pathname, method) {
      if (pathname === "/api/riddles") return send(res, 200, { riddles: store.riddles() });

      const session = sessionOf(req);
      if (!session) return send(res, 401, { error: "not signed in" });

      if (method === "GET") {
        const stored = store.get(session.id);
        return stored ? send(res, 200, view(stored)) : send(res, 404, { error: "no brief drawn yet" });
      }

      if (!sameOrigin(req)) return send(res, 403, { error: "forbidden origin" });

      if (pathname === "/api/brief/continue") {
        req.resume();
        if (!store.get(session.id)) return send(res, 409, { error: "no brief drawn yet" });
        options.onContinued?.(session.id);
        return send(res, 200, { ok: true });
      }

      if (pathname === "/api/brief/reroll") {
        if (!store.get(session.id)) return send(res, 404, { error: "no brief drawn yet" });
        if (!canReroll()) return send(res, 409, { error: "La Befana is not handing out surprises now" });
        const current = await source.current();
        // from here on nothing waits: the check and the change happen in one step, so two re-rolls cannot both pass
        const stored = store.get(session.id)!;
        if (!isPoolBrief(stored.brief)) return send(res, 409, { error: "this brief cannot be drawn again" });
        const used = stored.rerolls ?? 0;
        if (used >= maxRerolls) return send(res, 409, { error: "no re-rolls left" });
        const pick = toPick(drawPair({ briefs: current.briefs, constraints: current.constraints }, store.held(session.id), seed, session.id, used + 1, { briefId: stored.brief.id, constraint: stored.brief.constraint }));
        store.replace(session.id, pick, genericRiddle(pick), used + 1);
        writeAndKeep(session.id, pick);
        return send(res, 200, view(store.get(session.id)!));
      }

      options.onTaken?.(session.id);
      if (store.get(session.id)) return send(res, 200, view(store.get(session.id)!));
      const current = await source.current();
      if (store.get(session.id)) return send(res, 200, view(store.get(session.id)!)); // a simultaneous draw won
      const pick = toPick(drawPair({ briefs: current.briefs, constraints: current.constraints }, store.held(), seed, session.id, 0));
      const saved = store.save({ userId: session.id, login: session.login, brief: pick, riddle: genericRiddle(pick), drawnAt: now(), rerolls: 0 });
      writeAndKeep(session.id, pick);
      send(res, JSON.stringify(saved.brief) === JSON.stringify(pick) ? 201 : 200, view(store.get(session.id)!));
    },
  };
}
