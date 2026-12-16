import type { AuthState } from "./me.js";
import { opensByItself, type AvatarState } from "./creator.js";

// The "Join the market" guide: what the player does on their own machine, and the live test of it.
// Pure decisions and a small poller; the page builds the DOM from them with textContent only.

export const POLL_MS = 2000;
export const HINT_AFTER_MS = 60_000;

// What the server has seen from this player only (epoch milliseconds of the server's clock).
export type JoinStatus = { now: number; redeemedAt?: number; lastEventAt?: number; lastCommitAt?: number };

export type JoinCode = { code: string; expiresInSeconds: number; command: string; commandWindows: string };

type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, "status" | "ok" | "json">>;

const time = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

export function parseStatus(body: unknown): JoinStatus | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const b = body as Record<string, unknown>;
  const now = time(b["now"]);
  if (now === undefined) return undefined;
  const redeemedAt = time(b["redeemedAt"]);
  const lastEventAt = time(b["lastEventAt"]);
  const lastCommitAt = time(b["lastCommitAt"]);
  return { now, ...(redeemedAt !== undefined ? { redeemedAt } : {}), ...(lastEventAt !== undefined ? { lastEventAt } : {}), ...(lastCommitAt !== undefined ? { lastCommitAt } : {}) };
}

export async function loadStatus(fetchFn: FetchLike): Promise<JoinStatus | undefined> {
  try {
    const response = await fetchFn("/api/join-status");
    return response.ok ? parseStatus(await response.json().catch(() => undefined)) : undefined;
  } catch {
    return undefined;
  }
}

export function parseCode(body: unknown): JoinCode | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const b = body as Record<string, unknown>;
  if (typeof b["code"] !== "string" || typeof b["command"] !== "string" || typeof b["commandWindows"] !== "string") return undefined;
  const expires = time(b["expiresInSeconds"]);
  return { code: b["code"], expiresInSeconds: expires ?? 900, command: b["command"], commandWindows: b["commandWindows"] };
}

// A new code (the old one stops working). `undefined` with a message for the player when it does not work.
export async function requestCode(fetchFn: FetchLike): Promise<{ ok: true; code: JoinCode } | { ok: false; message: string }> {
  try {
    const response = await fetchFn("/api/join-code", { method: "POST" });
    if (response.status === 429) return { ok: false, message: "Too many codes asked for. Wait a minute and try again." };
    if (!response.ok) return { ok: false, message: "The market could not give a code right now." };
    const code = parseCode(await response.json().catch(() => undefined));
    return code ? { ok: true, code } : { ok: false, message: "The market could not give a code right now." };
  } catch {
    return { ok: false, message: "The market did not answer." };
  }
}

// Step 1 ticks when the code was swapped after the guide opened and an event followed; step 3 when a
// commit arrived after the guide opened. `openedAt` is the server's time at the first answer.
export type Ticks = { joined: boolean; committed: boolean };

export function ticks(status: JoinStatus | undefined, openedAt: number | undefined): Ticks {
  if (!status || openedAt === undefined) return { joined: false, committed: false };
  const joined = status.redeemedAt !== undefined && status.redeemedAt >= openedAt && status.lastEventAt !== undefined && status.lastEventAt >= status.redeemedAt;
  const committed = status.lastCommitAt !== undefined && status.lastCommitAt >= openedAt;
  return { joined, committed };
}

// The step the player is on: the join first, then the commit.
export type StepToDo = 1 | 3 | undefined;
export const stepToDo = (t: Ticks): StepToDo => (!t.joined ? 1 : !t.committed ? 3 : undefined);

export const hintDue = (since: number | undefined, nowMs: number): boolean => since !== undefined && nowMs - since >= HINT_AFTER_MS;

export const HINTS: Record<1 | 3, string[]> = {
  1: [
    "The command has not reached the market yet.",
    "Did the market refuse the test event? Download the file again from this page: an old file may hold an old token.",
    "Run it in a terminal on the machine you commit on (Python 3.14 or newer). Then run: python3 ~/.config/souk/souk-hook.py check",
  ],
  3: [
    "No commit has arrived yet.",
    "Make the commit in the repository you ran the setup in (step 1). Run: python3 ~/.config/souk/souk-hook.py check",
    "The usual reasons: no hook in this repository, a post-commit hook of your own, or hooks kept in a folder of their own. Run the setup again inside the repository: it says which.",
  ],
};

// A new player is guided after the creator; a returning player (an avatar) is not; with sign-in off nothing opens.
export const guideAfterCreator = (auth: AuthState, avatar: AvatarState): boolean => auth.kind === "signed-in" && opensByItself(avatar);
export const guideOffered = (auth: AuthState): boolean => auth.kind === "signed-in";

export type GuideDeps = {
  fetchFn: FetchLike;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
  onChange: (state: GuideState) => void;
};

export type GuideState = { ticks: Ticks; todo: StepToDo; hint: boolean };

// Asks the server every 2 seconds while started, and never after stop().
export function createGuide(deps: GuideDeps): { start(): void; stop(): void; running(): boolean } {
  const now = deps.now ?? Date.now;
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  let timer: unknown;
  let active = false;
  let openedAt: number | undefined;
  let since: { step: StepToDo; at: number } | undefined;

  const poll = async (): Promise<void> => {
    const status = await loadStatus(deps.fetchFn);
    if (!active) return;
    if (status && openedAt === undefined) openedAt = status.now;
    const t = ticks(status, openedAt);
    const todo = stepToDo(t);
    if (!since || since.step !== todo) since = { step: todo, at: now() };
    deps.onChange({ ticks: t, todo, hint: todo !== undefined && hintDue(since.at, now()) });
    timer = setTimer(() => void poll(), POLL_MS);
  };

  return {
    start() {
      if (active) return;
      active = true;
      openedAt = undefined;
      since = undefined;
      void poll();
    },
    stop() {
      active = false;
      if (timer !== undefined) clearTimer(timer);
      timer = undefined;
    },
    running: () => active,
  };
}
