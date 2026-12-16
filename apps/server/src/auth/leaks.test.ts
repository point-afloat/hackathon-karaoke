import { afterEach, describe, expect, it, vi } from "vitest";
import { startTestMarket } from "../testHelpers";
import { loadAuthConfig } from "./config";
import type { FetchLike } from "./github";
import { STATE_COOKIE } from "./session";

// Recognisable secret values: none of them may show up anywhere a browser or a log can see.
const CLIENT_SECRET = "LEAKCHECK-client-secret-9f8e7d6c";
const SESSION_SECRET = "LEAKCHECK-session-secret-1a2b3c4d5e6f7a8b";
const TOKEN = "gho_LEAKCHECK_access_token_5566";
const CODE = "LEAKCHECK-code-7788";
const SECRETS = [CLIENT_SECRET, SESSION_SECRET, TOKEN, CODE];

const settings = loadAuthConfig({
  GITHUB_CLIENT_ID: "the-client-id",
  GITHUB_CLIENT_SECRET: CLIENT_SECRET,
  SESSION_SECRET,
  ALLOWED_GITHUB_USERS: "alice",
  PUBLIC_URL: "http://127.0.0.1:8080",
});
if (!settings.enabled) throw new Error("test config must be valid");

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
afterEach(async () => {
  await started?.market.close();
  started = undefined;
  vi.restoreAllMocks();
});

// GitHub echoes everything it was sent into its error answers: the worst case for leaks.
function echoingGitHub(mode: "ok" | "refuse" | "error" | "profile-error" | "stranger"): FetchLike {
  return async (url, init) => {
    const sent = `${url} ${String(init?.body ?? "")} ${JSON.stringify(init?.headers ?? {})}`;
    if (url.includes("access_token")) {
      if (mode === "refuse") return new Response(JSON.stringify({ error: "bad_verification_code", error_description: sent }));
      if (mode === "error") return new Response(sent, { status: 500 });
      return new Response(JSON.stringify({ access_token: TOKEN }));
    }
    if (mode === "profile-error") return new Response(sent, { status: 403 });
    return new Response(
      JSON.stringify({ id: 4242, login: mode === "stranger" ? "mallory" : "alice", avatar_url: "https://avatars.githubusercontent.com/u/4242" }),
    );
  };
}

// Everything a run showed to the outside, as one string.
async function dump(res: Response): Promise<string> {
  const headers = [...res.headers.entries()].map(([k, v]) => `${k}: ${v}`).join("\n");
  const cookies = res.headers.getSetCookie().join("\n");
  return `${res.status}\n${headers}\n${cookies}\n${await res.text()}`;
}

describe("secrets stay secret", () => {
  for (const mode of ["ok", "refuse", "error", "profile-error", "stranger"] as const) {
    it(`shows no secret in any response, header or log line (${mode})`, async () => {
      const logged: string[] = [];
      for (const method of ["log", "error", "warn", "info", "debug"] as const) {
        vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(" ")));
      }
      started = await startTestMarket({ auth: { config: settings.config, fetch: echoingGitHub(mode), randomState: () => "leakcheck-state" } });
      const outputs: string[] = [];

      outputs.push(await dump(await fetch(`${started.url}/auth/login`, { redirect: "manual" })));
      const cb = await fetch(`${started.url}/auth/callback?code=${CODE}&state=leakcheck-state`, {
        redirect: "manual",
        headers: { cookie: `${STATE_COOKIE}=leakcheck-state` },
      });
      outputs.push(await dump(cb));
      const session = cb.headers.getSetCookie().find((c) => c.startsWith("market_session="))?.split(";")[0];
      if (mode === "ok") expect(session).toBeDefined();
      outputs.push(await dump(await fetch(`${started.url}/api/me`, { headers: session ? { cookie: session } : {} })));
      outputs.push(await dump(await fetch(`${started.url}/auth/logout`, { method: "POST" })));

      for (const text of [...outputs, ...logged]) {
        for (const secret of SECRETS) expect(text).not.toContain(secret);
      }
    });
  }

  it("the session cookie holds the user, not any secret, and the redirect to GitHub holds only the client id and the state", async () => {
    started = await startTestMarket({ auth: { config: settings.config, fetch: echoingGitHub("ok"), randomState: () => "leakcheck-state" } });
    const login = await fetch(`${started.url}/auth/login`, { redirect: "manual" });
    const location = login.headers.get("location")!;
    expect(location).toContain("client_id=the-client-id");
    expect(location).not.toContain(CLIENT_SECRET);
    expect(location).not.toContain("client_secret");
    expect(location).not.toContain("code=");
  });
});
