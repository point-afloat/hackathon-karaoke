import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseJsonLines } from "../../../packages/sim/src/recording/JsonLines";
import { sseReader, startTestMarket } from "./testHelpers";

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let dir: string;
let dayFile: string;
let started: Started | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "resume-"));
  dayFile = join(dir, "day.jsonl");
});
afterEach(async () => {
  await started?.market.close();
  started = undefined;
  rmSync(dir, { recursive: true, force: true });
});

const ticksInFile = () => parseJsonLines(readFileSync(dayFile, "utf8")).frames.map((f) => f.tick);
const headers = () => readFileSync(dayFile, "utf8").split("\n").filter((l) => l.includes('"kind":"header"'));

async function firstDay(ticks: number) {
  const first = await startTestMarket({ dayFile });
  first.time.advance(ticks * 1000);
  await first.market.close();
}

describe("resuming a day", () => {
  it("continues at the next tick, shows the old state first, and keeps one header", async () => {
    await firstDay(5);
    started = await startTestMarket({ dayFile, resume: true, seed: 999 });
    expect(started.market.resumedFromTick).toBe(5);
    expect(started.market.backedUpTo).toBeUndefined();

    const controller = new AbortController();
    const reader = sseReader(await fetch(`${started.url}/api/stream`, { signal: controller.signal }));
    const snapshot = await reader.next();
    expect(snapshot.event).toBe("snapshot");
    expect(snapshot.data.tick).toBe(5);
    expect(snapshot.data.state.seed).toBe(1729); // the file's seed, not the option's

    started.time.advance(3000);
    expect((await reader.next()).data.tick).toBe(6);
    controller.abort();

    await started.market.close();
    started = undefined;
    expect(ticksInFile()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(headers()).toHaveLength(1);
    expect(readdirSync(dir)).toEqual(["day.jsonl"]); // nothing was moved aside
  });

  it("drops a half-written last line", async () => {
    await firstDay(4);
    writeFileSync(dayFile, readFileSync(dayFile, "utf8") + '{"kind":"frame","tick":5,"sta');
    started = await startTestMarket({ dayFile, resume: true });
    expect(started.market.resumedFromTick).toBe(4);
    started.time.advance(2000);
    await started.market.close();
    started = undefined;
    expect(ticksInFile()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("starts a new day when there is no file", async () => {
    started = await startTestMarket({ dayFile, resume: true });
    expect(started.market.resumedFromTick).toBeUndefined();
    expect(started.market.backedUpTo).toBeUndefined();
    started.time.advance(2000);
    expect(started.market.run.tick()).toBe(2);
  });

  it("starts a new day and keeps a damaged file aside", async () => {
    await firstDay(3);
    const lines = readFileSync(dayFile, "utf8").split("\n");
    lines[2] = "{oops"; // a bad line in the middle
    writeFileSync(dayFile, lines.join("\n"));
    started = await startTestMarket({ dayFile, resume: true });
    expect(started.market.resumedFromTick).toBeUndefined();
    expect(started.market.backedUpTo).toBeDefined();
    expect(readFileSync(started.market.backedUpTo!, "utf8")).toContain("{oops");
  });

  it("shows a resumed tick as just now when no start is configured, and uses the configured start otherwise", async () => {
    await firstDay(100);
    const before = Date.now();
    started = await startTestMarket({ dayFile, resume: true, tickIntervalMs: 1000 });
    const body = (await (await fetch(`${started.url}/api/state`)).json()) as any;
    const shown = Date.parse(body.clock.startAt) + 100 * 1000;
    expect(Math.abs(shown - before)).toBeLessThan(2000);
    await started.market.close();

    started = await startTestMarket({ dayFile, resume: true, startAt: "2026-12-16T09:00:00.000Z" });
    const body2 = (await (await fetch(`${started.url}/api/state`)).json()) as any;
    expect(body2.clock.startAt).toBe("2026-12-16T09:00:00.000Z");
  });
});

describe("never overwriting a day", () => {
  it("moves an existing file aside when started without resume", async () => {
    await firstDay(100);
    const old = readFileSync(dayFile, "utf8");
    expect(old.split("\n").filter(Boolean)).toHaveLength(101);

    started = await startTestMarket({ dayFile });
    const backup = started.market.backedUpTo!;
    expect(backup.startsWith(dayFile)).toBe(true);
    expect(backup.endsWith(".bak")).toBe(true);
    expect(readFileSync(backup, "utf8")).toBe(old);

    started.time.advance(2000);
    expect(ticksInFile()).toEqual([1, 2]);
    expect(headers()).toHaveLength(1);
  });

  it("makes no backup when there was no file", async () => {
    started = await startTestMarket({ dayFile });
    expect(started.market.backedUpTo).toBeUndefined();
    expect(readdirSync(dir)).toEqual(["day.jsonl"]);
  });
});
