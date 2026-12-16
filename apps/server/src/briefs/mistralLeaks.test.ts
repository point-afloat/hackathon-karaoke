import { afterEach, describe, expect, it, vi } from "vitest";
import { loadAuthConfig } from "../auth/config";
import type { FetchLike } from "../auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "../auth/session";
import { startTestMarket } from "../testHelpers";
import { loadPool } from "./pool";
import { writeFreshBriefs, writeRiddle } from "./poolWriter";
import { secureRandom } from "./draw";
import { openBriefStore } from "./store";

const TOKEN = "LEAKCHECK-mistral-api-key-8899";
const settings = loadAuthConfig({
  GITHUB_CLIENT_ID: "id",
  GITHUB_CLIENT_SECRET: "client-secret-value",
  SESSION_SECRET: "a-session-secret-that-is-long-enough!!",
  ALLOWED_GITHUB_USERS: "alice",
  PUBLIC_URL: "http://127.0.0.1:8080",
});
if (!settings.enabled) throw new Error("test config must be valid");
const config = settings.config;
const pool = loadPool();
const mistralConfig = { token: TOKEN, model: "m" };

const github: FetchLike = async (url, init) => {
  if (url.includes("access_token")) return new Response(JSON.stringify({ access_token: "t" }));
  void init;
  return new Response(JSON.stringify({ id: 11, login: "alice" }));
};

afterEach(() => vi.restoreAllMocks());

describe("the Mistral token stays secret", () => {
  for (const mode of ["status 500", "status 200 with junk", "network error"] as const) {
    it(`appears nowhere when Mistral fails (${mode}) and echoes the request`, async () => {
      const logged: string[] = [];
      for (const method of ["log", "error", "warn", "info", "debug"] as const) {
        vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(" ")));
      }
      // Mistral stand-in that puts the whole request, headers included, into its answer
      const mistral: FetchLike = async (url, init) => {
        const echo = JSON.stringify({ url, headers: init?.headers, body: init?.body });
        if (mode === "network error") throw new Error(echo);
        return new Response(echo, { status: mode === "status 500" ? 500 : 200 });
      };
      const store = openBriefStore(":memory:");
      const s = await startTestMarket({
        auth: { config, fetch: github, randomState: () => "st" },
        briefs: { store, riddle: (b) => writeRiddle(mistralConfig, mistral, pool, b), fresh: () => writeFreshBriefs(mistralConfig, mistral, pool, secureRandom) },
      });
      try {
        const cb = await fetch(`${s.url}/auth/callback?code=c&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
        const cookie = cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
        const draw = await fetch(`${s.url}/api/brief`, { method: "POST", headers: { cookie } });
        expect(draw.status).toBe(201); // a failing Mistral never blocks the draw
        for (let i = 0; i < 200 && !logged.some((x) => x.includes("generic riddle")); i++) await new Promise((r) => setTimeout(r, 10)); // the riddle is written after the answer
        const outputs = [
          JSON.stringify([...draw.headers.entries()]),
          await draw.text(),
          await (await fetch(`${s.url}/api/riddles`)).text(),
          await (await fetch(`${s.url}/api/brief`, { headers: { cookie } })).text(),
          JSON.stringify(store.riddles()),
          JSON.stringify(store.get(11)),
          ...logged,
        ];
        for (const text of outputs) expect(text).not.toContain(TOKEN);
        expect(logged.some((l) => l.includes("using a generic riddle"))).toBe(true);
      } finally {
        await s.market.close();
        store.close();
      }
    });
  }
});
