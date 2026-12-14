import { describe, expect, it } from "vitest";
import { authView, loadAuthState, safeAvatar, signOut } from "./me";

const answer = (status: number, body?: unknown) => async () => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => {
    if (body === undefined) throw new Error("no body");
    return body;
  },
});

describe("loadAuthState", () => {
  it("is off when the server does not offer sign-in (404) or cannot be reached", async () => {
    expect(await loadAuthState(answer(404))).toEqual({ kind: "off" });
    expect(await loadAuthState(async () => { throw new Error("offline"); })).toEqual({ kind: "off" });
    expect(await loadAuthState(answer(500))).toEqual({ kind: "off" });
  });

  it("is signed out on 401", async () => {
    expect(await loadAuthState(answer(401, { error: "not signed in" }))).toEqual({ kind: "signed-out" });
  });

  it("is signed in on 200, with the user", async () => {
    const state = await loadAuthState(answer(200, { id: 4242, login: "alice", avatar: "https://avatars.githubusercontent.com/u/4242" }));
    expect(state).toEqual({ kind: "signed-in", user: { id: 4242, login: "alice", avatar: "https://avatars.githubusercontent.com/u/4242" } });
  });

  it("is off when a 200 answer is not a user (for example the page of some other server)", async () => {
    expect(await loadAuthState(answer(200, { hello: "world" }))).toEqual({ kind: "off" });
    expect(await loadAuthState(answer(200))).toEqual({ kind: "off" });
  });

  it("drops an avatar that is not an https address on GitHub's avatar host", async () => {
    for (const avatar of ["http://avatars.githubusercontent.com/u/1", "https://evil.example/a.png", "javascript:alert(1)", "nope", 5]) {
      expect(await loadAuthState(answer(200, { id: 1, login: "alice", avatar }))).toEqual({ kind: "signed-in", user: { id: 1, login: "alice" } });
    }
  });
});

describe("safeAvatar", () => {
  it("accepts only https on avatars.githubusercontent.com", () => {
    expect(safeAvatar("https://avatars.githubusercontent.com/u/1?v=4")).toBeDefined();
    expect(safeAvatar("https://avatars.githubusercontent.com.evil.example/u/1")).toBeUndefined();
    expect(safeAvatar(undefined)).toBeUndefined();
  });
});

describe("authView", () => {
  it("shows nothing, a sign-in link, or the user with a sign-out button", () => {
    expect(authView({ kind: "off" })).toEqual({ kind: "hidden" });
    expect(authView({ kind: "signed-out" })).toEqual({ kind: "sign-in", href: "/auth/login", text: "Sign in with GitHub" });
    expect(authView({ kind: "signed-in", user: { id: 1, login: "alice", avatar: "https://avatars.githubusercontent.com/u/1" } })).toEqual({
      kind: "user",
      login: "alice",
      avatar: "https://avatars.githubusercontent.com/u/1",
      signOutText: "Sign out",
    });
    expect(authView({ kind: "signed-in", user: { id: 1, login: "alice" } })).toEqual({ kind: "user", login: "alice", signOutText: "Sign out" });
  });
});

describe("signOut", () => {
  it("posts to /auth/logout and says whether it worked", async () => {
    const seen: [string, string | undefined][] = [];
    const ok = async (url: string, init?: RequestInit) => {
      seen.push([url, init?.method]);
      return { status: 200, ok: true, json: async () => ({}) };
    };
    expect(await signOut(ok)).toBe(true);
    expect(seen).toEqual([["/auth/logout", "POST"]]);
    expect(await signOut(async () => { throw new Error("offline"); })).toBe(false);
    expect(await signOut(answer(403))).toBe(false);
  });
});

describe("pageFor", () => {
  it("shows the sign-in page only to a signed-out viewer", async () => {
    const { pageFor } = await import("./me");
    expect(pageFor({ kind: "signed-out" })).toBe("signin");
    expect(pageFor({ kind: "signed-in", user: { id: 1, login: "alice" } })).toBe("market");
    expect(pageFor({ kind: "off" })).toBe("market");
  });
});
