import type { IncomingMessage, ServerResponse } from "node:http";
import type { Session } from "../auth/session";
import { workerIdFor } from "../hookEvents";
import { createTokenBuckets, retryAfterSeconds, type BucketSettings } from "../rateLimit";

// A signed-in player found the man in the striped hat on the plaza (POST). The route only queues the find for the player's elf; the sim
// decides whether it counts (only the first find of the day does), so the answer is 202 either way and the page learns the
// outcome from the state it follows.
export const STRIPES_LIMIT: BucketSettings = { capacity: 5, perSecond: 0.2 };

export type StripesRouteDeps = {
  sessionOf: (req: IncomingMessage) => Session | undefined;
  // Queues the find for this elf.
  find: (workerId: ReturnType<typeof workerIdFor>) => void;
  now: () => number;
  maxPlayers: number;
};

export type StripesRoutes = {
  matches(method: string, pathname: string): boolean;
  handle(req: IncomingMessage, res: ServerResponse): void;
};

export function createStripesRoutes(deps: StripesRouteDeps): StripesRoutes {
  const limit = createTokenBuckets({ ...STRIPES_LIMIT, now: deps.now, maxKeys: deps.maxPlayers });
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
    matches: (method, pathname) => pathname === "/api/stripes" && method === "POST",
    handle(req, res) {
      req.resume();
      const session = deps.sessionOf(req);
      if (!session) return send(res, 401, { error: "not signed in" });
      // a page of another site must not be able to find him for someone
      if (!sameOrigin(req)) return send(res, 403, { error: "forbidden origin" });
      const workerId = workerIdFor(session.login);
      const taken = limit.take(workerId);
      if (!taken.ok) return send(res, 429, { error: "too many requests" }, { "retry-after": String(retryAfterSeconds(taken.retryAfterMs)) });
      deps.find(workerId);
      send(res, 202, { accepted: true });
    },
  };
}
