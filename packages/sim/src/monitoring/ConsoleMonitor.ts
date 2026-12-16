import type { SimRecorder } from "../recording/SimRecorder";
import type { TickRecord } from "../types/TickRecord";
import { formatTick } from "./formatTick";

// Prints a readable summary of every tick. Only reads the record.
export class ConsoleMonitor implements SimRecorder {
  private readonly write: (line: string) => void;

  // `write` receives one line at a time. It defaults to the console, looked up
  // at the moment of printing so a spy or redirect set later is respected.
  constructor(write?: (line: string) => void) {
    this.write = write ?? ((line) => console.log(line));
  }

  onTick(record: TickRecord): void {
    for (const line of formatTick(record)) {
      this.write(line);
    }
  }
}
