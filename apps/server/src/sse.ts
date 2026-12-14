import type { SimRecorder } from "../../../packages/sim/src/recording/SimRecorder";
import { toFrame } from "../../../packages/sim/src/recording/Frame";
import type { TickRecord } from "../../../packages/sim/src/types/TickRecord";

// What the hub needs from a connection (a node ServerResponse fits).
export type SseClient = { write(chunk: string): unknown; end(): unknown };

export type IntervalTimer = {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
};

const realInterval: IntervalTimer = {
  set: (fn, ms) => setInterval(fn, ms),
  clear: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
};

export const DEFAULT_PING_MS = 15_000;

export function formatSse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

// Keeps the open streams, sends an event to all of them, and drops a client whose
// connection closed or whose write fails, without touching the others.
export class SseHub {
  private clients = new Set<SseClient>();
  private pingHandle: unknown;

  constructor(
    private readonly pingMs = DEFAULT_PING_MS,
    private readonly interval: IntervalTimer = realInterval,
  ) {}

  get size(): number {
    return this.clients.size;
  }

  add(client: SseClient): () => void {
    this.clients.add(client);
    return () => {
      this.clients.delete(client);
    };
  }

  // Writes to one client only (used for the snapshot).
  sendTo(client: SseClient, event: string, data: unknown): void {
    this.write(client, formatSse(event, data));
  }

  broadcast(event: string, data: unknown): void {
    const message = formatSse(event, data);
    for (const client of [...this.clients]) this.write(client, message);
  }

  // A comment line keeps proxies from closing a quiet stream.
  ping(): void {
    for (const client of [...this.clients]) this.write(client, ": ping\n\n");
  }

  startPing(): void {
    if (this.pingHandle === undefined) this.pingHandle = this.interval.set(() => this.ping(), this.pingMs);
  }

  close(): void {
    if (this.pingHandle !== undefined) this.interval.clear(this.pingHandle);
    this.pingHandle = undefined;
    for (const client of [...this.clients]) {
      try {
        client.end();
      } catch {
        // already gone
      }
    }
    this.clients.clear();
  }

  private write(client: SseClient, chunk: string): void {
    try {
      client.write(chunk);
    } catch {
      this.clients.delete(client);
    }
  }
}

// Sends every finished tick to the open streams as a `frame` event.
export class BroadcastRecorder implements SimRecorder {
  constructor(private readonly hub: SseHub) {}

  onTick(record: TickRecord): void {
    this.hub.broadcast("frame", toFrame(record));
  }
}
