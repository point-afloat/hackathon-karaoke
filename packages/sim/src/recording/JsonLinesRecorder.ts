import { appendFileSync, mkdirSync, truncateSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { SimState } from "../types/simstate";
import type { TickRecord } from "../types/TickRecord";
import { toFrame } from "./Frame";
import { serializeFrame, serializeHeader } from "./JsonLines";
import { loadDay } from "./loadDay";
import type { RunMeta, SimRecorder } from "./SimRecorder";

export type JsonLinesOptions = {
  // Continue the file if it holds a valid day: keep its header and frames, drop a
  // half-written last line, and append. A missing or unusable file starts anew.
  continue?: boolean;
};

// Appends the run to a file as it happens: a header line when the run starts,
// then one line per finished tick. A crash loses at most the line being written.
// Writes are synchronous: they are tiny and keep the order. A write error is
// thrown out of the hook, where the runner reports it and carries on; if the
// header could not be written, the next hook writes it before anything else.
export class JsonLinesRecorder implements SimRecorder {
  private header: string | undefined;
  private headerWritten = false;

  constructor(
    private readonly path: string,
    private readonly options: JsonLinesOptions = {},
  ) {}

  onStart(meta: RunMeta, initialState: SimState): void {
    this.header = serializeHeader(meta, initialState);
    this.headerWritten = false;
    this.ensureHeader();
  }

  onTick(record: TickRecord): void {
    this.ensureHeader();
    appendFileSync(this.path, serializeFrame(toFrame(record)) + "\n");
  }

  private ensureHeader(): void {
    if (this.headerWritten) return;
    if (this.header === undefined) throw new Error("JsonLinesRecorder: the run never started");

    if (this.options.continue) {
      // Retried like the header write: a read error here throws before anything is
      // replaced, so a failing disk can never turn a continue into an overwrite.
      const day = loadDay(this.path);
      if (day) {
        truncateSync(this.path, day.validBytes); // only bytes no reader accepts
        if (!day.terminated) appendFileSync(this.path, "\n");
        this.headerWritten = true;
        return;
      }
    }

    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, this.header + "\n"); // replaces an existing file
    this.headerWritten = true;
  }
}
