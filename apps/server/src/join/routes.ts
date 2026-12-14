import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Session } from "../auth/session";
import { workerIdFor } from "../hookEvents";
import { renderSetupScript } from "./setupScript";
import { createTokenBuckets, retryAfterSeconds, type BucketSettings } from "../rateLimit";

// How a player joins from their own machine. A signed-in player asks for a join code (shown in the viewer inside a ready-made command);
// the hook script swaps it, once, for the team token and the player's name. So the token never appears in the command, the shell history
// or a screenshot, and the name is the one of the GitHub sign-in. Codes live in memory only.
export const CODE_LENGTH = 8;
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0 O 1 I L
export const CODE_LIFETIME_MS = 15 * 60 * 1000;

export type JoinLimits = { perPlayer: BucketSettings; perAddress: BucketSettings; overall: BucketSettings };
export const DEFAULT_JOIN_LIMITS: JoinLimits = {
  perPlayer: { capacity: 5, perSecond: 0.1 }, // asking for codes
  perAddress: { capacity: 20, perSecond: 0.33 }, // trying codes
  overall: { capacity: 60, perSecond: 1 },
};

export type JoinRouteDeps = {
  sessionOf: (req: IncomingMessage) => Session | undefined;
  token: string;
  publicUrl: string; // no trailing slash
  scriptPath: string;
  setupPath: string; // the template of the Python setup script a signed-in player downloads
  rulesPath: string;
  readBody: (req: IncomingMessage) => Promise<string | undefined>;
  now: () => number; // the clock of the rate limits and the codes
  wallNow?: () => number; // the times shown in the join status
  limits?: Partial<JoinLimits>;
  maxCodes: number;
};

// What the server has seen from one signed-in player, as epoch milliseconds; a time is missing until it has happened.
export type JoinStatus = { now: number; redeemedAt?: number; lastEventAt?: number; lastCommitAt?: number };

export type JoinRoutes = {
  // An event of a signed-in player was accepted (and whether it was a commit), for their join status.
  record(workerId: string, commit: boolean): void;
  matches(method: string, pathname: string): boolean;
  handle(req: IncomingMessage, res: ServerResponse, method: string, pathname: string): Promise<void>;
};

const ROUTES = new Set(["POST /api/join-code", "POST /api/join", "GET /hook/market-hook.mjs", "GET /hook/setup.py", "GET /hook/rules.md", "GET /api/join-status"]);

const makeCode = (): string => Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
const shown = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`;
const normalized = (text: unknown): string => (typeof text === "string" ? text.toUpperCase().replace(/[^A-Z0-9]/g, "") : "");

export function createJoinRoutes(deps: JoinRouteDeps): JoinRoutes {
  const { sessionOf, token, publicUrl, scriptPath, setupPath, rulesPath, readBody, now, maxCodes } = deps;
  const limits = { ...DEFAULT_JOIN_LIMITS, ...deps.limits };
  const asking = createTokenBuckets({ ...limits.perPlayer, now, maxKeys: maxCodes });
  const trying = createTokenBuckets({ ...limits.perAddress, now, maxKeys: 1000 });
  const overall = createTokenBuckets({ ...limits.overall, now });
  const downloading = createTokenBuckets({ capacity: 10, perSecond: 0.1, now, maxKeys: maxCodes }); // setup downloads, per player

  const codes = new Map<string, { login: string; expiresAt: number }>(); // by code
  const codeOf = new Map<string, string>(); // a player's live code
  const wallNow = deps.wallNow ?? Date.now;
  const seen = new Map<string, Omit<JoinStatus, "now">>(); // by worker id; at most one entry per signed-in player

  const prune = (): void => {
    const time = now();
    for (const [code, entry] of codes) {
      if (entry.expiresAt <= time) {
        codes.delete(code);
        if (codeOf.get(entry.login) === code) codeOf.delete(entry.login);
      }
    }
  };

  const send = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void => {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers });
    res.end(JSON.stringify(body));
  };
  const tooMany = (req: IncomingMessage, res: ServerResponse, retryAfterMs: number): void => {
    req.resume();
    send(res, 429, { error: "too many requests" }, { "retry-after": String(retryAfterSeconds(retryAfterMs)) });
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
  const isJson = (req: IncomingMessage): boolean => /^application\/json\s*(;|$)/i.test(req.headers["content-type"] ?? "");

  async function handleCode(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const session = sessionOf(req);
    if (!session) {
      req.resume();
      return send(res, 401, { error: "not signed in" });
    }
    // a page of another site must not be able to replace someone's code
    if (!sameOrigin(req)) {
      req.resume();
      return send(res, 403, { error: "forbidden origin" });
    }
    req.resume();
    const limit = asking.take(session.login.toLowerCase());
    if (!limit.ok) return tooMany(req, res, limit.retryAfterMs);
    prune();
    const login = session.login;
    const old = codeOf.get(login);
    if (old) codes.delete(old); // a new code replaces the old one
    if (codes.size >= maxCodes) return send(res, 503, { error: "too many codes are open, try again in a few minutes" });
    let code = makeCode();
    while (codes.has(code)) code = makeCode();
    codes.set(code, { login, expiresAt: now() + CODE_LIFETIME_MS });
    codeOf.set(login, code);
    const url = `${publicUrl}/hook/market-hook.mjs`;
    const args = `join --url ${publicUrl} --code ${shown(code)}`;
    send(res, 200, {
      code: shown(code),
      expiresInSeconds: CODE_LIFETIME_MS / 1000,
      command: `curl -fsSL ${url} | node --input-type=module - ${args}`,
      commandWindows: `irm ${url} | node --input-type=module - ${args}`,
    });
  }

  async function handleJoin(req: IncomingMessage, res: ServerResponse): Promise<void> {
    // every attempt costs, whether or not the code is right, so guessing is slow
    const address = overall.take("all");
    if (!address.ok) return tooMany(req, res, address.retryAfterMs);
    const own = trying.take(req.socket.remoteAddress ?? "unknown");
    if (!own.ok) return tooMany(req, res, own.retryAfterMs);
    if (!isJson(req)) {
      req.resume();
      return send(res, 415, { error: "content type must be application/json" });
    }
    const text = await readBody(req);
    if (text === undefined) return send(res, 413, { error: "body too large" });
    let given = "";
    try {
      given = normalized((JSON.parse(text) as { code?: unknown } | null)?.code);
    } catch {
      /* the same answer as a wrong code */
    }
    prune();
    const entry = given.length === CODE_LENGTH ? codes.get(given) : undefined;
    // a wrong, a used and an expired code all get exactly this answer
    if (!entry) return send(res, 403, { error: "code not accepted" });
    codes.delete(given);
    if (codeOf.get(entry.login) === given) codeOf.delete(entry.login);
    const key = workerIdFor(entry.login);
    if (seen.has(key) || seen.size < maxCodes) seen.set(key, { ...seen.get(key), redeemedAt: wallNow() });
    send(res, 200, { token, player: entry.login });
  }

  // the Python setup script with the market's address, the team token and the player's login filled in: signed-in players only,
  // never cached, and not for a page of another site
  async function handleSetup(req: IncomingMessage, res: ServerResponse): Promise<void> {
    req.resume();
    const session = sessionOf(req);
    if (!session) return send(res, 401, { error: "not signed in" });
    if (req.headers["sec-fetch-site"] === "cross-site") return send(res, 403, { error: "forbidden origin" });
    const limit = downloading.take(session.login.toLowerCase());
    if (!limit.ok) return tooMany(req, res, limit.retryAfterMs);
    let text: string;
    try {
      text = renderSetupScript(await readFile(setupPath, "utf8"), { url: publicUrl, token, player: session.login });
    } catch {
      return send(res, 500, { error: "the setup script is not available" });
    }
    const key = workerIdFor(session.login);
    if (seen.has(key) || seen.size < maxCodes) seen.set(key, { ...seen.get(key), redeemedAt: wallNow() });
    res
      .writeHead(200, {
        "content-type": "text/x-python; charset=utf-8",
        "content-disposition": 'attachment; filename="souk-setup.py"',
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      })
      .end(text);
  }

  // a player sees only their own times
  function handleStatus(req: IncomingMessage, res: ServerResponse): void {
    const session = sessionOf(req);
    if (!session) {
      req.resume();
      return send(res, 401, { error: "not signed in" });
    }
    req.resume();
    const status: JoinStatus = { now: wallNow(), ...seen.get(workerIdFor(session.login)) };
    send(res, 200, status);
  }

  // public files, the same for everyone and with no secret in them
  async function handleFile(res: ServerResponse, path: string, type: string): Promise<void> {
    try {
      const body = await readFile(path);
      res.writeHead(200, { "content-type": type, "cache-control": "no-store" }).end(body);
    } catch {
      res.writeHead(404).end("not found");
    }
  }

  return {
    record(workerId, commit) {
      const entry = seen.get(workerId);
      if (!entry && seen.size >= maxCodes) return;
      const time = wallNow();
      seen.set(workerId, { ...entry, lastEventAt: time, ...(commit ? { lastCommitAt: time } : {}) });
    },
    matches: (method, pathname) => ROUTES.has(`${method} ${pathname}`),
    async handle(req, res, method, pathname) {
      if (method === "GET") {
        if (pathname === "/api/join-status") return handleStatus(req, res);
        if (pathname === "/hook/setup.py") return handleSetup(req, res);
        return pathname === "/hook/rules.md"
          ? handleFile(res, rulesPath, "text/markdown; charset=utf-8")
          : handleFile(res, scriptPath, "text/javascript; charset=utf-8");
      }
      return pathname === "/api/join-code" ? handleCode(req, res) : handleJoin(req, res);
    },
  };
}
