import { runLive } from "./live/runLive";
import { ConsoleMonitor } from "./monitoring/ConsoleMonitor";
import { JsonLinesRecorder } from "./recording/JsonLinesRecorder";

// Runs the market in real time until interrupted. SEED and TICK_MS come from the
// environment; the day is appended to out/day.jsonl as it happens.
const SEED = Number(process.env.SEED ?? 1729);
const TICK_MS = Number(process.env.TICK_MS ?? 1000);
const FILE = "out/day.jsonl";

const run = runLive({
  seed: SEED,
  tickIntervalMs: TICK_MS,
  recorders: [new ConsoleMonitor(), new JsonLinesRecorder(FILE)],
});

console.log(`Market running: seed ${SEED}, one tick per ${TICK_MS} ms, recording to ${FILE}. Ctrl+C to stop.`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    run.stop();
    console.log(`Stopped after tick ${run.tick()}.`);
    process.exit(0);
  });
}
