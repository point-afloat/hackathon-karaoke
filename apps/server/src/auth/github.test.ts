import { describe, expect, it } from "vitest";
import { GitHubError, authorizeUrl, signInWithCode, type FetchLike } from "./github";

const CLIENT_ID = "the-client-id";
const CLIENT_SECRET = "the-client-secret-value";
const CODE = "the-authorization-code-123";
const TOKEN = "gho_the_access_token_value";
const REDIRECT = "http://127.0.0.1:8080/auth/callback";
const options = { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET, code: CODE, redirectUri: REDIRECT };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// A fake GitHub: records the calls and answers the token and the profile requests.
function fakeGitHub(answers: { token?: () => Response; user?: () => Response } = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn: FetchLike = async (url, init = {}) => {
    calls.push({ url, init });
    if (url.startsWith("https://github.com/login/oauth/access_token")) return (answers.token ?? (() => json({ access_token: TOKEN, token_type: "bearer" })))();
    if (url === "https://api.github.com/user") {
      return (answers.user ?? (() => json({ id: 4242, login: "alice", avatar_url: "https://avatars.githubusercontent.com/u/4242?v=4", email: "private@example.com" })))();
    }
    throw new Error("unexpected call " + url);
  };
  return { fetchFn, calls };
}

describe("authorizeUrl", () => {
  it("asks GitHub with the client id, the redirect address and the state, and no scope", () => {
    const url = new URL(authorizeUrl({ clientId: CLIENT_ID, redirectUri: REDIRECT, state: "abc123" }));
    expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(url.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(url.searchParams.get("redirect_uri")).toBe(REDIRECT);
    expect(url.searchParams.get("state")).toBe("abc123");
    expect(url.searchParams.has("scope")).toBe(false);
    expect(url.search).not.toContain("secret");
  });
});

describe("signInWithCode", () => {
  it("gives the id, the login and the avatar, and nothing else of the profile", async () => {
    const { fetchFn } = fakeGitHub();
    const user = await signInWithCode(fetchFn, options);
    expect(user).toEqual({ id: 4242, login: "alice", avatar: "https://avatars.githubusercontent.com/u/4242?v=4" });
  });

  it("sends the code and the secret to GitHub in the body, and the token only as the bearer of the profile request", async () => {
    const { fetchFn, calls } = fakeGitHub();
    await signInWithCode(fetchFn, options);
    const [exchange, profile] = calls;
    expect(exchange!.init.method).toBe("POST");
    const body = String(exchange!.init.body);
    expect(body).toContain(`code=${CODE}`);
    expect(body).toContain(`client_secret=${CLIENT_SECRET}`);
    expect(exchange!.url).not.toContain(CODE);
    expect((profile!.init.headers as Record<string, string>)["authorization"]).toBe(`Bearer ${TOKEN}`);
    expect(profile!.url).not.toContain(TOKEN);
  });

  it("never returns the access token", async () => {
    const { fetchFn } = fakeGitHub();
    expect(JSON.stringify(await signInWithCode(fetchFn, options))).not.toContain(TOKEN);
  });

  it("refuses a code that GitHub rejects with a 200 and an error field", async () => {
    const { fetchFn } = fakeGitHub({ token: () => json({ error: "bad_verification_code", error_description: `The code ${CODE} is bad` }) });
    await expect(signInWithCode(fetchFn, options)).rejects.toThrow("GitHub refused the code");
  });

  it("refuses an empty token, an error status and an unreadable answer", async () => {
    for (const token of [() => json({ access_token: "" }), () => json({}, 401), () => new Response("not json", { status: 200 })]) {
      await expect(signInWithCode(fakeGitHub({ token }).fetchFn, options)).rejects.toBeInstanceOf(GitHubError);
    }
  });

  it("refuses a profile without a usable id or login, and a failed profile request", async () => {
    for (const user of [
      () => json({ login: "alice" }),
      () => json({ id: "4242", login: "alice" }),
      () => json({ id: 4242 }),
      () => json({ id: 4242, login: "not valid!" }),
      () => json(null),
      () => json({ id: 4242, login: "alice" }, 500),
    ]) {
      await expect(signInWithCode(fakeGitHub({ user }).fetchFn, options)).rejects.toBeInstanceOf(GitHubError);
    }
  });

  it("turns a network error into a safe error", async () => {
    const fetchFn: FetchLike = async () => {
      throw new Error(`connect failed for ${CODE} ${CLIENT_SECRET}`);
    };
    const error = await signInWithCode(fetchFn, options).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GitHubError);
    expect(String((error as Error).message)).toBe("could not reach GitHub (token exchange)");
  });

  it("leaves the avatar out when it is not an https address on GitHub's avatar host", async () => {
    for (const avatar_url of ["http://avatars.githubusercontent.com/u/1", "https://evil.example/a.png", "javascript:alert(1)", "not a url", 7, undefined]) {
      const { fetchFn } = fakeGitHub({ user: () => json({ id: 4242, login: "alice", avatar_url }) });
      expect(await signInWithCode(fetchFn, options)).toEqual({ id: 4242, login: "alice" });
    }
  });

  it("puts no code, token or secret in any error message", async () => {
    const failures: (() => Response)[] = [
      () => json({ error: "bad_verification_code", detail: `${CODE} ${CLIENT_SECRET}` }),
      () => json({ detail: `${CODE} ${CLIENT_SECRET}` }, 401),
      () => new Response(`${CODE} ${CLIENT_SECRET}`, { status: 200 }),
    ];
    for (const token of failures) {
      const error = (await signInWithCode(fakeGitHub({ token }).fetchFn, options).catch((e: unknown) => e)) as Error;
      for (const secret of [CODE, CLIENT_SECRET, CLIENT_ID, TOKEN]) expect(error.message).not.toContain(secret);
    }
    const error = (await signInWithCode(fakeGitHub({ user: () => json({ detail: TOKEN }, 403) }).fetchFn, options).catch((e: unknown) => e)) as Error;
    for (const secret of [CODE, CLIENT_SECRET, TOKEN]) expect(error.message).not.toContain(secret);
  });
});
