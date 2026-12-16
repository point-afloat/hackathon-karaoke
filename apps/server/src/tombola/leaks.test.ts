import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadAuthConfig } from "../auth/config";
import type { FetchLike } from "../auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "../auth/session";
import { sseReader, startTestMarket } from "../testHelpers";
import { openTombolaStore } from "./store";

const AMENDMENT = "LEAKCHECK-amendment-make-the-logo-wink-at-visitors";
const settings = loadAuthConfig({
  GITHUB_CLIENT_ID: "id",
  GITHUB_CLIENT_SECRET: "client-secret-value",
  SESSION_SECRET: "a-session-secret-that-is-long-enough!!",
  ALLOWED_GITHUB_USERS: "alice,carol",
  PUBLIC_URL: "http://127.0.0.1:8080",
});
if (!settings.enabled) throw new Error("test config must be valid");
const config = settings.config;
const IDS: Record<string, number> = { alice: 11, carol: 33 };
const github: FetchLike = async (url, init) => {
  if (url.includes("access_token")) return new Response(JSON.stringify({ access_token: `token-${new URLSearchParams(String(init?.body)).get("code")}` }));
  const login = String((init?.headers as Record<string, string>)["authorization"]).replace("Bearer token-code-", "");
  return new Response(JSON.stringify({ id: IDS[login], login }));
};

let dir: string | undefined;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
  vi.restoreAllMocks();
});

describe("the tombola never leaks", () => {
  it("keeps amendments and cards out of the public view, stream, snapshot, day file and console", async () => {
    const logged: string[] = [];
    for (const method of ["log", "error", "warn", "info", "debug"] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(" ")));
    }
    dir = mkdtempSync(join(tmpdir(), "tleaks-"));
    const dayFile = join(dir, "day.jsonl");
    const store = openTombolaStore(":memory:");
    // alice's card is set so that numbers 1 and 2 give her ambo
    store.saveCard({ userId: 11, login: "alice", card: [[1, 2, 3, 4, 5], [11, 12, 13, 14, 15], [21, 22, 23, 24, 25]] });
    const picks = [1, 2];
    const random = () => {
      const drawn = store.draws();
      const left = Array.from({ length: 90 }, (_, i) => i + 1).filter((n) => !drawn.includes(n));
      return (left.indexOf(picks[drawn.length] ?? 90) + 0.5) / left.length;
    };
    const s = await startTestMarket({
      dayFile,
      auth: { config, fetch: github, randomState: () => "st" },
      tombola: { store, organizers: ["carol"], random, amendment: (async () => AMENDMENT) as never },
    });
    try {
      const login = async (name: string) => {
        const cb = await fetch(`${s.url}/auth/callback?code=code-${name}&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
        return cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
      };
      const carol = await login("carol");
      const alice = await login("alice");
      for (let i = 0; i < 2; i++) await fetch(`${s.url}/api/tombola/draw`, { method: "POST", headers: { cookie: carol } });
      const own = await (await fetch(`${s.url}/api/tombola`, { headers: { cookie: alice } })).text();
      expect(own).toContain(AMENDMENT); // alice really has it, so the check below is not empty

      const outputs: string[] = [];
      const controller = new AbortController();
      const reader = sseReader(await fetch(`${s.url}/api/stream`, { signal: controller.signal, headers: { cookie: alice } }));
      outputs.push(JSON.stringify((await reader.next()).data));
      s.time.advance(1000);
      outputs.push(JSON.stringify((await reader.next()).data));
      controller.abort();
      outputs.push(await (await fetch(`${s.url}/api/state`, { headers: { cookie: alice } })).text());
      outputs.push(await (await fetch(`${s.url}/api/tombola/public`)).text());
      await s.market.close();
      outputs.push(readFileSync(dayFile, "utf8"), ...logged);

      for (const text of outputs) expect(text).not.toContain(AMENDMENT);
      expect(outputs[3]).not.toContain('"card"');
      expect(outputs[3]).toContain('"alice"'); // the public prize names the winner
    } finally {
      await s.market.close().catch(() => {});
      store.close();
    }
  });
});
