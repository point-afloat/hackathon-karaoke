import { fakeTime } from "../../../packages/sim/src/live/fakeTime";
import { createMarketServer, type MarketServerOptions } from "./server";

// A market on an ephemeral port with a hand-driven clock.
export async function startTestMarket(options: Partial<MarketServerOptions> = {}) {
  const time = fakeTime();
  const market = createMarketServer({
    seed: 1729,
    token: "secret",
    port: 0,
    timer: time.timer,
    now: time.now,
    pingMs: 3_600_000,
    ...options,
  });
  const url = await market.listen();
  return { market, time, url };
}

export type SseEvent = { event: string; data: any };

// Reads events from an SSE response one at a time.
export function sseReader(response: Response) {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  return {
    async next(timeoutMs = 2000): Promise<SseEvent> {
      const deadline = Date.now() + timeoutMs;
      for (;;) {
        const end = buffer.indexOf("\n\n");
        if (end >= 0) {
          const block = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          if (block.startsWith(":")) continue; // a ping comment
          const event = /^event: (.*)$/m.exec(block)![1]!;
          const data = JSON.parse(/^data: (.*)$/m.exec(block)![1]!);
          return { event, data };
        }
        const left = deadline - Date.now();
        if (left <= 0) throw new Error("timed out waiting for an event");
        const chunk = await Promise.race([
          reader.read(),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timed out waiting for an event")), left)),
        ]);
        if (chunk.done) throw new Error("stream ended");
        buffer += decoder.decode(chunk.value, { stream: true });
      }
    },
  };
}

export async function waitFor(check: () => boolean, timeoutMs = 1000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error("condition not met in time");
    await new Promise((r) => setTimeout(r, 5));
  }
}
