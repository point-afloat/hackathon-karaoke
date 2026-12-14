import { describe, expect, it } from "vitest";
import { loadAuthConfig, MIN_SESSION_SECRET_LENGTH } from "./config";

const SECRET = "s".repeat(MIN_SESSION_SECRET_LENGTH);
const full = {
  GITHUB_CLIENT_ID: "client-id-value",
  GITHUB_CLIENT_SECRET: "client-secret-value",
  SESSION_SECRET: SECRET,
  ALLOWED_GITHUB_USERS: "Alice, bob-b ,Carol",
  PUBLIC_URL: "http://127.0.0.1:8080/",
};

describe("loadAuthConfig", () => {
  it("is enabled when everything is set, with the allowlist lowercased and trimmed and no trailing slash", () => {
    const result = loadAuthConfig(full);
    expect(result).toEqual({
      enabled: true,
      config: {
        clientId: "client-id-value",
        clientSecret: "client-secret-value",
        sessionSecret: SECRET,
        allowedLogins: ["alice", "bob-b", "carol"],
        publicUrl: "http://127.0.0.1:8080",
        secureCookies: false,
      },
    });
  });

  it("uses secure cookies for an https address", () => {
    const result = loadAuthConfig({ ...full, PUBLIC_URL: "https://market.example.com//" });
    expect(result).toMatchObject({ enabled: true, config: { publicUrl: "https://market.example.com", secureCookies: true } });
  });

  it.each(["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "SESSION_SECRET", "ALLOWED_GITHUB_USERS", "PUBLIC_URL"])(
    "is disabled and names %s when it is missing, empty or blank",
    (name) => {
      for (const value of [undefined, "", "   "]) {
        const result = loadAuthConfig({ ...full, [name]: value });
        expect(result.enabled).toBe(false);
        // a blank session secret is reported as too short, with the length hint
        const names = result.enabled === false ? result.missing.map((m) => m.split(" ")[0]) : [];
        expect(names).toEqual([name]);
      }
    },
  );

  it("names every missing setting when nothing is set", () => {
    const result = loadAuthConfig({});
    expect(result).toEqual({
      enabled: false,
      missing: ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "SESSION_SECRET", "ALLOWED_GITHUB_USERS", "PUBLIC_URL"],
    });
  });

  it("is disabled with a session secret that is too short", () => {
    const result = loadAuthConfig({ ...full, SESSION_SECRET: "x".repeat(MIN_SESSION_SECRET_LENGTH - 1) });
    expect(result.enabled).toBe(false);
    expect(result.enabled === false && result.missing[0]).toContain("SESSION_SECRET");
  });

  it("accepts a session secret of exactly the minimum length", () => {
    expect(loadAuthConfig({ ...full, SESSION_SECRET: "x".repeat(MIN_SESSION_SECRET_LENGTH) }).enabled).toBe(true);
  });

  it("rejects an invalid login in the allowlist, and an address that is not http or https", () => {
    expect(loadAuthConfig({ ...full, ALLOWED_GITHUB_USERS: "alice,not valid!" }).enabled).toBe(false);
    expect(loadAuthConfig({ ...full, ALLOWED_GITHUB_USERS: "alice,-bad" }).enabled).toBe(false);
    expect(loadAuthConfig({ ...full, PUBLIC_URL: "ftp://example.com" }).enabled).toBe(false);
    expect(loadAuthConfig({ ...full, PUBLIC_URL: "not a url" }).enabled).toBe(false);
  });

  it("ignores empty entries in the allowlist", () => {
    expect(loadAuthConfig({ ...full, ALLOWED_GITHUB_USERS: "alice,,bob," })).toMatchObject({
      enabled: true,
      config: { allowedLogins: ["alice", "bob"] },
    });
  });

  it("never puts a value of any setting in the list of what is missing", () => {
    const secrets = { ...full, SESSION_SECRET: "short-secret-value", ALLOWED_GITHUB_USERS: "bad login!", PUBLIC_URL: "ftp://leak.example" };
    const text = JSON.stringify(loadAuthConfig(secrets));
    for (const value of ["client-id-value", "client-secret-value", "short-secret-value", "bad login!", "ftp://leak.example"]) {
      expect(text).not.toContain(value);
    }
  });
});
