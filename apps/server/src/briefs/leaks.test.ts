import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadAuthConfig } from "../auth/config";
import type { FetchLike } from "../auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "../auth/session";
import { workerIdFor } from "../hookEvents";
import { sseReader, startTestMarket } from "../testHelpers";
import { loadPool } from "./pool";
import { openBriefStore } from "./store";

const settings = loadAuthConfig({
  GITHUB_CLIENT_ID: "id",
  GITHUB_CLIENT_SECRET: "client-secret-value",
  SESSION_SECRET: "a-session-secret-that-is-long-enough!!",
  ALLOWED_GITHUB_USERS: "alice,bob",
  PUBLIC_URL: "http://127.0.0.1:8080",
});
if (!settings.enabled) throw new Error("test config must be valid");
const config = settings.config;

const IDS: Record<string, number> = { alice: 11, bob: 22 };
const fakeGitHub: FetchLike = async (url, init) => {
  if (url.includes("access_token")) return new Response(JSON.stringify({ access_token: `token-${new URLSearchParams(String(init?.body)).get("code")}` }));
  const login = String((init?.headers as Record<string, string>)["authorization"]).replace("Bearer token-code-", "");
  return new Response(JSON.stringify({ id: IDS[login], login }));
};

// Every text a brief can be made of: none may show up anywhere but in its owner's answers.
// The riddle is public by design and the template brief's riddles hint at nothing; the rest is private.
const pool = loadPool();
const PART_TEXTS = [...pool.briefs.flatMap((b) => [b.title, b.tagline]), ...pool.constraints];

let dir: string | undefined;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
  vi.restoreAllMocks();
});

describe("briefs never leak", () => {
  it("keeps every part text out of the stream, snapshot, riddles, day file and console", async () => {
    const logged: string[] = [];
    for (const method of ["log", "error", "warn", "info", "debug"] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(" ")));
    }
    dir = mkdtempSync(join(tmpdir(), "leaks-"));
    const dayFile = join(dir, "day.jsonl");
    const store = openBriefStore(":memory:");
    const s = await startTestMarket({ dayFile, auth: { config, fetch: fakeGitHub, randomState: () => "st" }, briefs: { store } });
    try {
      const outputs: string[] = [];
      const own: string[] = [];
      let viewer = "";
      for (const login of ["alice", "bob"]) {
        const cb = await fetch(`${s.url}/auth/callback?code=code-${login}&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
        const cookie = cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
        viewer = cookie; // the market's data is for signed-in players, so the checks look as one
        own.push(await (await fetch(`${s.url}/api/brief`, { method: "POST", headers: { cookie } })).text());
      }
      // the brief really contains part texts, so the check below is not empty
      expect(PART_TEXTS.some((text) => own.join("").includes(text))).toBe(true);

      const controller = new AbortController();
      const reader = sseReader(await fetch(`${s.url}/api/stream`, { signal: controller.signal, headers: { cookie: viewer } }));
      outputs.push(JSON.stringify((await reader.next()).data)); // snapshot
      s.time.advance(1000);
      outputs.push(JSON.stringify((await reader.next()).data)); // a tick frame
      controller.abort();
      outputs.push(await (await fetch(`${s.url}/api/state`, { headers: { cookie: viewer } })).text());
      outputs.push(await (await fetch(`${s.url}/api/riddles`)).text());
      await s.market.close();
      outputs.push(readFileSync(dayFile, "utf8"));
      outputs.push(...logged);

      for (const text of outputs) {
        expect(text.length).toBeGreaterThan(0);
        for (const part of PART_TEXTS) expect(text).not.toContain(part);
      }
    } finally {
      await s.market.close().catch(() => {});
      store.close();
    }
  });

  it("keeps a bought hint out of the stream, snapshot, riddles, day file and console, and gives it to its owner only", async () => {
    const MARKER = "A one-of-a-kind hint text SECRETMARKER-4471 for the owner.";
    const logged: string[] = [];
    for (const method of ["log", "error", "warn", "info", "debug"] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(" ")));
    }
    dir = mkdtempSync(join(tmpdir(), "leaks-"));
    const dayFile = join(dir, "day.jsonl");
    // a day in which alice's elf already has coins (the day file is continued)
    const initialState = { seed: 1, tick: 0, SimTasks: [], SimEvents: [], visitors: 0, Stalls: [], Workers: [{ id: workerIdFor("alice"), coins: 20 }], market: { open: true, opened: 0, tasksDone: 0, started: true, openedTick: 0 } };
    writeFileSync(dayFile, JSON.stringify({ kind: "header", schemaVersion: 1, seed: 1, initialState }) + "\n");
    const store = openBriefStore(":memory:");
    const s = await startTestMarket({ dayFile, resume: true, auth: { config, fetch: fakeGitHub, randomState: () => "st" }, briefs: { store, hint: async () => MARKER } });
    try {
      const cookies: Record<string, string> = {};
      for (const login of ["alice", "bob"]) {
        const cb = await fetch(`${s.url}/auth/callback?code=code-${login}&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
        cookies[login] = cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
        await fetch(`${s.url}/api/brief`, { method: "POST", headers: { cookie: cookies[login]! } });
      }
      const pending = fetch(`${s.url}/api/hint`, { method: "POST", headers: { cookie: cookies["alice"]!, "content-type": "application/json" }, body: "{}" });
      let answered = false;
      void pending.then(() => { answered = true; });
      for (let i = 0; i < 100 && !answered; i++) {
        s.time.advance(1000); // the sim takes the coins in a tick
        await new Promise((r) => setTimeout(r, 20));
      }
      const bought = await pending;
      expect(bought.status).toBe(200);
      expect(await bought.text()).toContain(MARKER);
      // the owner reads it again, in the brief view too; nobody else can
      expect(await (await fetch(`${s.url}/api/hint`, { headers: { cookie: cookies["alice"]! } })).text()).toContain(MARKER);
      expect(await (await fetch(`${s.url}/api/brief`, { headers: { cookie: cookies["alice"]! } })).text()).toContain(MARKER);
      expect(await (await fetch(`${s.url}/api/hint`, { headers: { cookie: cookies["bob"]! } })).text()).not.toContain(MARKER);
      expect(await (await fetch(`${s.url}/api/brief`, { headers: { cookie: cookies["bob"]! } })).text()).not.toContain(MARKER);

      const outputs: string[] = [];
      const controller = new AbortController();
      const reader = sseReader(await fetch(`${s.url}/api/stream`, { signal: controller.signal, headers: { cookie: cookies["bob"]! } }));
      outputs.push(JSON.stringify((await reader.next()).data)); // snapshot
      s.time.advance(1000);
      outputs.push(JSON.stringify((await reader.next()).data)); // a tick frame
      controller.abort();
      outputs.push(await (await fetch(`${s.url}/api/state`, { headers: { cookie: cookies["bob"]! } })).text());
      outputs.push(await (await fetch(`${s.url}/api/riddles`)).text());
      await s.market.close();
      const day = readFileSync(dayFile, "utf8");
      expect(day).toContain("hint_buy"); // the purchase is recorded, as an event of the worker only
      outputs.push(day);
      outputs.push(...logged);

      for (const text of outputs) {
        expect(text.length).toBeGreaterThan(0);
        expect(text).not.toContain("SECRETMARKER");
        for (const part of [...PART_TEXTS, ...pool.hintFallbacks]) expect(text).not.toContain(part);
      }
    } finally {
      await s.market.close().catch(() => {});
      store.close();
    }
  });
});
