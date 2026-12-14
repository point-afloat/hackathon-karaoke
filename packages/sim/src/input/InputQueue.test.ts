import type { UUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { InputQueue } from "./InputQueue";
import type { SimInput } from "./SimInput";

const A: UUID = "aaaa0000-0000-4000-8000-00000000000a";
const B: UUID = "bbbb0000-0000-4000-8000-00000000000b";

describe("InputQueue", () => {
  it("returns inputs in the order they were pushed", () => {
    const queue = new InputQueue();
    const first: SimInput = { type: "worker_join", workerId: A };
    const second: SimInput = { type: "worker_release", workerId: B };
    queue.push(first);
    queue.push(second);
    expect(queue.drain()).toEqual([first, second]);
  });

  it("is empty after a drain", () => {
    const queue = new InputQueue();
    queue.push({ type: "worker_join", workerId: A });
    queue.drain();
    expect(queue.drain()).toEqual([]);
  });

  it("returns nothing when nothing was pushed", () => {
    expect(new InputQueue().drain()).toEqual([]);
  });

  it("keeps inputs pushed after a drain for the next drain", () => {
    const queue = new InputQueue();
    queue.push({ type: "worker_join", workerId: A });
    queue.drain();
    queue.push({ type: "worker_release", workerId: A });
    expect(queue.drain()).toEqual([{ type: "worker_release", workerId: A }]);
  });

  it("does not let a drained list change when more is pushed", () => {
    const queue = new InputQueue();
    queue.push({ type: "worker_join", workerId: A });
    const taken = queue.drain();
    queue.push({ type: "worker_join", workerId: B });
    expect(taken).toHaveLength(1);
  });
});
