import type { IncomingMessage, ServerResponse } from "node:http";
import { GOODS, goodById, whyNot, whyNotWorn } from "../../../../packages/sim/src/goods/goods";
import type { SimInput } from "../../../../packages/sim/src/input/SimInput";
import type { SimState } from "../../../../packages/sim/src/types/simstate";
import type { Session } from "../auth/session";
import { workerIdFor } from "../hookEvents";
import { retryAfterSeconds, type Take } from "../rateLimit";

// A signed-in player buys a good at a stall with the coins of their own elf. The route checks the same rules as the sim against the
// current state (to give a plain reason), then pushes one input; the sim checks again when it applies it. Nothing here is secret.
export type PurchaseOptions = {
  sessionOf: (req: IncomingMessage) => Session | undefined;
  state: () => SimState;
  push: (input: SimInput) => void;
  take: (player: string) => Take; // the per-player rate limit
  readBody: (req: IncomingMessage) => Promise<string | undefined>;
};

export type PurchaseRoutes = {
  matches(method: string, pathname: string): boolean;
  handle(req: IncomingMessage, res: ServerResponse, method: string, pathname?: string): Promise<void>;
};

const ROUTES = new Set(["GET /api/goods", "POST /api/purchase", "POST /api/wear"]);

export function createPurchaseRoutes(options: PurchaseOptions): PurchaseRoutes {
  const { sessionOf, state, push, take, readBody } = options;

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
    async handle(req, res, method, pathname) {
      if (method === "GET") {
        req.resume();
        return send(res, 200, GOODS);
      }
      const session = sessionOf(req);
      if (!session) {
        req.resume();
        return send(res, 401, { error: "not signed in" });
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
      const text = await readBody(req);
      if (text === undefined) return send(res, 413, { error: "body too large" });
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        return send(res, 400, { error: "body is not JSON" });
      }
      const fields = (typeof body === "object" && body !== null && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
      if (pathname === "/api/wear") {
        // put a cosmetic the player has bought on or off: always the signed-in player's own elf, whatever the body says
        if (typeof fields["itemId"] !== "string" || typeof fields["on"] !== "boolean") return send(res, 400, { error: "itemId must be a text and on true or false" });
        const wearer = workerIdFor(session.login);
        const now = state();
        const why = whyNotWorn(now, wearer, fields["itemId"]);
        if (why) return send(res, 409, { error: why });
        push({ type: "set_worn", workerId: wearer, itemId: fields["itemId"], on: fields["on"] });
        const worn = now.Workers.find((w) => w.id === wearer)?.wears ?? [];
        const wears = fields["on"] ? (worn.includes(fields["itemId"]) ? worn : [...worn, fields["itemId"]]) : worn.filter((id) => id !== fields["itemId"]);
        return send(res, 200, { wears });
      }
      const { stallId, itemId } = (typeof body === "object" && body !== null && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
      if (typeof stallId !== "string" || typeof itemId !== "string") return send(res, 400, { error: "stallId and itemId must be texts" });

      // always the signed-in player's own elf, whatever the body says
      const workerId = workerIdFor(session.login);
      const current = state();
      const reason = whyNot(current, workerId, stallId as never, itemId);
      if (reason) return send(res, 409, { error: reason });
      push({ type: "buy_item", workerId, stallId: stallId as never, itemId });
      const coins = (current.Workers.find((w) => w.id === workerId)?.coins ?? 0) - goodById(itemId)!.price;
      send(res, 200, { coins });
    },
  };
}
