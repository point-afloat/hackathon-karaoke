// Who is signed in. The server offers GitHub sign-in only when it is configured, so
// the answer of /api/me tells the three cases apart: 404 = no sign-in offered,
// 401 = signed out, 200 = signed in. Pure, so it is tested without a page.
export type Me = { id: number; login: string; avatar?: string };

export type AuthState =
  | { kind: "off" } // the server does not offer sign-in (or this is a plain recording)
  | { kind: "signed-out" }
  | { kind: "signed-in"; user: Me };

type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, "status" | "ok" | "json">>;

const AVATAR_HOST = "avatars.githubusercontent.com";

// An avatar is put into an <img>, so only an https address on GitHub's avatar host is used.
export function safeAvatar(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === AVATAR_HOST ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export async function loadAuthState(fetchFn: FetchLike): Promise<AuthState> {
  let response;
  try {
    response = await fetchFn("/api/me");
  } catch {
    return { kind: "off" };
  }
  if (response.status === 401) return { kind: "signed-out" };
  if (!response.ok) return { kind: "off" };
  const body = (await response.json().catch(() => undefined)) as Record<string, unknown> | undefined;
  if (typeof body?.["id"] !== "number" || typeof body["login"] !== "string") return { kind: "off" };
  const avatar = safeAvatar(body["avatar"]);
  return { kind: "signed-in", user: { id: body["id"], login: body["login"], ...(avatar ? { avatar } : {}) } };
}

// What the page shows: the sign-in page (the poster) when the server asks for a sign-in and there
// is none, the market otherwise. A server without sign-in shows the market straight away.
export const pageFor = (state: AuthState): "signin" | "market" => (state.kind === "signed-out" ? "signin" : "market");

// What the control shows for a state.
export type AuthView =
  | { kind: "hidden" }
  | { kind: "sign-in"; href: string; text: string }
  | { kind: "user"; login: string; avatar?: string; signOutText: string };

export function authView(state: AuthState): AuthView {
  switch (state.kind) {
    case "off":
      return { kind: "hidden" };
    case "signed-out":
      return { kind: "sign-in", href: "/auth/login", text: "Sign in with GitHub" };
    case "signed-in":
      return { kind: "user", login: state.user.login, ...(state.user.avatar ? { avatar: state.user.avatar } : {}), signOutText: "Sign out" };
  }
}

export async function signOut(fetchFn: FetchLike): Promise<boolean> {
  try {
    return (await fetchFn("/auth/logout", { method: "POST" })).ok;
  } catch {
    return false;
  }
}
