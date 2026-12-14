import { describe, expect, it } from "vitest";
import {
  SESSION_COOKIE,
  SESSION_SECONDS,
  clearCookie,
  parseCookies,
  setCookie,
  signSession,
  verifySession,
  type Session,
} from "./session";

const SECRET = "a-session-secret-that-is-long-enough!!";
const NOW = 1_800_000_000;
const session: Session = { id: 4242, login: "alice", avatar: "https://avatars.githubusercontent.com/u/4242", exp: NOW + SESSION_SECONDS };

describe("signSession and verifySession", () => {
  it("round-trips a session", () => {
    expect(verifySession(signSession(session, SECRET), SECRET, NOW)).toEqual(session);
  });

  it("round-trips a session without an avatar", () => {
    const bare: Session = { id: 1, login: "bob", exp: NOW + 10 };
    expect(verifySession(signSession(bare, SECRET), SECRET, NOW)).toEqual(bare);
  });

  it("makes a value that is safe in a cookie", () => {
    expect(signSession(session, SECRET)).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  });

  it("rejects a value with any one character changed, in the payload or the signature", () => {
    const value = signSession(session, SECRET);
    for (const at of [0, 5, value.indexOf(".") - 1, value.indexOf(".") + 1, value.length - 2]) {
      const changed = value.slice(0, at) + (value[at] === "A" ? "B" : "A") + value.slice(at + 1);
      expect(verifySession(changed, SECRET, NOW)).toBeUndefined();
    }
  });

  it("rejects a value signed with another secret", () => {
    expect(verifySession(signSession(session, "another-secret-another-secret-123456"), SECRET, NOW)).toBeUndefined();
  });

  it("rejects a payload swapped under an old signature (someone made themselves another user)", () => {
    const real = signSession(session, SECRET);
    const forged = signSession({ ...session, login: "mallory" }, SECRET).split(".")[0];
    expect(verifySession(`${forged}.${real.split(".")[1]}`, SECRET, NOW)).toBeUndefined();
  });

  it("rejects an expired session, and one that expires this very second", () => {
    expect(verifySession(signSession({ ...session, exp: NOW - 1 }, SECRET), SECRET, NOW)).toBeUndefined();
    expect(verifySession(signSession({ ...session, exp: NOW }, SECRET), SECRET, NOW)).toBeUndefined();
    expect(verifySession(signSession({ ...session, exp: NOW + 1 }, SECRET), SECRET, NOW)).toBeDefined();
  });

  it("lasts 12 hours", () => {
    expect(SESSION_SECONDS).toBe(43_200);
  });

  it.each([
    ["nothing", undefined],
    ["an empty value", ""],
    ["garbage", "not-a-session"],
    ["too many parts", "a.b.c"],
    ["an empty signature", "abc."],
    ["a very long value", "a".repeat(5000)],
  ])("rejects %s without throwing", (_name, value) => {
    expect(verifySession(value, SECRET, NOW)).toBeUndefined();
  });

  it("rejects a correctly signed payload that has the wrong shape", () => {
    for (const bad of [
      { id: "4242", login: "alice", exp: NOW + 5 },
      { id: 4242, login: "", exp: NOW + 5 },
      { id: 4242, login: "alice" },
      { id: -1, login: "alice", exp: NOW + 5 },
      { id: 1.5, login: "alice", exp: NOW + 5 },
      { id: 4242, login: "x".repeat(40), exp: NOW + 5 },
      { id: 4242, login: "alice", avatar: 7, exp: NOW + 5 },
      "alice",
      null,
      [1, 2],
    ]) {
      expect(verifySession(signSession(bad as never, SECRET), SECRET, NOW)).toBeUndefined();
    }
  });
});

describe("cookie headers", () => {
  it("sets HttpOnly and SameSite=Lax, and Secure only for https", () => {
    const http = setCookie(SESSION_COOKIE, "v", { secure: false, maxAgeSeconds: 60, path: "/" });
    expect(http).toBe("market_session=v; Path=/; Max-Age=60; HttpOnly; SameSite=Lax");
    const https = setCookie(SESSION_COOKIE, "v", { secure: true, maxAgeSeconds: 60, path: "/" });
    expect(https).toContain("Secure");
    expect(https).toContain("HttpOnly");
    expect(https).toContain("SameSite=Lax");
  });

  it("clears a cookie with an empty value and Max-Age 0, keeping its path and flags", () => {
    const cleared = clearCookie(SESSION_COOKIE, { secure: true, path: "/" });
    expect(cleared).toContain("market_session=;");
    expect(cleared).toContain("Max-Age=0");
    expect(cleared).toContain("Path=/");
    expect(cleared).toContain("Secure");
    expect(cleared).toContain("HttpOnly");
  });
});

describe("parseCookies", () => {
  it("reads several cookies and keeps values as they are", () => {
    expect(parseCookies("a=1; market_session=x.y; b=two=2")).toEqual({ a: "1", market_session: "x.y", b: "two=2" });
  });

  it("copes with nothing, blanks and pieces without a name", () => {
    expect(parseCookies(undefined)).toEqual({});
    expect(parseCookies("")).toEqual({});
    expect(parseCookies("novalue; =x; ;a=1")).toEqual({ a: "1" });
  });

  it("takes the first when a name appears twice", () => {
    expect(parseCookies("a=1; a=2")).toEqual({ a: "1" });
  });
});
