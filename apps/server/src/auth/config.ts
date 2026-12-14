// Reads the settings of GitHub sign-in from the environment. Sign-in is on only when
// every setting is present and valid; otherwise the result names what is wrong, and
// never the value of any setting.
export type AuthConfig = {
  clientId: string;
  clientSecret: string;
  sessionSecret: string;
  allowedLogins: string[]; // lowercase
  publicUrl: string; // no trailing slash
  secureCookies: boolean; // true when publicUrl is https
};

export type AuthSettings = { enabled: true; config: AuthConfig } | { enabled: false; missing: string[] };

export const MIN_SESSION_SECRET_LENGTH = 32;

// GitHub logins: letters, digits and single hyphens, at most 39 characters.
const LOGIN = /^[a-z\d](?:[a-z\d-]{0,38})$/i;

type Env = Record<string, string | undefined>;

export function loadAuthConfig(env: Env): AuthSettings {
  const missing: string[] = [];
  const read = (name: string): string => (env[name] ?? "").trim();

  const clientId = read("GITHUB_CLIENT_ID");
  if (!clientId) missing.push("GITHUB_CLIENT_ID");

  const clientSecret = read("GITHUB_CLIENT_SECRET");
  if (!clientSecret) missing.push("GITHUB_CLIENT_SECRET");

  const sessionSecret = env["SESSION_SECRET"] ?? ""; // not trimmed: every character counts
  if (!sessionSecret) missing.push("SESSION_SECRET");
  else if (sessionSecret.length < MIN_SESSION_SECRET_LENGTH) {
    missing.push(`SESSION_SECRET (at least ${MIN_SESSION_SECRET_LENGTH} characters)`);
  }

  const logins = read("ALLOWED_GITHUB_USERS")
    .split(",")
    .map((login) => login.trim())
    .filter((login) => login !== "");
  if (logins.length === 0) missing.push("ALLOWED_GITHUB_USERS");
  else if (!logins.every((login) => LOGIN.test(login))) missing.push("ALLOWED_GITHUB_USERS (a login is not valid)");

  const rawUrl = read("PUBLIC_URL");
  let publicUrl = "";
  if (!rawUrl) missing.push("PUBLIC_URL");
  else {
    try {
      const url = new URL(rawUrl);
      if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("protocol");
      publicUrl = rawUrl.replace(/\/+$/, "");
    } catch {
      missing.push("PUBLIC_URL (must be an http or https address)");
    }
  }

  if (missing.length > 0) return { enabled: false, missing };
  return {
    enabled: true,
    config: {
      clientId,
      clientSecret,
      sessionSecret,
      allowedLogins: logins.map((login) => login.toLowerCase()),
      publicUrl,
      secureCookies: publicUrl.startsWith("https:"),
    },
  };
}
