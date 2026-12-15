import { afterEach, describe, expect, it, vi } from "vitest";
import { startTestMarket } from "./testHelpers";

// These tests are about the scheduled choir, so the sim's own random choir (a few an hour) is left out.
vi.mock("../../../packages/sim/src/systems/events/EventProducers/CozyProducers", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../../packages/sim/src/systems/events/EventProducers/CozyProducers")>();
  return { ...original, ChoirProducer: class { produceEvent(): never[] { return []; } } };
});

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
afterEach(async () => {
  await started?.market.close();
  started = undefined;
});


// the choir is set in the state while it sings
const singing = (s: Started) => s.market.run.state().choir;

describe("the scheduled choir", () => {
  it("makes no choir by itself when it is not configured", async () => {
    started = await startTestMarket();
    started.time.advance(3 * 3_600_000);
    expect(singing(started)).toBeUndefined();
  });

  it("starts a choir every N minutes of real time, the first one N minutes after the start", async () => {
    started = await startTestMarket({ choirEveryMinutes: 60 });
    started.time.advance(59 * 60_000);
    expect(started.market.run.state().choir).toBeUndefined();
    started.time.advance(61_000);
    const first = singing(started);
    expect(first).toBeDefined();
    // it ends after 35 to 50 ticks (a tick is a second here), and the next one comes an hour after the first
    started.time.advance(51_000);
    expect(singing(started)).toBeUndefined();
    started.time.advance(58 * 60_000);
    expect(singing(started)).toBeUndefined();
    started.time.advance(70_000); // the second is due 3600 s after the first timer, and has just begun
    expect(singing(started)).toBeDefined();
    expect(singing(started)!.id).not.toBe(first!.id);
  });

  it("does not double a choir that is still singing, and stops when the server closes", async () => {
    started = await startTestMarket({ choirEveryMinutes: 0.5 }); // every 30 seconds, shorter than a choir
    started.time.advance(31_000);
    const first = singing(started)!;
    started.time.advance(30_000); // the next one is due while the first still sings or has just ended
    const now = singing(started);
    if (now && now.startTick < first.endTick) expect(now.id).toBe(first.id);
    await started.market.close();
    expect(started.time.pending()).toBe(0);
    started = undefined;
  });
});
