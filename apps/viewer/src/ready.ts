// The intro of a new player and the waiting for the others: the market opens when every allowed player has pressed "I'm ready".
// Pure decisions and a small poller; the page builds the DOM from them with textContent only.
export const READY_POLL_MS = 3000;

export type ReadyInfo = { needed: number; ready: number; you: boolean; open: boolean };

// `off`: the server has no sign-in (no waiting at all); `signed-out`: nothing to show.
export type ReadyState = { kind: "off" } | { kind: "signed-out" } | ({ kind: "ok" } & ReadyInfo);

type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, "status" | "ok" | "json">>;

const count = (value: unknown): number | undefined => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined);

export function parseReady(body: unknown): ReadyInfo | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const b = body as Record<string, unknown>;
  const needed = count(b["needed"]);
  const ready = count(b["ready"]);
  if (needed === undefined || ready === undefined || typeof b["you"] !== "boolean" || typeof b["open"] !== "boolean") return undefined;
  return { needed, ready, you: b["you"], open: b["open"] };
}

async function request(fetchFn: FetchLike, method: "GET" | "POST"): Promise<ReadyState> {
  try {
    const response = await fetchFn("/api/ready", method === "POST" ? { method } : undefined);
    if (response.status === 401) return { kind: "signed-out" };
    if (!response.ok) return { kind: "off" };
    const info = parseReady(await response.json().catch(() => undefined));
    return info ? { kind: "ok", ...info } : { kind: "off" };
  } catch {
    return { kind: "off" };
  }
}

export const loadReady = (fetchFn: FetchLike): Promise<ReadyState> => request(fetchFn, "GET");
export const pressReady = (fetchFn: FetchLike): Promise<ReadyState> => request(fetchFn, "POST");

// The intro opens by itself only for a signed-in player who has not pressed the button while the market is closed; never with sign-in off.
export const introOpensByItself = (state: ReadyState | undefined): boolean => state?.kind === "ok" && !state.open && !state.you;

// The market is waiting for players (and the page should say so).
export const isWaiting = (state: ReadyState | undefined): boolean => state?.kind === "ok" && !state.open;

export function waitingText(state: ReadyInfo): string {
  const missing = Math.max(state.needed - state.ready, 0);
  if (missing === 0) return "Everyone is ready. The market opens now.";
  return `${state.ready} of ${state.needed} players are ready. Waiting for ${missing} more.`;
}

export type IntroPage = { title: string; text: string };

export const INTRO_PAGES: readonly IntroPage[] = [
  { title: "Welcome to Le Souk-Mercatino", text: "A cosy Christmas market, run by you and your team for one day. Today you are the market's managers." },
  { title: "You are an elf", text: "Your Claude Code sessions are your elf. While you work, your elf works the market: it refills stalls, helps visitors and decorates the square." },
  { title: "Your work lights the tree", text: "Every git commit you make lights a bulb on the Christmas tree. The busier the team, the more stalls open and the more visitors come." },
  { title: "Wait for the others", text: "The market opens when every player is ready. Press the button when you are, and enjoy the day." },
];

export const lastPage = (page: number): boolean => page >= INTRO_PAGES.length - 1;
export const clampPage = (page: number): number => Math.min(Math.max(page, 0), INTRO_PAGES.length - 1);

export type WatchDeps = {
  fetchFn: FetchLike;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
  onChange: (state: ReadyState) => void;
};

// Asks the server every 3 seconds while started; stops by itself once the market is open, and never after stop().
export function createReadyWatcher(deps: WatchDeps): { start(): void; stop(): void; running(): boolean } {
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  let timer: unknown;
  let active = false;

  const poll = async (): Promise<void> => {
    const state = await loadReady(deps.fetchFn);
    if (!active) return;
    deps.onChange(state);
    if (state.kind === "ok" && !state.open) timer = setTimer(() => void poll(), READY_POLL_MS);
    else active = false;
  };

  return {
    start() {
      if (active) return;
      active = true;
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

// The personalised setup file: the page starts its download when the player presses "I'm ready" (once per tab), and tells them what to do.
export const SETUP_URL = "/hook/setup.py";
export const SETUP_FILE = "souk-setup.py";
const DOWNLOADED_KEY = "souk-setup-downloaded";

type TabStorage = Pick<Storage, "getItem" | "setItem">;

// True the first time in this tab session (and remembers it), false after. A storage that cannot be used counts as used: better no download
// than one on every press.
export function downloadOnce(storage: TabStorage | undefined): boolean {
  try {
    if (!storage || storage.getItem(DOWNLOADED_KEY) !== null) return false;
    storage.setItem(DOWNLOADED_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

export type SetupNote = { text: string; linkText: string; href: string };

// `started`: the download was started by the page. Otherwise (or when the browser blocked it) the link is what the player uses.
export function setupNote(started: boolean): SetupNote {
  const how = `Open a terminal in the repository you commit in and run it from there (the file is in your Downloads folder): python3 ~/Downloads/${SETUP_FILE} (python and the full path on Windows; Python 3.14 or newer). Commits only count in a repository that has the hook; add more later with: python3 ~/.config/souk/souk-hook.py add-repo. The file holds the team's token: delete it after it has run.`;
  return started
    ? { text: `Your setup file ${SETUP_FILE} was saved. ${how}`, linkText: "Download it again", href: SETUP_URL }
    : { text: `Download your setup file ${SETUP_FILE} below. ${how}`, linkText: `Download ${SETUP_FILE}`, href: SETUP_URL };
}
