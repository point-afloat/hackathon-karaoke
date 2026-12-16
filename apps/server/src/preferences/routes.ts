import type { IncomingMessage, ServerResponse } from "node:http";
import type { SimInput } from "../../../../packages/sim/src/input/SimInput";
import type { SimState } from "../../../../packages/sim/src/types/simstate";
import { WISH_NAMES, validPreferences, type Wish } from "../../../../packages/sim/src/types/taskKinds";
import type { Session } from "../auth/session";
import { workerIdFor } from "../hookEvents";
import { retryAfterSeconds, type Take } from "../rateLimit";

// What a signed-in player sees and sets of their own character. Nothing here is secret: the
// same values are in every snapshot.
export type PreferenceOptions = {
  sessionOf: (req: IncomingMessage) => Session | undefined;
  state: () => SimState;
  push: (input: SimInput) => void;
  take: (player: string) => Take; // the per-player rate limit
  readBody: (req: IncomingMessage) => Promise<string | undefined>;
  known: (player: string) => void; // tells the players list about a signed-in player
};

export type PreferenceRoutes = {
  matches(method: string, pathname: string): boolean;
  handle(req: IncomingMessage, res: ServerResponse, pathname: string, method: string): Promise<void>;
};

const ROUTES = new Set(["GET /api/preferences", "POST /api/preferences"]);

export function createPreferenceRoutes(options: PreferenceOptions): PreferenceRoutes {
  const { sessionOf, state, push, take, readBody, known } = options;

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

  // The character of a player is the one whose id comes from their login.
  const view = (login: string) => {
    const worker = state().Workers.find((w) => w.id === workerIdFor(login));
    return {
      player: login,
      workerId: workerIdFor(login), // the id of the own elf in the frames (the viewer finds its coins and goods with it)
      joined: worker !== undefined,
      order: worker?.preferences?.order ?? [],
      refused: worker?.preferences?.refused ?? [],
      coins: worker?.coins ?? 0,
      stamina: worker?.stamina ?? 100,
      kinds: WISH_NAMES,
    };
  };

  const kinds = (value: unknown): Wish[] | undefined =>
    value === undefined ? [] : Array.isArray(value) && value.every((k) => typeof k === "string") ? (value as Wish[]) : undefined;

  return {
    matches: (method, pathname) => ROUTES.has(`${method} ${pathname}`),
    async handle(req, res, _pathname, method) {
      const session = sessionOf(req);
      if (!session) {
        req.resume();
        return send(res, 401, { error: "not signed in" });
      }
      if (method === "GET") return send(res, 200, view(session.login));

      // a page of another site must not be able to set someone's preferences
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
      const text = await readBody(req);
      if (text === undefined) return send(res, 413, { error: "body too large" });
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        return send(res, 400, { error: "body is not JSON" });
      }
      if (typeof body !== "object" || body === null || Array.isArray(body)) return send(res, 400, { error: "body must be a JSON object" });
      const order = kinds((body as Record<string, unknown>).order);
      const refused = kinds((body as Record<string, unknown>).refused);
      if (!order || !refused) return send(res, 400, { error: "order and refused must be lists of task kinds" });
      if (!validPreferences(order, refused)) {
        return send(res, 400, { error: "task kinds must be known, not repeated, and not both ordered and refused" });
      }

      // always the signed-in player's own character, whatever the body says; the join makes
      // sure it exists (a join for an existing character is ignored by the sim)
      const workerId = workerIdFor(session.login);
      known(session.login);
      push({ type: "worker_join", workerId });
      push({ type: "set_preferences", workerId, order, refused });
      send(res, 202, { accepted: true });
    },
  };
}
