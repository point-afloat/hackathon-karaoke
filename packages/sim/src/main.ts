import { randomUUID } from "node:crypto";
import type { SimInput } from "./input/SimInput";
import { createInitialState } from "./loop";
import { ConsoleMonitor } from "./monitoring/ConsoleMonitor";
import { JsonFileRecorder } from "./recording/JsonFileRecorder";
import { MemoryRecorder } from "./recording/MemoryRecorder";
import { runSim } from "./recording/runSim";

const SEED = 1729;
const RECORDING_PATH = "out/run.json";
const TICKS = 20;

// A short script in place of a real input source: a second worker joins at
// tick 5 and the first one (the one the sim starts with) is released at tick 12.
const firstWorker = createInitialState(SEED).Workers[0]!.id;
const secondWorker = randomUUID();
const script = new Map<number, SimInput[]>([
  [5, [{ type: "worker_join", workerId: secondWorker }]],
  [12, [{ type: "worker_release", workerId: firstWorker }]],
]);

const memory = new MemoryRecorder();
const finalState = runSim({
  seed: SEED,
  ticks: TICKS,
  recorders: [memory, new ConsoleMonitor(), new JsonFileRecorder(RECORDING_PATH)],
  inputs: (tick) => script.get(tick) ?? [],
});

const eventCount = memory.frames.reduce((sum, f) => sum + f.events.length, 0);
console.log(
  `Recorded ${memory.frames.length} frames, ${eventCount} events, final visitors ${finalState.visitors}`,
);
console.log(`Recording written to ${RECORDING_PATH}`);
