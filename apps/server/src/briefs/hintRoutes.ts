import type { IncomingMessage, ServerResponse } from "node:http";
import type { UUID } from "node:crypto";
import { HINT_MAX, HINT_PRICE, whyNoHint } from "../../../../packages/sim/src/goods/hints";
import type { SimInput } from "../../../../packages/sim/src/input/SimInput";
import type { SimState } from "../../../../packages/sim/src/types/simstate";
import type { Session } from "../auth/session";
import { workerIdFor } from "../hookEvents";
import { retryAfterSeconds, type Take } from "../rateLimit";
import type { Pool, PoolBrief } from "./pool";
import { fallbackHint } from "./poolWriter";
import { isPoolBrief, type BriefStore } from "./store";

// Hints from the fortune teller for the player's own brief. The coins are taken by the sim (an input, a public event without text);
// the text is written and kept here and goes to its owner only: never into the stream, the snapshot, the day file or the console.
export type HintOptions = {
  sessionOf: (req: IncomingMessage) => Session | undefined;
  store: BriefStore;
  pool: Pool;
  state: () => SimState;
  push: (input: SimInput) => void;
  take: (player: string) => Take; // the per-player rate limit
  readBody: (req: IncomingMessage) => Promise<string | undefined>;
  write?: (brief: PoolBrief, userId: number, n: number, have: string[]) => Promise<string>; // Mistral or the fallbacks; the fallbacks when not given
  waitMs?: number; // how long to wait for the sim to take the coins (default 3000)
  pollMs?: number; // how often to look (default 50)
};

export type HintRoutes = {
  matches(method: string, pathname: string): boolean;
  handle(req: IncomingMessage, res: ServerResponse, method: string): Promise<void>;
};

const ROUTES = new Set(["GET /api/hint", "POST /api/hint"]);

export function createHintRoutes(options: HintOptions): HintRoutes {
  const { sessionOf, store, pool, state, push, take, readBody } = options;
  const waitMs = options.waitMs ?? 3000;
  const pollMs = options.pollMs ?? 50;
  const write = options.write ?? (async (_brief: PoolBrief, userId: number, n: number, have: string[]) => fallbackHint(pool, userId, n, have));
  const busy = new Set<number>(); // players with a hint being bought or delivered: one at a time each

  const send = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void => {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers });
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

  const paidFor = (workerId: UUID): number => state().Workers.find((w) => w.id === workerId)?.hints ?? 0;

  // What the owner sees: the hints for the brief held now and how many can still be bought.
  const view = (userId: number, briefId: string, workerId: UUID, extra: Record<string, unknown> = {}) => ({
    hints: store.hintsOf(userId, briefId),
    left: Math.max(0, HINT_MAX - paidFor(workerId)),
    price: HINT_PRICE,
    ...extra,
  });

  // Writes and keeps the hint that was paid for. Never fails: the writer falls back, and a writer that throws gets the fallback here.
  async function deliver(userId: number, brief: PoolBrief): Promise<void> {
    const have = store.hintsOf(userId, brief.id);
    const n = store.hintCount(userId) + 1;
    let text: string;
    try {
      text = await write(brief, userId, n, have);
    } catch {
      text = fallbackHint(pool, userId, n, have);
    }
    store.saveHint(userId, brief.id, text);
  }

  async function waitForCoins(workerId: UUID, before: number): Promise<boolean> {
    for (let waited = 0; waited <= waitMs; waited += pollMs) {
      if (paidFor(workerId) > before) return true;
      await new Promise((r) => setTimeout(r, pollMs));
    }
    return paidFor(workerId) > before;
  }

  return {
    matches: (method, pathname) => ROUTES.has(`${method} ${pathname}`),
    async handle(req, res, method) {
      const session = sessionOf(req);
      if (!session) {
        req.resume();
        return send(res, 401, { error: "not signed in" });
      }
      const workerId = workerIdFor(session.login);
      const stored = store.get(session.id);
      const held = stored && isPoolBrief(stored.brief) ? stored.brief : undefined;

      if (method === "GET") {
        req.resume();
        if (!held) return send(res, 200, { hints: [], left: Math.max(0, HINT_MAX - paidFor(workerId)), price: HINT_PRICE });
        // a hint that was paid for and not kept (a crash or a closed tab in between) is delivered now, without charging again
        if (paidFor(workerId) > store.hintCount(session.id) && !busy.has(session.id)) {
          busy.add(session.id);
          try {
            await deliver(session.id, held);
          } finally {
            busy.delete(session.id);
          }
        }
        return send(res, 200, view(session.id, held.id, workerId));
      }

      // a page of another site must not be able to spend someone's coins
      if (!sameOrigin(req)) {
        req.resume();
        return send(res, 403, { error: "forbidden origin" });
      }
      if (!/^application\/json\s*(;|$)/i.test(req.headers["content-type"] ?? "")) {
        req.resume();
        return send(res, 415, { error: "content type must be application/json" });
      }
      const limit = take(session.login.toLowerCase());
      if (!limit.ok) {
        req.resume();
        return send(res, 429, { error: "too many requests" }, { "retry-after": String(retryAfterSeconds(limit.retryAfterMs)) });
      }
      const text = await readBody(req); // nothing in the body counts: the player is the signed-in one and the brief is the one held
      if (text === undefined) return send(res, 413, { error: "body too large" });
      if (!held) return send(res, 409, { error: "no brief yet" });
      if (busy.has(session.id)) return send(res, 409, { error: "busy" });
      busy.add(session.id);
      try {
        const paid = paidFor(workerId);
        if (paid <= store.hintCount(session.id)) {
          // nothing is owed: this is a new purchase
          const reason = whyNoHint(state(), workerId);
          if (reason) return send(res, 409, { error: reason });
          push({ type: "buy_hint", workerId });
          if (!(await waitForCoins(workerId, paid))) return send(res, 409, { error: whyNoHint(state(), workerId) ?? "try again" });
        }
        // the coins are taken (now or earlier): the hint is always delivered
        await deliver(session.id, held);
        send(res, 200, view(session.id, held.id, workerId));
      } finally {
        busy.delete(session.id);
      }
    },
  };
}
