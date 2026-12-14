import type { IncomingMessage, ServerResponse } from "node:http";
import { parseAvatar } from "../../../../packages/shared/src/avatar";
import type { Session } from "../auth/session";
import { retryAfterSeconds, type Take } from "../rateLimit";
import type { AvatarStore } from "./store";

// A signed-in player reads and saves their own avatar. The player is always the one of the
// session, whatever the body says.
export type AvatarOptions = {
  store: AvatarStore;
  now?: () => number;
};

export type AvatarRouteDeps = AvatarOptions & {
  sessionOf: (req: IncomingMessage) => Session | undefined;
  take: (player: string) => Take; // the per-player rate limit
  readBody: (req: IncomingMessage) => Promise<string | undefined>;
};

export type AvatarRoutes = {
  matches(method: string, pathname: string): boolean;
  handle(req: IncomingMessage, res: ServerResponse, method: string): Promise<void>;
};

const ROUTES = new Set(["GET /api/avatar", "POST /api/avatar"]);

export function createAvatarRoutes(deps: AvatarRouteDeps): AvatarRoutes {
  const { store, sessionOf, take, readBody } = deps;
  const now = deps.now ?? Date.now;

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

  return {
    matches: (method, pathname) => ROUTES.has(`${method} ${pathname}`),
    async handle(req, res, method) {
      const session = sessionOf(req);
      if (!session) {
        req.resume();
        return send(res, 401, { error: "not signed in" });
      }
      if (method === "GET") {
        const avatar = store.get(session.id);
        return avatar ? send(res, 200, avatar) : send(res, 404, { error: "no avatar yet" });
      }

      // a page of another site must not be able to set someone's avatar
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
      const avatar = parseAvatar(body);
      if (!avatar) return send(res, 400, { error: "an avatar needs a look from 0 to 3 and hat, scarf and coat colours from 0 to 7" });
      send(res, 200, store.save(session.id, session.login, avatar, now()));
    },
  };
}
