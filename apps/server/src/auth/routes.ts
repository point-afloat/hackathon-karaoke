import { randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AuthConfig } from "./config";
import { GitHubError, authorizeUrl, signInWithCode, type FetchLike } from "./github";
import {
  SESSION_COOKIE,
  SESSION_SECONDS,
  STATE_COOKIE,
  STATE_SECONDS,
  clearCookie,
  parseCookies,
  setCookie,
  signSession,
  verifySession,
  type Session,
} from "./session";

export type AuthOptions = {
  config: AuthConfig;
  // Injectable for tests: GitHub, the clock (milliseconds) and the state values.
  fetch?: FetchLike;
  now?: () => number;
  randomState?: () => string;
  // Called with every valid session the server sees, so the server can know who has signed in.
  onSession?: (session: Session) => void;
};

export type AuthRoutes = {
  // Whether this request is one of the sign-in routes.
  matches(method: string, pathname: string): boolean;
  handle(req: IncomingMessage, res: ServerResponse, pathname: string): Promise<void>;
  // The session of a request, if it has a valid one (for other routes that need a user).
  sessionOf(req: IncomingMessage): Session | undefined;
};

const ROUTES = new Set(["GET /auth/login", "GET /auth/callback", "POST /auth/logout", "GET /api/me"]);
const CODE = /^[\w.-]{1,256}$/;

function sameString(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function createAuthRoutes(options: AuthOptions): AuthRoutes {
  const { config } = options;
  const fetchFn: FetchLike = options.fetch ?? ((url, init) => fetch(url, init));
  const now = options.now ?? Date.now;
  const randomState = options.randomState ?? (() => randomBytes(16).toString("hex"));
  const redirectUri = `${config.publicUrl}/auth/callback`;
  const secure = config.secureCookies;

  const send = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string | string[]> = {}): void => {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers });
    res.end(JSON.stringify(body));
  };
  const redirect = (res: ServerResponse, location: string, cookies: string[]): void => {
    res.writeHead(302, { location, "cache-control": "no-store", "set-cookie": cookies });
    res.end();
  };
  const sessionOf = (req: IncomingMessage): Session | undefined => {
    const session = verifySession(parseCookies(req.headers.cookie)[SESSION_COOKIE], config.sessionSecret, Math.floor(now() / 1000));
    if (session) options.onSession?.(session);
    return session;
  };

  function login(res: ServerResponse): void {
    const state = randomState();
    redirect(res, authorizeUrl({ clientId: config.clientId, redirectUri, state }), [
      setCookie(STATE_COOKIE, state, { secure, maxAgeSeconds: STATE_SECONDS, path: "/auth" }),
    ]);
  }

  async function callback(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const query = new URL(req.url ?? "/", "http://localhost").searchParams;
    const cleared = clearCookie(STATE_COOKIE, { secure, path: "/auth" });
    const state = query.get("state");
    const code = query.get("code");
    const expected = parseCookies(req.headers.cookie)[STATE_COOKIE];

    // the state must come back exactly as it was set in this browser
    if (!state || !expected || !sameString(state, expected)) {
      return send(res, 400, { error: "invalid sign-in state, please start again" }, { "set-cookie": cleared });
    }
    if (query.has("error") || !code || !CODE.test(code)) {
      return send(res, 400, { error: "sign-in was cancelled or incomplete" }, { "set-cookie": cleared });
    }

    let user;
    try {
      user = await signInWithCode(fetchFn, { clientId: config.clientId, clientSecret: config.clientSecret, code, redirectUri });
    } catch (error) {
      // the message of a GitHubError is fixed text; anything else is not printed at all
      console.error("Sign-in failed:", error instanceof GitHubError ? error.message : "unexpected error");
      return send(res, 502, { error: "sign-in with GitHub failed" }, { "set-cookie": cleared });
    }

    if (!config.allowedLogins.includes(user.login.toLowerCase())) {
      return send(res, 403, { error: "this market is for the hackathon team only" }, { "set-cookie": cleared });
    }

    const session: Session = {
      id: user.id,
      login: user.login,
      ...(user.avatar ? { avatar: user.avatar } : {}),
      exp: Math.floor(now() / 1000) + SESSION_SECONDS,
    };
    redirect(res, "/", [
      cleared,
      setCookie(SESSION_COOKIE, signSession(session, config.sessionSecret), { secure, maxAgeSeconds: SESSION_SECONDS, path: "/" }),
    ]);
  }

  function logout(req: IncomingMessage, res: ServerResponse): void {
    // a page of another site must not be able to sign someone out
    const origin = req.headers.origin;
    if (origin !== undefined) {
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {
        /* stays empty: refused below */
      }
      if (originHost !== req.headers.host) return send(res, 403, { error: "forbidden origin" });
    }
    send(res, 200, { ok: true }, { "set-cookie": clearCookie(SESSION_COOKIE, { secure, path: "/" }) });
  }

  function me(req: IncomingMessage, res: ServerResponse): void {
    const session = sessionOf(req);
    if (!session) return send(res, 401, { error: "not signed in" });
    send(res, 200, { id: session.id, login: session.login, ...(session.avatar ? { avatar: session.avatar } : {}) });
  }

  return {
    matches: (method, pathname) => ROUTES.has(`${method} ${pathname}`),
    sessionOf,
    async handle(req, res, pathname) {
      switch (pathname) {
        case "/auth/login":
          return login(res);
        case "/auth/callback":
          return callback(req, res);
        case "/auth/logout":
          return logout(req, res);
        default:
          return me(req, res);
      }
    },
  };
}
