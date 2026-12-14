// The three calls to GitHub of the OAuth web flow. `fetch` is passed in, so tests play
// GitHub without a network. Nothing secret is ever put into an error: its text is fixed.
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

// Only the login, the id and the picture are read from the profile: no other name of the person is taken (an elf's name is typed by the player).
export type GitHubUser = { id: number; login: string; avatar?: string };

// An error that is safe to show and to log: it never carries a code, a token, a
// secret or a response body.
export class GitHubError extends Error {}

const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const TOKEN_URL = "https://github.com/login/oauth/access_token";
const USER_URL = "https://api.github.com/user";
const AVATAR_HOST = "avatars.githubusercontent.com";
const TIMEOUT_MS = 10_000;
const LOGIN = /^[a-z\d](?:[a-z\d-]{0,38})$/i;

// Where to send the browser. No scope: the public profile is all that is needed.
export function authorizeUrl(options: { clientId: string; redirectUri: string; state: string }): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_id", options.clientId);
  url.searchParams.set("redirect_uri", options.redirectUri);
  url.searchParams.set("state", options.state);
  return url.toString();
}

async function call(fetchFn: FetchLike, url: string, init: RequestInit, what: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchFn(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new GitHubError(`could not reach GitHub (${what})`);
  }
  if (!response.ok) throw new GitHubError(`${what} failed with status ${response.status}`);
  try {
    return await response.json();
  } catch {
    throw new GitHubError(`${what} gave an unreadable answer`);
  }
}

async function exchangeCode(
  fetchFn: FetchLike,
  options: { clientId: string; clientSecret: string; code: string; redirectUri: string },
): Promise<string> {
  const body = new URLSearchParams({
    client_id: options.clientId,
    client_secret: options.clientSecret,
    code: options.code,
    redirect_uri: options.redirectUri,
  });
  const answer = await call(
    fetchFn,
    TOKEN_URL,
    { method: "POST", headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" }, body },
    "token exchange",
  );
  // GitHub answers 200 with an "error" field for a bad or used code
  const token = (answer as { access_token?: unknown } | null)?.access_token;
  if (typeof token !== "string" || token === "") throw new GitHubError("GitHub refused the code");
  return token;
}

async function fetchProfile(fetchFn: FetchLike, token: string): Promise<GitHubUser> {
  const answer = (await call(
    fetchFn,
    USER_URL,
    { headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "market-sign-in" } },
    "profile request",
  )) as Record<string, unknown> | null;

  const id = answer?.["id"];
  const login = answer?.["login"];
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0 || typeof login !== "string" || !LOGIN.test(login)) {
    throw new GitHubError("GitHub gave a profile without an id or login");
  }
  return { id, login, ...avatarOf(answer?.["avatar_url"]) };
}

// The avatar is kept only when it is an https address on GitHub's avatar host.
function avatarOf(value: unknown): { avatar: string } | Record<string, never> {
  if (typeof value !== "string") return {};
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === AVATAR_HOST ? { avatar: url.toString() } : {};
  } catch {
    return {};
  }
}

// Code in, user out. The access token lives only inside this function.
export async function signInWithCode(
  fetchFn: FetchLike,
  options: { clientId: string; clientSecret: string; code: string; redirectUri: string },
): Promise<GitHubUser> {
  const token = await exchangeCode(fetchFn, options);
  return fetchProfile(fetchFn, token);
}
