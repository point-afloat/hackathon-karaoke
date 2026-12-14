import { describe, expect, it, vi } from "vitest";
import { INTRO_PAGES, READY_POLL_MS, clampPage, createReadyWatcher, introOpensByItself, isWaiting, lastPage, loadReady, parseReady, pressReady, waitingText, downloadOnce, setupNote } from "./ready.js";

const reply = (status: number, body: unknown) => async () => ({ status, ok: status >= 200 && status < 300, json: async () => body });
const ok = (extra: object = {}) => ({ kind: "ok", needed: 4, ready: 1, you: false, open: false, ...extra }) as const;

describe("the answer of the server", () => {
  it("is parsed, and anything else is refused", () => {
    expect(parseReady({ needed: 4, ready: 1, you: true, open: false })).toEqual({ needed: 4, ready: 1, you: true, open: false });
    for (const bad of [null, {}, { needed: 4, ready: "1", you: true, open: false }, { needed: -1, ready: 0, you: true, open: false }, { needed: 4, ready: 1, you: 1, open: false }]) {
      expect(parseReady(bad)).toBeUndefined();
    }
  });
  it("tells sign-in off (404), signed out (401) and ok apart", async () => {
    expect(await loadReady(reply(404, {}))).toEqual({ kind: "off" });
    expect(await loadReady(reply(401, {}))).toEqual({ kind: "signed-out" });
    expect(await loadReady(reply(200, { needed: 2, ready: 0, you: false, open: false }))).toMatchObject({ kind: "ok", needed: 2 });
    expect(await loadReady(reply(200, { nonsense: true }))).toEqual({ kind: "off" });
    expect(await loadReady(async () => { throw new Error("x"); })).toEqual({ kind: "off" });
  });
  it("the button sends one POST", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    await pressReady(async (url, init) => {
      calls.push({ url, ...(init ? { init } : {}) });
      return { status: 200, ok: true, json: async () => ({ needed: 2, ready: 1, you: true, open: false }) };
    });
    expect(calls).toEqual([{ url: "/api/ready", init: { method: "POST" } }]);
  });
});

describe("when the intro opens", () => {
  it("by itself only for a signed-in player who is not ready while the market is closed", () => {
    expect(introOpensByItself(ok())).toBe(true);
    expect(introOpensByItself(ok({ you: true }))).toBe(false);
    expect(introOpensByItself(ok({ open: true }))).toBe(false);
    expect(introOpensByItself({ kind: "off" })).toBe(false);
    expect(introOpensByItself({ kind: "signed-out" })).toBe(false);
    expect(introOpensByItself(undefined)).toBe(false);
  });
  it("the page is waiting while the market is closed", () => {
    expect(isWaiting(ok())).toBe(true);
    expect(isWaiting(ok({ open: true }))).toBe(false);
    expect(isWaiting({ kind: "off" })).toBe(false);
  });
});

describe("the texts", () => {
  it("say how many players are missing", () => {
    expect(waitingText(ok({ needed: 4, ready: 2 }))).toBe("2 of 4 players are ready. Waiting for 2 more.");
    expect(waitingText(ok({ needed: 2, ready: 2 }))).toMatch(/opens now/);
  });
  it("the intro has pages and the last is the one with the button", () => {
    expect(INTRO_PAGES.length).toBeGreaterThanOrEqual(2);
    expect(lastPage(0)).toBe(false);
    expect(lastPage(INTRO_PAGES.length - 1)).toBe(true);
    expect(clampPage(-3)).toBe(0);
    expect(clampPage(99)).toBe(INTRO_PAGES.length - 1);
  });
});

describe("the watcher", () => {
  const setup = (answers: object[]) => {
    vi.useFakeTimers();
    let calls = 0;
    const seen: unknown[] = [];
    const watcher = createReadyWatcher({
      fetchFn: async () => ({ status: 200, ok: true, json: async () => answers[Math.min(calls++, answers.length - 1)] }),
      onChange: (s) => seen.push(s),
    });
    return { watcher, seen, calls: () => calls };
  };
  const wait = { needed: 2, ready: 1, you: true, open: false };

  it("asks every 3 seconds until the market is open, then stops by itself", async () => {
    const t = setup([wait, wait, { ...wait, ready: 2, open: true }]);
    t.watcher.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.calls()).toBe(1);
    await vi.advanceTimersByTimeAsync(READY_POLL_MS);
    expect(t.calls()).toBe(2);
    await vi.advanceTimersByTimeAsync(READY_POLL_MS);
    expect(t.calls()).toBe(3);
    expect(t.watcher.running()).toBe(false);
    await vi.advanceTimersByTimeAsync(10 * READY_POLL_MS);
    expect(t.calls()).toBe(3);
    vi.useRealTimers();
  });
  it("stops when the page closes it", async () => {
    const t = setup([wait]);
    t.watcher.start();
    await vi.advanceTimersByTimeAsync(0);
    t.watcher.stop();
    const before = t.calls();
    await vi.advanceTimersByTimeAsync(10 * READY_POLL_MS);
    expect(t.calls()).toBe(before);
    vi.useRealTimers();
  });
});

describe("the setup file", () => {
  const storage = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };
  it("downloads once per tab session: the first press, never again", () => {
    const s = storage();
    expect(downloadOnce(s)).toBe(true);
    expect(downloadOnce(s)).toBe(false);
    expect(downloadOnce(s)).toBe(false);
    expect(downloadOnce(storage())).toBe(true); // another tab
  });
  it("does not download when the storage cannot be used", () => {
    expect(downloadOnce(undefined)).toBe(false);
    const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => undefined };
    expect(downloadOnce(broken)).toBe(false);
  });
  it("says what was saved, the command, the Windows hint, the token warning and a link to get it again", () => {
    const note = setupNote(true);
    expect(note.text).toContain("souk-setup.py was saved");
    expect(note.text).toContain("souk-setup.py");
    expect(note.text).toContain("python and the full path on Windows");
    expect(note.text).toContain("add-repo");
    expect(note.text).toContain("Python 3.14 or newer");
    expect(note.text).toMatch(/token.*delete/);
    expect(note.linkText).toBe("Download it again");
    expect(note.href).toBe("/hook/setup.py");
  });
  it("offers the link in place of an error when the download did not start", () => {
    const note = setupNote(false);
    expect(note.text).not.toMatch(/was saved|error|failed/i);
    expect(note.text).toContain("souk-setup.py");
    expect(note.linkText).toBe("Download souk-setup.py");
  });
});
