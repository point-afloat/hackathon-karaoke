import { describe, expect, it, vi } from "vitest";
import { HINT_AFTER_MS, POLL_MS, createGuide, guideAfterCreator, guideOffered, hintDue, parseCode, parseStatus, requestCode, stepToDo, ticks } from "./guide.js";

const signedIn = { kind: "signed-in", user: { id: 1, login: "annika" } } as const;
const reply = (status: number, body: unknown) => async () => ({ status, ok: status >= 200 && status < 300, json: async () => body });

describe("when the guide opens", () => {
  it("by itself only for a signed-in player without an avatar", () => {
    expect(guideAfterCreator(signedIn, { kind: "none" })).toBe(true);
    expect(guideAfterCreator(signedIn, { kind: "has", avatar: { look: 0, hat: 0, scarf: 0, coat: 0 } })).toBe(false);
    expect(guideAfterCreator({ kind: "off" }, { kind: "unavailable" })).toBe(false);
    expect(guideAfterCreator({ kind: "signed-out" }, { kind: "none" })).toBe(false);
  });
  it("is offered by the button only with sign-in", () => {
    expect(guideOffered(signedIn)).toBe(true);
    expect(guideOffered({ kind: "off" })).toBe(false);
    expect(guideOffered({ kind: "signed-out" })).toBe(false);
  });
});

describe("ticks", () => {
  const opened = 1000;
  it("nothing yet", () => expect(ticks({ now: 1500 }, opened)).toEqual({ joined: false, committed: false }));
  it("step 1 after the code was swapped and an event followed", () => {
    expect(ticks({ now: 3000, redeemedAt: 2000, lastEventAt: 2100 }, opened).joined).toBe(true);
    expect(ticks({ now: 3000, redeemedAt: 2000 }, opened).joined).toBe(false);
  });
  it("not from what happened before the guide was opened", () => {
    expect(ticks({ now: 3000, redeemedAt: 500, lastEventAt: 600, lastCommitAt: 700 }, opened)).toEqual({ joined: false, committed: false });
  });
  it("step 3 on a commit after the guide opened, joined or not", () => {
    expect(ticks({ now: 3000, lastCommitAt: 2500 }, opened)).toEqual({ joined: false, committed: true });
  });
  it("nothing without an answer", () => expect(ticks(undefined, undefined)).toEqual({ joined: false, committed: false }));
  it("the step to do goes 1, then 3, then none", () => {
    expect(stepToDo({ joined: false, committed: false })).toBe(1);
    expect(stepToDo({ joined: true, committed: false })).toBe(3);
    expect(stepToDo({ joined: true, committed: true })).toBeUndefined();
  });
  it("the hint is due after 60 seconds", () => {
    expect(hintDue(0, HINT_AFTER_MS - 1)).toBe(false);
    expect(hintDue(0, HINT_AFTER_MS)).toBe(true);
    expect(hintDue(undefined, 99999)).toBe(false);
  });
});

describe("answers of the server", () => {
  it("parses a status and drops what is not a time", () => {
    expect(parseStatus({ now: 5, redeemedAt: 3, lastEventAt: "x" })).toEqual({ now: 5, redeemedAt: 3 });
    expect(parseStatus({})).toBeUndefined();
    expect(parseStatus(null)).toBeUndefined();
  });
  it("parses a code and gives clear messages when it fails", async () => {
    expect(parseCode({ code: "K7QX-92MD", expiresInSeconds: 900, command: "c", commandWindows: "w" })).toMatchObject({ code: "K7QX-92MD" });
    expect(parseCode({ code: 1 })).toBeUndefined();
    expect((await requestCode(reply(200, { code: "A", command: "c", commandWindows: "w" }))).ok).toBe(true);
    expect(await requestCode(reply(429, {}))).toMatchObject({ ok: false, message: expect.stringMatching(/Too many/) });
    expect(await requestCode(reply(500, {}))).toMatchObject({ ok: false });
    expect(await requestCode(async () => { throw new Error("x"); })).toMatchObject({ ok: false, message: expect.stringMatching(/did not answer/) });
  });
});

describe("the poller", () => {
  const setup = (statuses: object[]) => {
    vi.useFakeTimers();
    let clock = 10_000;
    let calls = 0;
    const seen: { todo: unknown; hint: boolean; joined: boolean; committed: boolean }[] = [];
    const guide = createGuide({
      fetchFn: async () => ({ status: 200, ok: true, json: async () => statuses[Math.min(calls++, statuses.length - 1)] }),
      now: () => clock,
      onChange: (s) => seen.push({ todo: s.todo, hint: s.hint, ...s.ticks }),
    });
    return { guide, seen, calls: () => calls, advance: async (ms: number) => { clock += ms; await vi.advanceTimersByTimeAsync(ms); } };
  };

  it("asks every 2 seconds, ticks as the times arrive and stops when closed", async () => {
    const t = setup([{ now: 10_000 }, { now: 12_000 }, { now: 14_000, redeemedAt: 13_000, lastEventAt: 13_100 }, { now: 16_000, redeemedAt: 13_000, lastEventAt: 15_000, lastCommitAt: 15_000 }]);
    t.guide.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.seen.at(-1)).toMatchObject({ joined: false, committed: false, todo: 1 });
    await t.advance(POLL_MS);
    await t.advance(POLL_MS);
    expect(t.seen.at(-1)).toMatchObject({ joined: true, committed: false, todo: 3 });
    await t.advance(POLL_MS);
    expect(t.seen.at(-1)).toMatchObject({ joined: true, committed: true, todo: undefined });
    t.guide.stop();
    const before = t.calls();
    await t.advance(10 * POLL_MS);
    expect(t.calls()).toBe(before);
    expect(t.guide.running()).toBe(false);
    vi.useRealTimers();
  });

  it("shows the hint once a step has been the one to do for 60 seconds", async () => {
    const t = setup([{ now: 10_000 }]);
    t.guide.start();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 28; i++) await t.advance(POLL_MS);
    expect(t.seen.at(-1)?.hint).toBe(false);
    for (let i = 0; i < 3; i++) await t.advance(POLL_MS);
    expect(t.seen.at(-1)?.hint).toBe(true);
    t.guide.stop();
    vi.useRealTimers();
  });

  it("does not start twice", async () => {
    const t = setup([{ now: 1 }]);
    t.guide.start();
    t.guide.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.calls()).toBe(1);
    t.guide.stop();
    vi.useRealTimers();
  });
});
