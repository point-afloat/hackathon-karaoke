import type { IncomingMessage, ServerResponse } from "node:http";
import type { Session } from "../auth/session";
import { secureRandom } from "../briefs/draw";
import type { BriefStore } from "../briefs/store";
import { makeAmendmentMaker, type AmendmentMaker } from "./amendments";
import { MAX_NUMBER, makeCard } from "./card";
import type { TombolaStore } from "./store";
import { decideAwards } from "./tiers";

export type TombolaOptions = {
  store: TombolaStore;
  briefs?: BriefStore; // where the brief of a winner is read to tailor the amendment
  organizers?: readonly string[]; // lowercase GitHub logins who may draw
  amendment?: AmendmentMaker;
  random?: () => number; // injectable for tests
  now?: () => number;
};

export type TombolaRoutes = {
  matches(method: string, pathname: string): boolean;
  handle(req: IncomingMessage, res: ServerResponse, pathname: string, method: string): Promise<void>;
};

const ROUTES = new Set(["GET /api/tombola", "GET /api/tombola/public", "POST /api/tombola/draw"]);

export function createTombolaRoutes(options: TombolaOptions & { sessionOf: (req: IncomingMessage) => Session | undefined }): TombolaRoutes {
  const { store, sessionOf } = options;
  const organizers = new Set((options.organizers ?? []).map((l) => l.toLowerCase()));
  const random = options.random ?? secureRandom;
  const now = options.now ?? Date.now;
  const makeAmendment = options.amendment ?? makeAmendmentMaker({});

  const send = (res: ServerResponse, status: number, body: unknown): void => {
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

  // Everything that changes the game runs one after the other.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const result = chain.then(work);
    chain = result.then(() => undefined, () => undefined);
    return result;
  };

  // Awards every tier that someone has reached and nobody has won, from all draws so far.
  async function evaluate(): Promise<void> {
    const awarded = new Set(store.awards().map((a) => a.tier));
    const cards = store.cards();
    for (const award of decideAwards(cards, store.draws(), awarded)) {
      const login = cards.find((c) => c.userId === award.userId)!.login;
      const amendment = award.tier === "ambo" ? await makeAmendment(options.briefs?.get(award.userId)?.brief) : undefined;
      store.saveAward({ ...award, login, ...(amendment ? { amendment } : {}) });
    }
  }

  const publicView = () => ({
    draws: store.draws(),
    prizes: store.awards().map((a) => ({ tier: a.tier, login: a.login, seq: a.seq })),
  });

  return {
    matches: (method, pathname) => ROUTES.has(`${method} ${pathname}`),
    async handle(req, res, pathname, method) {
      if (pathname === "/api/tombola/public") return send(res, 200, publicView());

      const session = sessionOf(req);
      if (!session) return send(res, 401, { error: "not signed in" });
      const isOrganizer = organizers.has(session.login.toLowerCase());

      if (method === "GET") {
        // a player's card is made on the first ask, then kept
        const entry = await serial(async () => {
          let existing = store.getCard(session.id);
          if (!existing) {
            existing = store.saveCard({ userId: session.id, login: session.login, card: makeCard(random) });
            await evaluate();
          }
          return existing;
        });
        const mine = store.awards().filter((a) => a.userId === session.id);
        return send(res, 200, {
          organizer: isOrganizer,
          card: entry.card,
          prizes: mine.map((a) => ({ tier: a.tier, seq: a.seq, ...(a.amendment ? { amendment: a.amendment } : {}) })),
        });
      }

      if (!sameOrigin(req)) return send(res, 403, { error: "forbidden origin" });
      if (!isOrganizer) return send(res, 403, { error: "only an organizer can draw" });
      const result = await serial(async () => {
        const drawn = new Set(store.draws());
        const left = Array.from({ length: MAX_NUMBER }, (_, i) => i + 1).filter((n) => !drawn.has(n));
        if (left.length === 0) return undefined;
        const number = left[Math.floor(random() * left.length)]!;
        const seq = store.addDraw(number, now());
        const before = new Set(store.awards().map((a) => a.tier));
        await evaluate();
        const won = store.awards().filter((a) => !before.has(a.tier)).map((a) => ({ tier: a.tier, login: a.login }));
        return { number, seq, prizes: won };
      });
      if (!result) return send(res, 409, { error: "all numbers are drawn" });
      send(res, 200, result);
    },
  };
}
