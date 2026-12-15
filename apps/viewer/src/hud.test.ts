import { describe, expect, it } from "vitest";
import {
  PANEL_TITLES,
  TICKER_LINES,
  closePanel,
  closedPanels,
  hudTexts,
  onKey,
  togglePanel,
  tokensText,
  teamTokensText,
  tokensPlate,
  totalTokens,
} from "./hud";
import type { ViewRecording } from "./recording";
import { tickView } from "./view";

const id = (n: number) => `${String(n).padStart(4, "0")}0000-0000-4000-8000-000000000000`;

function recording(coins: (number | undefined)[], events: any[][] = []): ViewRecording {
  const workers = coins.map((c, i) => ({ id: id(i + 1), ...(c === undefined ? {} : { coins: c }) }));
  return {
    schemaVersion: 1,
    seed: 1,
    initialState: { visitors: 5, Stalls: [], Workers: workers, SimTasks: [] },
    frames: events.map((list, i) => ({
      tick: i + 1,
      state: { visitors: 5, Stalls: [], Workers: workers, SimTasks: [] },
      events: list,
      createdTasks: [],
      finishedTasks: [],
    })),
  } as unknown as ViewRecording;
}

describe("the tokens", () => {
  it("add up the coins of all workers", () => {
    expect(totalTokens(tickView(recording([10, 5]), 0))).toBe(15);
    expect(tokensText(15)).toBe("15 Tokens");
  });

  it("count a worker without coins, as older recordings have none, and no workers, as 0", () => {
    expect(totalTokens(tickView(recording([undefined, 3]), 0))).toBe(3);
    expect(tokensText(totalTokens(tickView(recording([]), 0)))).toBe("0 Tokens");
  });

  it("show whole numbers", () => {
    expect(tokensText(12.9)).toBe("12 Tokens");
  });
});

describe("hudTexts", () => {
  const clock = { startAt: "2026-12-16T10:00:00.000Z", tickMs: 1000 };

  it("gives the title, the default badge and the tokens", () => {
    const rec = recording([4, 6]);
    const texts = hudTexts(tickView(rec, 0), rec, 0, undefined);
    expect(texts).toMatchObject({ title: "LE SOUK-MERCATINO", badge: "Day 1 / Hackathon", tokens: "10 Team Tokens" });
  });

  it("shows the tick when there is no clock, and the date and time when there is one", () => {
    const rec = recording([1], [[], []]);
    expect(hudTexts(tickView(rec, 2), rec, 2, undefined).clock).toBe("tick 2");
    expect(hudTexts(tickView(rec, 2), rec, 2, clock).clock).toMatch(/^Wed 16\.12\.2026 \d\d:\d\d:\d\d$/);
  });

  it("takes the badge from the setting", () => {
    const rec = recording([1]);
    expect(hudTexts(tickView(rec, 0), rec, 0, undefined, "Day 2 / Demo").badge).toBe("Day 2 / Demo");
  });

  it("gives the latest two messages, oldest first", () => {
    const joined = { id: id(9), type: "worker_join", workerId: id(1) };
    const arrive = { id: id(8), type: "visitor_change", delta: 3 };
    const rec = recording([1], [[joined], [arrive], [{ id: id(7), type: "visitor_change", delta: -1 }]]);
    const texts = hudTexts(tickView(rec, 3), rec, 3, undefined);
    expect(TICKER_LINES).toBe(2);
    expect(texts.messages).toEqual(["A crowd of 3 visitors arrives", "A visitor heads home"]);
  });

  it("has no messages when nothing was narrated", () => {
    const rec = recording([1]);
    expect(hudTexts(tickView(rec, 0), rec, 0, undefined).messages).toEqual([]);
  });
});

describe("the panels", () => {
  it("start closed", () => {
    expect(closedPanels.open).toBeUndefined();
  });

  it("open with their button and close with the same button", () => {
    const open = togglePanel(closedPanels, "tombola");
    expect(open.open).toBe("tombola");
    expect(togglePanel(open, "tombola").open).toBeUndefined();
  });

  it("have one open at a time: another button switches", () => {
    const tombola = togglePanel(closedPanels, "tombola");
    expect(togglePanel(tombola, "brief").open).toBe("brief");
  });

  it("close with Escape and ignore other keys", () => {
    const open = togglePanel(closedPanels, "gear");
    expect(onKey(open, "Escape").open).toBeUndefined();
    expect(onKey(open, "a")).toBe(open);
    expect(closePanel(open).open).toBeUndefined();
  });

  it("have a title each", () => {
    expect(Object.keys(PANEL_TITLES).sort()).toEqual(["brief", "creator", "gear", "guide", "intro", "surprise", "tombola"]);
  });
});

describe("tokensPlate", () => {
  const view = tickView(recording([10, 5]), 0);
  const [a, b] = view.workers;
  it("shows a signed-in player their own tokens, with the team's total in the title", () => {
    expect(tokensPlate(view, a!.id, true)).toEqual({ text: "10 Tokens", title: "Your tokens. The whole team has 15." });
    expect(tokensPlate(view, b!.id, true).text).toBe("5 Tokens");
  });
  it("shows the team's total, labelled, to a viewer who is not signed in, has no elf yet, or whose elf is not in the frame", () => {
    expect(tokensPlate(view, a!.id, false)).toEqual({ text: "15 Team Tokens", title: "The whole team's tokens" });
    expect(tokensPlate(view, undefined, true).text).toBe("15 Team Tokens");
    expect(tokensPlate(view, "not-in-the-frame", true).text).toBe("15 Team Tokens");
    expect(teamTokensText(15.9)).toBe("15 Team Tokens");
  });
});
