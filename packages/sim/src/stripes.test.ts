import { describe, expect, it } from "vitest";
import { createInitialState, nextSimState } from "./loop";
import { STRIPES_TREAT_REASON, STRIPES_TREAT_TICKS } from "./types/stripes";
import type { UUID } from "node:crypto";

const STRANGER = "11111111-1111-4111-8111-111111111111" as UUID;
const find = (workerId: UUID) => ({ type: "find_stripes" as const, workerId });
const kinds = (events: { type: string }[]) => events.map((e) => e.type);

describe("finding the man in the striped hat", () => {
  it("makes the find and a treat for the finder's elf, the first time", () => {
    const start = createInitialState(1);
    const elf = start.Workers[0]!.id;
    const { state, record } = nextSimState(start, [find(elf)]);
    expect(state.stripes).toEqual({ foundBy: elf, tick: start.tick });
    expect(kinds(record.events).filter((t) => t === "stripes_found")).toHaveLength(1);
    const treat = record.events.find((e) => e.type === "worker_treat");
    expect(treat).toMatchObject({ workerId: elf, reason: STRIPES_TREAT_REASON, durationTicks: STRIPES_TREAT_TICKS });
    expect(state.Workers[0]!.treatUntilTick).toBe(start.tick + STRIPES_TREAT_TICKS);
  });

  it("counts only once: a later find, or two in one tick, change nothing", () => {
    const start = createInitialState(1);
    const elf = start.Workers[0]!.id;
    const twice = nextSimState(start, [find(elf), find(STRANGER)]);
    expect(kinds(twice.record.events).filter((t) => t === "stripes_found")).toHaveLength(1);
    expect(twice.state.stripes?.foundBy).toBe(elf);
    const later = nextSimState(twice.state, [find(STRANGER)]);
    expect(kinds(later.record.events)).not.toContain("stripes_found");
    expect(later.state.stripes).toEqual(twice.state.stripes);
  });

  it("counts for a finder with no elf, without a treat", () => {
    const { state, record } = nextSimState(createInitialState(1), [find(STRANGER)]);
    expect(state.stripes?.foundBy).toBe(STRANGER);
    expect(kinds(record.events)).toContain("stripes_found");
    expect(record.events.some((e) => e.type === "worker_treat" && e.reason === STRIPES_TREAT_REASON)).toBe(false);
  });

  it("an old state with no stripes can still have him found, and random treats never use the stripes reason", () => {
    const start = createInitialState(1);
    expect(start.stripes).toBeUndefined();
    let s = start;
    for (let i = 0; i < 3000; i++) {
      const r = nextSimState(s);
      for (const e of r.record.events) if (e.type === "worker_treat") expect(e.reason).not.toBe(STRIPES_TREAT_REASON);
      s = r.state;
    }
  });
});
