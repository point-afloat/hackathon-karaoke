import type { IncomingMessage, ServerResponse } from "node:http";
import type { Session } from "../auth/session";
import { workerIdFor } from "../hookEvents";
import { createTokenBuckets, retryAfterSeconds, type BucketSettings } from "../rateLimit";

// The market waits until every allowed player has said they are ready. A signed-in player presses the button of the intro (POST) and
// the page asks how many are ready (GET). When the number reaches `needed`, the opening starts (`onAllReady`, once). The set of ready
// players lives in memory only: after a restart before the opening they press the button again, and after the opening it does not matter.
export const READY_LIMIT: BucketSettings = { capacity: 10, perSecond: 0.5 };

export type ReadyAnswer = { needed: number; ready: number; you: boolean; open: boolean };

export type ReadyRouteDeps = {
  sessionOf: (req: IncomingMessage) => Session | undefined;
  needed: number;
  // True once the opening has started (La Befana is called or the market is open), or no market waits.
  isOpen: () => boolean;
  // Called at most once, with the last press; the opening takes it from there.
  onAllReady: () => void;
  // Called when a press is counted (the opening has not started): lets something be prepared early, such as the fresh briefs.
  onReady?: () => void;
  now: () => number;
  maxPlayers: number;
};

export type ReadyRoutes = {
  // The GitHub user ids of the players who pressed the button.
  readyIds(): number[];
  matches(method: string, pathname: string): boolean;
  handle(req: IncomingMessage, res: ServerResponse, method: string): void;
};

export function createReadyRoutes(deps: ReadyRouteDeps): ReadyRoutes {
  const { sessionOf, needed, isOpen, onAllReady } = deps;
  const ready = new Set<string>(); // worker ids of the players who pressed the button
  const userIds = new Map<string, number>(); // and their GitHub user ids
  const limit = createTokenBuckets({ ...READY_LIMIT, now: deps.now, maxKeys: deps.maxPlayers });
  let asked = false;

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
  const answer = (workerId: string): ReadyAnswer => ({ needed, ready: Math.min(ready.size, needed), you: ready.has(workerId), open: asked || isOpen() });

  return {
    readyIds: () => [...userIds.values()],
    matches: (method, pathname) => pathname === "/api/ready" && (method === "GET" || method === "POST"),
    handle(req, res, method) {
      req.resume();
      const session = sessionOf(req);
      if (!session) return send(res, 401, { error: "not signed in" });
      const workerId = workerIdFor(session.login);
      if (method === "GET") return send(res, 200, answer(workerId));
      // a page of another site must not be able to press the button for someone
      if (!sameOrigin(req)) return send(res, 403, { error: "forbidden origin" });
      const taken = limit.take(workerId);
      if (!taken.ok) return send(res, 429, { error: "too many requests" }, { "retry-after": String(retryAfterSeconds(taken.retryAfterMs)) });
      if (!isOpen() && ready.size < deps.maxPlayers) {
        ready.add(workerId);
        userIds.set(workerId, session.id);
        deps.onReady?.();
      }
      if (!asked && !isOpen() && ready.size >= needed) {
        asked = true;
        onAllReady();
      }
      send(res, 200, answer(workerId));
    },
  };
}
