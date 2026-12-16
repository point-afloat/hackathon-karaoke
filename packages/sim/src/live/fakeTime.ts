import type { LiveTimer } from "./runLive";

// A hand-driven clock and timer for tests: nothing runs until `advance` is called.
export function fakeTime() {
  let t = 0;
  let nextId = 0;
  let queue: { at: number; id: number; fn: () => void }[] = [];
  const delays: number[] = [];

  const timer: LiveTimer = {
    set(fn, ms) {
      delays.push(ms);
      const id = ++nextId;
      queue.push({ at: t + ms, id, fn });
      return id;
    },
    clear(handle) {
      queue = queue.filter((entry) => entry.id !== handle);
    },
  };

  return {
    timer,
    now: () => t,
    delays,
    pending: () => queue.length,
    // Moves time forward, running every timer that falls due, in order. A timer
    // that is already late runs at the current time (it does not move time back).
    advance(ms: number) {
      const end = t + ms;
      for (;;) {
        queue.sort((a, b) => a.at - b.at || a.id - b.id);
        const next = queue[0];
        if (!next || next.at > end) break;
        queue.shift();
        t = Math.max(t, next.at);
        next.fn();
      }
      t = Math.max(t, end);
    },
    // Time passes without any timer running (a slow tick or a stalled process).
    elapse(ms: number) {
      t += ms;
    },
  };
}
