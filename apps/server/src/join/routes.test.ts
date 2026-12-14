import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadAuthConfig } from "../auth/config";
import type { FetchLike } from "../auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "../auth/session";
import { startTestMarket } from "../testHelpers";
import { CODE_ALPHABET, CODE_LIFETIME_MS } from "./routes";

const settings = loadAuthConfig({
  GITHUB_CLIENT_ID: "id",
  GITHUB_CLIENT_SECRET: "client-secret-value",
  SESSION_SECRET: "a-session-secret-that-is-long-enough!!",
  ALLOWED_GITHUB_USERS: "alice,bob",
  PUBLIC_URL: "https://market.example",
});
if (!settings.enabled) throw new Error("test config must be valid");
const fakeGitHub: FetchLike = async (url, init) => {
  if (url.includes("access_token")) return new Response(JSON.stringify({ access_token: `token-${new URLSearchParams(String(init?.body)).get("code")}` }));
  const login = String((init?.headers as Record<string, string>)["authorization"]).replace("Bearer token-code-", "");
  return new Response(JSON.stringify({ id: login === "alice" ? 11 : 22, login }));
};

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  await started?.market.close();
  started = undefined;
});

const dir = mkdtempSync(join(tmpdir(), "join-"));
const script = join(dir, "market-hook.mjs");
const setupTemplate = join(dir, "market-setup.py");
writeFileSync(setupTemplate, 'URL = "@@MARKET_URL@@"\nTOKEN = "@@MARKET_TOKEN@@"\nPLAYER = "@@MARKET_PLAYER@@"\n');
writeFileSync(script, "// the hook script\nconsole.log('hello');\n");

const withSignIn = async (extra: object = {}) =>
  (started = await startTestMarket({ hookScript: script, setupScript: setupTemplate, auth: { config: settings.config, fetch: fakeGitHub, randomState: () => "st" }, ...extra }));
async function signIn(s: Started, login: string): Promise<string> {
  const cb = await fetch(`${s.url}/auth/callback?code=code-${login}&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
  return cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
}
const askCode = (s: Started, cookie?: string, headers: Record<string, string> = {}) =>
  fetch(`${s.url}/api/join-code`, { method: "POST", headers: { ...(cookie ? { cookie } : {}), ...headers } });
const redeem = (s: Started, code: string, contentType = "application/json") =>
  fetch(`${s.url}/api/join`, { method: "POST", headers: { "content-type": contentType }, body: JSON.stringify({ code }) });
const newCode = async (s: Started, login = "alice") => ((await (await askCode(s, await signIn(s, login))).json()) as { code: string }).code;

describe("POST /api/join-code", () => {
  it("answers 401 without a session", async () => {
    const s = await withSignIn();
    expect((await askCode(s)).status).toBe(401);
  });

  it("gives a code of 8 characters with no look-alikes, and a ready-made command that has the code and not the token", async () => {
    const s = await withSignIn();
    const res = await askCode(s, await signIn(s, "alice"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { code: string; expiresInSeconds: number; command: string; commandWindows: string };
    expect(body.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect([...body.code.replace("-", "")].every((c) => CODE_ALPHABET.includes(c))).toBe(true);
    expect(body.expiresInSeconds).toBe(900);
    expect(body.command).toBe(`curl -fsSL https://market.example/hook/market-hook.mjs | node --input-type=module - join --url https://market.example --code ${body.code}`);
    expect(body.commandWindows).toContain("irm https://market.example/hook/market-hook.mjs | node --input-type=module - join");
    expect(JSON.stringify(body)).not.toContain("secret"); // the team token of the test market
  });

  it("refuses a page of another site", async () => {
    const s = await withSignIn();
    expect((await askCode(s, await signIn(s, "alice"), { origin: "https://evil.example" })).status).toBe(403);
  });

  it("slows down a player who keeps asking", async () => {
    const s = await withSignIn({ joinLimits: { perPlayer: { capacity: 2, perSecond: 0.001 } } });
    const cookie = await signIn(s, "alice");
    expect((await askCode(s, cookie)).status).toBe(200);
    expect((await askCode(s, cookie)).status).toBe(200);
    expect((await askCode(s, cookie)).status).toBe(429);
  });
});

describe("POST /api/join", () => {
  it("gives the token and the player's name once", async () => {
    const s = await withSignIn();
    const code = await newCode(s);
    const first = await redeem(s, code);
    expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toBe("no-store");
    expect(await first.json()).toEqual({ token: "secret", player: "alice" });
    const second = await redeem(s, code);
    expect(second.status).toBe(403);
  });

  it("takes the code in any case, with or without the dash", async () => {
    const s = await withSignIn();
    const code = await newCode(s);
    expect((await redeem(s, code.toLowerCase().replace("-", " "))).status).toBe(200);
  });

  it("answers a wrong, a used and an expired code with the same answer", async () => {
    const s = await withSignIn();
    const used = await newCode(s, "alice");
    await redeem(s, used);
    const expired = await newCode(s, "bob");
    s.time.advance(CODE_LIFETIME_MS + 1);
    const answers = await Promise.all([redeem(s, "AAAA-AAAA"), redeem(s, used), redeem(s, expired), redeem(s, "")].map(async (p) => {
      const r = await p;
      return [r.status, await r.text()];
    }));
    for (const a of answers) expect(a).toEqual([403, JSON.stringify({ error: "code not accepted" })]);
  });

  it("still works just before 15 minutes have passed", async () => {
    const s = await withSignIn();
    const code = await newCode(s);
    s.time.advance(CODE_LIFETIME_MS - 1000);
    expect((await redeem(s, code)).status).toBe(200);
  });

  it("lets a new code replace the old one", async () => {
    const s = await withSignIn();
    const cookie = await signIn(s, "alice");
    const first = ((await (await askCode(s, cookie)).json()) as { code: string }).code;
    const second = ((await (await askCode(s, cookie)).json()) as { code: string }).code;
    expect((await redeem(s, first)).status).toBe(403);
    expect((await redeem(s, second)).status).toBe(200);
  });

  it("answers 429 to someone who guesses, and gives no hint either way", async () => {
    const s = await withSignIn({ joinLimits: { perAddress: { capacity: 3, perSecond: 0.001 } } });
    const code = await newCode(s);
    for (let i = 0; i < 3; i++) expect((await redeem(s, "ZZZZ-ZZZZ")).status).toBe(403);
    const limited = await redeem(s, code); // even the right code is refused now
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
    expect(await limited.text()).not.toContain("secret");
  });

  it("needs a JSON body", async () => {
    const s = await withSignIn();
    expect((await redeem(s, await newCode(s), "text/plain")).status).toBe(415);
  });

  it("never writes the token to the console", async () => {
    const lines: string[] = [];
    for (const name of ["log", "error", "warn", "info"] as const) vi.spyOn(console, name).mockImplementation((...a) => void lines.push(a.join(" ")));
    const s = await withSignIn();
    await redeem(s, await newCode(s));
    await redeem(s, "BAD0-CODE");
    expect(lines.join("\n")).not.toContain("secret");
  });
});

describe("GET /hook/market-hook.mjs", () => {
  it("serves the script as a public file with no secret in it", async () => {
    const s = await withSignIn();
    const res = await fetch(`${s.url}/hook/market-hook.mjs`); // no session
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("javascript");
    expect(await res.text()).toBe("// the hook script\nconsole.log('hello');\n");
  });

  it("is the real script when no other is given, and holds no token", async () => {
    started = await startTestMarket({ auth: { config: settings.config, fetch: fakeGitHub, randomState: () => "st" } });
    const text = await (await fetch(`${started.url}/hook/market-hook.mjs`)).text();
    expect(text).toContain("market-hook");
    expect(text).not.toContain("secret");
  });
});

describe("GET /hook/rules.md", () => {
  it("serves the rules as public text with no token or address in it", async () => {
    const s = await withSignIn();
    const res = await fetch(`${s.url}/hook/rules.md`); // no session
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/");
    const text = await res.text();
    expect(text).toContain("commit tree");
    expect(text).not.toMatch(/https?:\/\//i);
    expect(text).not.toContain("secret");
  });

  it("names the stage thresholds the viewer uses", async () => {
    const viewer = readFileSync(new URL("../../../viewer/src/treeLights.ts", import.meta.url), "utf8");
    const thresholds = /STAGE_THRESHOLDS: readonly number\[\] = \[([^\]]+)\]/.exec(viewer)![1]!.split(",").map(Number);
    expect(thresholds).toEqual([1, 3, 6, 10]);
    const s = await withSignIn();
    const text = await (await fetch(`${s.url}/hook/rules.md`)).text();
    expect(text).toMatch(/1 or 2 commits: stage 1/);
    expect(text).toMatch(/3 to 5 commits: stage 2/);
    expect(text).toMatch(/6 to 9 commits: stage 3/);
    expect(text).toMatch(new RegExp(`${thresholds[3]} or more commits: stage 4`));
  });
});

describe("with sign-in off", () => {
  it("answers 404 on all the routes", async () => {
    started = await startTestMarket({ hookScript: script });
    expect((await fetch(`${started.url}/api/join-code`, { method: "POST" })).status).toBe(404);
    expect((await redeem(started, "AAAA-AAAA")).status).toBe(404);
    expect((await fetch(`${started.url}/hook/market-hook.mjs`)).status).toBe(404);
    expect((await fetch(`${started.url}/hook/rules.md`)).status).toBe(404);
  });
});

describe("GET /api/join-status", () => {
  const status = async (s: Started, cookie?: string) => {
    const res = await fetch(`${s.url}/api/join-status`, { headers: cookie ? { cookie } : {} });
    return { code: res.status, body: (await res.json()) as Record<string, number | string> };
  };
  const event = (s: Started, name: string, player: string, token = "secret") =>
    fetch(`${s.url}/api/event`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ event: name, player, session: "s" }) });

  it("answers 401 without a session and 404 with sign-in off", async () => {
    const s = await withSignIn();
    expect((await status(s)).code).toBe(401);
    await s.market.close();
    started = await startTestMarket();
    expect((await fetch(`${started.url}/api/join-status`)).status).toBe(404);
  });

  it("starts with nothing but the server's time, then follows the code, an event and a commit", async () => {
    let wall = 1_000;
    const s = await withSignIn({ wallNow: () => wall });
    const cookie = await signIn(s, "alice");
    expect((await status(s, cookie)).body).toEqual({ now: 1_000 });

    wall = 2_000;
    await redeem(s, ((await (await askCode(s, cookie)).json()) as { code: string }).code);
    expect((await status(s, cookie)).body).toEqual({ now: 2_000, redeemedAt: 2_000 });

    wall = 3_000;
    await event(s, "Notification", "alice");
    expect((await status(s, cookie)).body).toEqual({ now: 3_000, redeemedAt: 2_000, lastEventAt: 3_000 });

    wall = 4_000;
    await event(s, "Commit", "Alice"); // the name in any case is the same player
    expect((await status(s, cookie)).body).toEqual({ now: 4_000, redeemedAt: 2_000, lastEventAt: 4_000, lastCommitAt: 4_000 });
  });

  it("shows a player only their own times", async () => {
    let wall = 1_000;
    const s = await withSignIn({ wallNow: () => wall });
    const alice = await signIn(s, "alice");
    const bob = await signIn(s, "bob");
    await status(s, alice);
    await status(s, bob); // both have been seen with a session, so both are signed in
    wall = 2_000;
    await event(s, "Commit", "bob");
    expect((await status(s, alice)).body).toEqual({ now: 2_000 });
    expect((await status(s, bob)).body).toMatchObject({ lastCommitAt: 2_000 });
  });

  it("is not changed by an event that is refused", async () => {
    const s = await withSignIn({ wallNow: () => 5_000, eventLimits: { perPlayer: { capacity: 1, perSecond: 0.001 } } });
    const cookie = await signIn(s, "alice");
    await status(s, cookie);
    expect((await event(s, "Commit", "alice", "wrong")).status).toBe(401); // wrong token
    expect((await event(s, "Commit", "bob")).status).toBe(202); // has not signed in
    expect((await status(s, cookie)).body).toEqual({ now: 5_000 });
    expect((await event(s, "Notification", "alice")).status).toBe(202);
    expect((await event(s, "Commit", "alice")).status).toBe(429); // over the limit
    expect((await status(s, cookie)).body).toEqual({ now: 5_000, lastEventAt: 5_000 });
  });
});

describe("GET /hook/setup.py", () => {
  const download = (s: Started, cookie?: string, headers: Record<string, string> = {}) =>
    fetch(`${s.url}/hook/setup.py`, { headers: { ...(cookie ? { cookie } : {}), ...headers } });

  it("answers 401 without a session, and the answer holds nothing of the script", async () => {
    const s = await withSignIn();
    const res = await download(s);
    expect(res.status).toBe(401);
    expect(await res.text()).not.toContain("TOKEN");
  });

  it("gives a signed-in player the script with the address, the team token and their own login filled in, never cached", async () => {
    const s = await withSignIn();
    const res = await download(s, await signIn(s, "alice"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("content-disposition")).toContain("souk-setup.py");
    const text = await res.text();
    expect(text).toContain('URL = "https://market.example"');
    expect(text).toContain('PLAYER = "alice"');
    expect(text).toMatch(/TOKEN = "[^"@]+"/);
    expect(text).not.toContain("@@");
    expect(text).not.toContain("bob");
  });

  it("refuses a request from a page of another site", async () => {
    const s = await withSignIn();
    expect((await download(s, await signIn(s, "alice"), { "sec-fetch-site": "cross-site" })).status).toBe(403);
  });

  it("counts as the player's join, so the guide's first step can tick", async () => {
    const s = await withSignIn();
    const cookie = await signIn(s, "alice");
    await download(s, cookie);
    const status = (await (await fetch(`${s.url}/api/join-status`, { headers: { cookie } })).json()) as { redeemedAt?: number };
    expect(status.redeemedAt).toBeTypeOf("number");
  });

  it("is not there when sign-in is off", async () => {
    started = await startTestMarket({});
    expect((await fetch(`${started.url}/hook/setup.py`)).status).toBe(404);
  });
});

describe("renderSetupScript", () => {
  it("writes values that hold quotes, backslashes or non-ASCII as plain string literals", async () => {
    const { renderSetupScript } = await import("./setupScript");
    const text = renderSetupScript('A = "@@MARKET_URL@@"\nB = "@@MARKET_TOKEN@@"\nC = "@@MARKET_PLAYER@@"\n', { url: "https://x", token: 'a"b\\c', player: "Zoë\n# x" });
    expect(text).toContain('B = "a\\"b\\\\c"');
    expect(text).toContain('C = "Zo\\u00eb\\n# x"');
    expect(text.split("\n").filter((l) => l.startsWith("#"))).toEqual([]); // nothing broke out of a string onto a line of its own
  });
  it("throws when the template lacks a slot", async () => {
    const { renderSetupScript } = await import("./setupScript");
    expect(() => renderSetupScript("nothing", { url: "u", token: "t", player: "p" })).toThrow();
  });
});
