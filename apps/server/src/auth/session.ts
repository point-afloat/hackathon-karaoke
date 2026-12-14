import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "market_session";
export const STATE_COOKIE = "market_oauth_state";
export const SESSION_SECONDS = 12 * 60 * 60;
export const STATE_SECONDS = 10 * 60;
const MAX_COOKIE_VALUE = 2048;

// What a session says about the signed-in user. Nothing secret.
export type Session = {
  id: number; // the GitHub user id: the stable identity
  login: string;
  avatar?: string;
  exp: number; // seconds since the epoch
};

const encode = (text: string): string => Buffer.from(text, "utf8").toString("base64url");
const decode = (text: string): string => Buffer.from(text, "base64url").toString("utf8");
const mac = (secret: string, payload: string): Buffer => createHmac("sha256", secret).update(payload).digest();

// `payload.signature`, both base64url. The signature is an HMAC-SHA256 over the payload part.
export function signSession(session: Session, secret: string): string {
  const payload = encode(JSON.stringify(session));
  return `${payload}.${mac(secret, payload).toString("base64url")}`;
}

function isSession(value: unknown): value is Session {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const { id, login, avatar, exp } = value as Record<string, unknown>;
  return (
    typeof id === "number" &&
    Number.isInteger(id) &&
    id > 0 &&
    typeof login === "string" &&
    login.length >= 1 &&
    login.length <= 39 &&
    (avatar === undefined || typeof avatar === "string") &&
    typeof exp === "number" &&
    Number.isInteger(exp)
  );
}

// The session in a cookie value, or nothing when the value is missing, malformed, not
// signed with this secret, or expired. Never throws.
export function verifySession(value: string | undefined, secret: string, nowSeconds: number): Session | undefined {
  if (!value || value.length > MAX_COOKIE_VALUE) return undefined;
  const parts = value.split(".");
  if (parts.length !== 2) return undefined;
  const [payload, signature] = parts as [string, string];

  const given = Buffer.from(signature, "base64url");
  const expected = mac(secret, payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined;

  try {
    const session: unknown = JSON.parse(decode(payload));
    if (!isSession(session) || session.exp <= nowSeconds) return undefined;
    // only these fields: a cookie made while the market still read a profile name carries one more, which is dropped here
    return { id: session.id, login: session.login, ...(session.avatar ? { avatar: session.avatar } : {}), exp: session.exp };
  } catch {
    return undefined;
  }
}

// The Set-Cookie header for a cookie of ours: HttpOnly and SameSite=Lax always,
// Secure when the market is served over https.
export function setCookie(
  name: string,
  value: string,
  options: { secure: boolean; maxAgeSeconds: number; path: string },
): string {
  const parts = [`${name}=${value}`, `Path=${options.path}`, `Max-Age=${options.maxAgeSeconds}`, "HttpOnly", "SameSite=Lax"];
  if (options.secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearCookie(name: string, options: { secure: boolean; path: string }): string {
  return setCookie(name, "", { ...options, maxAgeSeconds: 0 });
}

// The cookies of a request: `name=value; name2=value2`. Values are taken as they are.
export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at <= 0) continue;
    const name = part.slice(0, at).trim();
    if (name && !(name in cookies)) cookies[name] = part.slice(at + 1).trim();
  }
  return cookies;
}
