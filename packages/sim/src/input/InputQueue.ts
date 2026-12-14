import type { SimInput } from "./SimInput";

// Where outside code leaves inputs until the runner takes them for a tick.
// It lives outside the sim: the sim only ever sees the inputs handed to a tick.
export class InputQueue {
  private items: SimInput[] = [];

  push(input: SimInput): void {
    this.items.push(input);
  }

  // Returns everything waiting, in the order it was pushed, and empties the queue.
  drain(): SimInput[] {
    const taken = this.items;
    this.items = [];
    return taken;
  }
}
