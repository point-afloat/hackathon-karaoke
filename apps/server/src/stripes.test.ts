import { afterEach, describe, expect, it } from "vitest";
import { loadAuthConfig } from "./auth/config";
import type { FetchLike } from "./auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "./auth/session";
import { parseDebugAction } from "./debugActions";
import { STRIPES_LIMIT } from "./stripes/routes";
import { startTestMarket } from "./testHelpers";

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

describe("the debug action", () => {
  it("finds him with a worker that is not in the market", () => {
    const parsed = parseDebugAction({ action: "stripes" });
    expect(parsed.ok && parsed.input.type).toBe("find_stripes");
  });
});

describe("POST /api/stripes", () => {
  const settings = loadAuthConfig({
    GITHUB_CLIENT_ID: "id",
    GITHUB_CLIENT_SECRET: "client-secret-value",
    SESSION_SECRET: "a-session-secret-that-is-long-enough!!",
    ALLOWED_GITHUB_USERS: "ann,ben",
    PUBLIC_URL: "http://127.0.0.1:8080",
  });
  if (!settings.enabled) throw new Error("test config must be valid");
  let started: Awaited<ReturnType<typeof startTestMarket>> | undefined;
  afterEach(async () => {
    await started?.market.close();
    started = undefined;
  });

  const start = async () => {
    let login = "ann";
    const github: FetchLike = async (url) => (url.includes("access_token") ? json({ access_token: "t" }) : json({ id: 1000 + login.charCodeAt(0), login }));
    started = await startTestMarket({ tree: { start: "09:00", end: "14:00", slotMinutes: 60, tz: "Europe/Berlin", players: 1 }, auth: { config: settings.config, fetch: github, randomState: () => "st" } });
    const signIn = async (who: string) => {
      login = who;
      const cb = await fetch(`${started!.url}/auth/callback?code=c&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
      return cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
    };
    const find = (cookie: string, headers: Record<string, string> = {}) => fetch(`${started!.url}/api/stripes`, { method: "POST", headers: { ...(cookie ? { cookie } : {}), ...headers } });
    // one tick of the hand-driven clock, then what the state says
    const stripes = async (cookie: string) => {
      started!.time.advance(1000);
      return ((await (await fetch(`${started!.url}/api/state`, { headers: { cookie } })).json()) as { state: { stripes?: { foundBy: string } } }).state.stripes;
    };
    return { signIn, find, stripes };
  };

  it("queues the find for a signed-in player (202) and the sim keeps only the first one", async () => {
    const { signIn, find, stripes } = await start();
    const ann = await signIn("ann");
    const ben = await signIn("ben");
    expect((await find(ann)).status).toBe(202);
    const first = await stripes(ann);
    expect(first).toBeDefined();
    expect((await find(ben)).status).toBe(202);
    expect(await stripes(ben)).toEqual(first);
  });

  it("answers 401 without a session, 403 for another origin, and 429 over the limit", async () => {
    const { signIn, find } = await start();
    expect((await find("")).status).toBe(401);
    const ann = await signIn("ann");
    expect((await find(ann, { origin: "http://evil.example" })).status).toBe(403);
    let last = 202;
    for (let i = 0; i < STRIPES_LIMIT.capacity + 2; i++) last = (await find(ann)).status;
    expect(last).toBe(429);
  });
});
