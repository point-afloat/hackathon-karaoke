import { describe, expect, it } from "vitest";
import { MAX_PLAYER_LENGTH, parseHookEvent, workerIdFor } from "./hookEvents";

const valid = { event: "SessionStart", player: "Annika", session: "abc-123" };

describe("parseHookEvent", () => {
  it("accepts a valid body and drops extra fields", () => {
    const result = parseHookEvent({ ...valid, prompt: "secret", code: "x" });
    expect(result).toEqual({ ok: true, event: valid });
  });

  it("accepts every known event name", () => {
    for (const event of ["SessionStart", "UserPromptSubmit", "PostToolUse", "Notification", "Stop", "StopFailure", "SubagentStart", "SubagentStop", "SessionEnd", "Commit"]) {
      expect(parseHookEvent({ ...valid, event }).ok).toBe(true);
    }
  });

  it.each([
    ["a string", "hello"],
    ["null", null],
    ["an array", [valid]],
    ["an unknown event", { ...valid, event: "Explode" }],
    ["a missing event", { player: "A", session: "s" }],
    ["a missing player", { event: "Stop", session: "s" }],
    ["an empty player", { ...valid, player: "" }],
    ["a too long player", { ...valid, player: "x".repeat(MAX_PLAYER_LENGTH + 1) }],
    ["a missing session", { event: "Stop", player: "A" }],
    ["a non-string session", { ...valid, session: 5 }],
    ["a too long session", { ...valid, session: "s".repeat(201) }],
  ])("rejects %s", (_name, body) => {
    expect(parseHookEvent(body).ok).toBe(false);
  });
});

describe("workerIdFor", () => {
  it("gives a v4-shaped UUID", () => {
    expect(workerIdFor("Annika")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("gives the same id for the same player, whatever the case or the spaces around the name", () => {
    expect(workerIdFor("Annika")).toBe(workerIdFor("Annika"));
    expect(workerIdFor("Annika")).toBe(workerIdFor("  annika "));
    expect(workerIdFor("ANNIKA")).toBe(workerIdFor("annika"));
  });

  it("gives different ids for different players", () => {
    expect(workerIdFor("Gina")).not.toBe(workerIdFor("Annika"));
  });

  it("does not take the session into account: one id per player", () => {
    expect(workerIdFor.length).toBe(1);
  });
});
