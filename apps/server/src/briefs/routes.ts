import type { IncomingMessage, ServerResponse } from "node:http";
import type { Session } from "../auth/session";
import { secureRandom, drawIngredients } from "./draw";
import { loadGenerator, type GeneratorData } from "./generator";
import { withTemplateFallback } from "./riddleMaker";
import type { Stitcher } from "./stitch";
import { isProblemBrief, type Brief, type BriefStore, type ProblemBrief } from "./store";

export type BriefOptions = {
  store: BriefStore;
  random?: () => number; // injectable for tests
  data?: GeneratorData; // generator.json; the file of the code when not given
  stitch?: Stitcher; // writes the text of a brief (see withTemplateFallback); the template text when not given
  now?: () => number;
  // Told that this player asked for their surprise (a POST), whether or not they already had a brief: only who, never what.
  onTaken?: (userId: number) => void;
};

export type BriefRoutes = {
  matches(method: string, pathname: string): boolean;
  handle(req: IncomingMessage, res: ServerResponse, pathname: string, method: string): Promise<void>;
};

const ROUTES = new Set(["GET /api/brief", "POST /api/brief", "GET /api/riddles"]);

export function createBriefRoutes(options: BriefOptions & { sessionOf: (req: IncomingMessage) => Session | undefined }): BriefRoutes {
  const { store, sessionOf } = options;
  const random = options.random ?? secureRandom;
  const now = options.now ?? Date.now;
  const data = options.data ?? loadGenerator();
  const stitch = options.stitch ?? withTemplateFallback(undefined, data);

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

  // What the owner sees of a stored brief.
  // A brief of the new kind comes with the hosting rules of the data file, read each time (not stored).
  const view = (stored: { brief: Brief; riddle: string; drawnAt: number }) => ({
    brief: stored.brief,
    riddle: stored.riddle,
    drawnAt: stored.drawnAt,
    ...(isProblemBrief(stored.brief) ? { hostingRules: data.hostingRules } : {}),
  });

  return {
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
      options.onTaken?.(session.id);
      const existing = store.get(session.id);
      if (existing) return send(res, 200, view(existing));
      const ingredients = drawIngredients(random, data);
      const text = await stitch(ingredients);
      const brief: ProblemBrief = {
        kind: "problem",
        ...ingredients,
        title: text.title,
        problem: text.problem,
        question: text.question,
        constraints: text.constraints,
      };
      const saved = store.save({ userId: session.id, login: session.login, brief, riddle: text.riddle, drawnAt: now() });
      // a simultaneous draw may have won: then the answer is that brief, and not a new one
      send(res, JSON.stringify(saved.brief) === JSON.stringify(brief) ? 201 : 200, view(saved));
    },
  };
}
