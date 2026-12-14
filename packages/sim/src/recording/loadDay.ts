import { readFileSync } from "node:fs";
import { parseJsonLinesPrefix } from "./JsonLines";
import type { Recording } from "./Recording";

export type LoadedDay = {
  recording: Recording;
  // Length in bytes of the part of the file made of accepted lines.
  validBytes: number;
  // Whether that part ends with a newline (a crash can leave a whole last line without one).
  terminated: boolean;
};

// Reads a day file. Gives nothing when the file is missing, empty, does not start
// with a header, or has a bad line that is not the last: such a file cannot be
// continued, and is left for the caller to deal with.
export function loadDay(path: string): LoadedDay | undefined {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  try {
    const { recording, validLength } = parseJsonLinesPrefix(text);
    const valid = text.slice(0, validLength);
    return { recording, validBytes: Buffer.byteLength(valid), terminated: valid.endsWith("\n") };
  } catch {
    return undefined;
  }
}
