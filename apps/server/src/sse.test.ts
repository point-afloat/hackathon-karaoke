import { describe, expect, it } from "vitest";
import { createInitialState, nextSimState } from "../../../packages/sim/src/loop";
import { BroadcastRecorder, SseHub, formatSse, type SseClient } from "./sse";

function client(options: { failOn?: number } = {}) {
  const chunks: string[] = [];
  let ended = false;
  const c: SseClient = {
    write(chunk) {
      if (options.failOn !== undefined && chunks.length + 1 >= options.failOn) throw new Error("closed");
      chunks.push(chunk);
    },
    end() {
      ended = true;
    },
  };
  return { c, chunks, ended: () => ended };
}

describe("formatSse", () => {
  it("writes the event line, the data line and a blank line", () => {
    expect(formatSse("frame", { tick: 1 })).toBe('event: frame\ndata: {"tick":1}\n\n');
  });
});

describe("SseHub", () => {
  it("sends an event to every client", () => {
    const hub = new SseHub();
    const a = client();
    const b = client();
    hub.add(a.c);
    hub.add(b.c);
    hub.broadcast("frame", { tick: 1 });
    expect(a.chunks).toEqual([formatSse("frame", { tick: 1 })]);
    expect(b.chunks).toEqual(a.chunks);
  });

  it("drops a client that was removed and keeps sending to the others", () => {
    const hub = new SseHub();
    const a = client();
    const b = client();
    const removeA = hub.add(a.c);
    hub.add(b.c);
    removeA();
    hub.broadcast("frame", 1);
    expect(a.chunks).toEqual([]);
    expect(b.chunks).toHaveLength(1);
    expect(hub.size).toBe(1);
  });

  it("drops a client whose write throws while the others still receive", () => {
    const hub = new SseHub();
    const bad = client({ failOn: 2 });
    const good = client();
    hub.add(bad.c);
    hub.add(good.c);
    hub.broadcast("frame", 1);
    hub.broadcast("frame", 2); // the bad client fails here
    hub.broadcast("frame", 3);
    expect(good.chunks).toHaveLength(3);
    expect(bad.chunks).toHaveLength(1);
    expect(hub.size).toBe(1);
  });

  it("writes a ping comment on the injected interval and stops on close", () => {
    const fns: (() => void)[] = [];
    const cleared: unknown[] = [];
    const hub = new SseHub(15_000, {
      set: (fn, ms) => {
        expect(ms).toBe(15_000);
        fns.push(fn);
        return "handle";
      },
      clear: (h) => cleared.push(h),
    });
    const a = client();
    hub.add(a.c);
    hub.startPing();
    hub.startPing(); // only one interval
    expect(fns).toHaveLength(1);
    fns[0]!();
    expect(a.chunks).toEqual([": ping\n\n"]);
    hub.close();
    expect(cleared).toEqual(["handle"]);
    expect(a.ended()).toBe(true);
    expect(hub.size).toBe(0);
  });
});

describe("BroadcastRecorder", () => {
  it("sends the frame of each tick as a frame event", () => {
    const hub = new SseHub();
    const a = client();
    hub.add(a.c);
    const { record } = nextSimState(createInitialState(1729));
    new BroadcastRecorder(hub).onTick(record);
    expect(a.chunks).toHaveLength(1);
    const data = JSON.parse(a.chunks[0]!.split("\ndata: ")[1]!.trim());
    expect(a.chunks[0]!.startsWith("event: frame\n")).toBe(true);
    expect(data.tick).toBe(1);
    expect(Object.keys(data).sort()).toEqual(["createdTasks", "events", "finishedTasks", "state", "tick"]);
  });
});
