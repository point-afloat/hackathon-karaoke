import type { SimState } from "../types/simstate";
import type { Frame } from "./Frame";
import type { Recording } from "./Recording";
import type { RunMeta } from "./SimRecorder";

// The file is one JSON object per line: a header, then one frame per tick.
export function serializeHeader(meta: RunMeta, initialState: SimState): string {
  return JSON.stringify({
    kind: "header",
    schemaVersion: meta.schemaVersion,
    seed: meta.seed,
    initialState,
  });
}

export function serializeFrame(frame: Frame): string {
  return JSON.stringify({ kind: "frame", ...frame });
}

// Reads the text of a lines file into the same shape the one-shot JSON file has,
// and says how many characters of the text form the accepted lines. A last line
// that does not parse is a write the process died in the middle of, and is
// ignored; a bad line anywhere else, or a missing header, is an error.
export function parseJsonLinesPrefix(text: string): { recording: Recording; validLength: number } {
  const entries: { line: string; end: number }[] = [];
  let pos = 0;
  while (pos < text.length) {
    const newline = text.indexOf("\n", pos);
    const lineEnd = newline === -1 ? text.length : newline;
    const next = newline === -1 ? text.length : newline + 1;
    const line = text.slice(pos, lineEnd);
    if (line.trim() !== "") entries.push({ line, end: next });
    pos = next;
  }
  if (entries.length === 0) throw new Error("The lines file is empty: no header.");

  const parsed: Record<string, unknown>[] = [];
  let validLength = 0;
  for (const [i, entry] of entries.entries()) {
    try {
      parsed.push(JSON.parse(entry.line) as Record<string, unknown>);
      validLength = entry.end;
    } catch {
      if (i === entries.length - 1 && i > 0) break; // half-written last line
      throw new Error(`Line ${i + 1} of the lines file is not valid JSON.`);
    }
  }

  const [header, ...rest] = parsed;
  if (!header || header.kind !== "header") throw new Error("The lines file does not start with a header.");

  const frames: Frame[] = [];
  for (const [i, line] of rest.entries()) {
    if (line.kind !== "frame") throw new Error(`Line ${i + 2} of the lines file is not a frame.`);
    const { kind: _kind, ...frame } = line;
    frames.push(frame as unknown as Frame);
  }

  return {
    recording: {
      schemaVersion: header.schemaVersion as number,
      seed: header.seed as number,
      initialState: header.initialState as SimState,
      frames,
    },
    validLength,
  };
}

export function parseJsonLines(text: string): Recording {
  return parseJsonLinesPrefix(text).recording;
}
