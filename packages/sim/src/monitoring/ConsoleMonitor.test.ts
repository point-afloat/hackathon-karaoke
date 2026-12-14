import { describe, expect, it, vi } from "vitest";
import { createInitialState, nextSimState } from "../loop";
import { runSim } from "../recording/runSim";
import type { SimRecorder } from "../recording/SimRecorder";
import type { SimState } from "../types/simstate";
import type { TickRecord } from "../types/TickRecord";
import { ConsoleMonitor } from "./ConsoleMonitor";

// Summary lines start at the left margin; change lines are indented.
const isSummary = (line: string) => /^t\d+ /.test(line);

describe("ConsoleMonitor", () => {
  it("prints one summary line per tick, in order, to the given destination", () => {
    const lines: string[] = [];
    runSim({ seed: 1729, ticks: 12, recorders: [new ConsoleMonitor((l) => lines.push(l))] });

    const summaries = lines.filter(isSummary);
    expect(summaries.map((l) => l.split(" ")[0])).toEqual(
      Array.from({ length: 12 }, (_, i) => `t${i + 1}`),
    );
    // every other line is a change line, indented, and there are some
    const changes = lines.filter((l) => !isSummary(l));
    expect(changes.length).toBeGreaterThan(0);
    expect(changes.every((l) => l.startsWith("      "))).toBe(true);
    // the first line of the output is the first summary
    expect(lines[0]).toBe(summaries[0]);
  });

  it("sends nothing to the console when a destination is given", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      runSim({ seed: 1729, ticks: 3, recorders: [new ConsoleMonitor(() => {})] });
      const monitorLines = spy.mock.calls.filter(([m]) => isSummary(String(m)));
      expect(monitorLines).toHaveLength(0);
    } finally {
      spy.mockRestore();
    }
  });

  it("prints to console.log when no destination is given", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      runSim({ seed: 1729, ticks: 2, recorders: [new ConsoleMonitor()] });
      const monitorLines = spy.mock.calls.map(([m]) => String(m)).filter(isSummary);
      expect(monitorLines.map((l) => l.split(" ")[0])).toEqual(["t1", "t2"]);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("ConsoleMonitor does not influence the run", () => {
  it("gives the same states with and without the monitor", () => {
    const reference: SimState[] = [];
    let state = createInitialState(1729);
    for (let i = 0; i < 50; i++) {
      state = nextSimState(state).state;
      reference.push(state);
    }

    const seen: SimState[] = [];
    const collector: SimRecorder = { onTick: (r) => seen.push(r.next) };
    const withMonitor = runSim({
      seed: 1729,
      ticks: 50,
      recorders: [new ConsoleMonitor(() => {}), collector],
    });

    expect(seen).toEqual(reference);
    expect(withMonitor).toEqual(reference.at(-1));
  });

  it("leaves every tick record equal to a copy taken before printing", () => {
    const copies: TickRecord[] = [];
    // registered before and after the monitor, so they see the record around it
    const before: SimRecorder = { onTick: (r) => copies.push(structuredClone(r)) };
    const mismatches: number[] = [];
    const after: SimRecorder = {
      onTick(r) {
        const copy = copies[r.tick - 1]!;
        try {
          expect(r).toEqual(copy);
        } catch {
          mismatches.push(r.tick);
        }
      },
    };

    runSim({
      seed: 1729,
      ticks: 50,
      recorders: [before, new ConsoleMonitor(() => {}), after],
    });

    expect(copies).toHaveLength(50);
    expect(mismatches).toEqual([]);
  });
});

