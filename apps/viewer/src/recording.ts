// The part of a recording file the viewer reads. It is declared here, not
// imported from the sim, so the viewer's build carries no sim code; a test
// checks that the sim's real Recording fits these types.
export type ViewState = {
  visitors: number;
  service?: number; // how well the market is serving, 0 to 1
  tree?: { commits: Record<string, Record<string, number>>; ornaments: string[] }; // missing in days recorded before trees were kept
  stripes?: { foundBy: string; tick: number }; // who found the man in the striped hat; missing when he has not been found (and in older days)
  befana?: { id: string; startTick: number; endTick?: number }; // La Befana's visit; missing when she is not there (and in older days); no endTick while she waits for the market to open
  market?: { open: boolean; started?: boolean }; // whether the market is open and its first stall released; missing in days that did not wait
  choir?: { id: string; startTick: number; endTick: number }; // the choir singing now; missing when none (and in older days)
  Stalls: {
    id: string;
    type: string;
    stock: number;
    maxStock: number;
    modifiers?: { factor: number; expiresAtTick: number; reason?: string }[];
  }[];
  Workers: { id: string; releasing?: boolean; treatUntilTick?: number; level?: number; coins?: number; wears?: string[]; hints?: number; bought?: Record<string, number>; sluggishUntilTick?: number; preferences?: { order?: string[] } }[];
  SimTasks: { id: string; type: string; stallId?: string; problem?: string; assignee?: string }[];
};

export type ViewEvent = {
  id: string;
  type: string;
  delta?: number;
  workerId?: string;
  stallId?: string;
  stock?: number;
  reason?: string;
  kind?: string;
  level?: number;
  itemId?: string;
};

export type ViewFrame = {
  tick: number;
  state: ViewState;
  events: ViewEvent[];
};

export type ViewRecording = {
  schemaVersion: number;
  seed: number;
  initialState: ViewState;
  // The tick the first position stands for; 0 for a recording, the snapshot's tick for a live feed.
  startTick?: number;
  frames: ViewFrame[];
};

export const SUPPORTED_VERSIONS: readonly number[] = [1];

export type ParseResult =
  | { ok: true; recording: ViewRecording }
  | { ok: false; error: string };

const fail = (error: string): ParseResult => ({ ok: false, error });

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function stateProblem(state: unknown): string | undefined {
  if (!isObject(state)) return "is not an object";
  if (typeof state.visitors !== "number") return "has no visitors number";
  for (const key of ["Stalls", "Workers", "SimTasks"]) {
    if (!Array.isArray(state[key])) return `has no ${key} list`;
  }
  return undefined;
}

// Checks what the viewer reads: the version first, then the fields.
export function parseRecording(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return fail("The file is not valid JSON.");
  }
  if (!isObject(data)) return fail("The file is not a recording: expected a JSON object.");

  if (typeof data.schemaVersion !== "number") return fail("The file has no schemaVersion.");
  if (!SUPPORTED_VERSIONS.includes(data.schemaVersion)) {
    return fail(
      `Unsupported schemaVersion ${data.schemaVersion}; supported: ${SUPPORTED_VERSIONS.join(", ")}.`,
    );
  }
  if (typeof data.seed !== "number") return fail("The file has no seed.");

  const initial = stateProblem(data.initialState);
  if (initial) return fail(`initialState ${initial}.`);
  if (!Array.isArray(data.frames)) return fail("The file has no frames list.");

  for (const [i, frame] of data.frames.entries()) {
    if (!isObject(frame) || typeof frame.tick !== "number") return fail(`Frame ${i} has no tick number.`);
    const problem = stateProblem(frame.state);
    if (problem) return fail(`Frame ${i} state ${problem}.`);
    if (!Array.isArray(frame.events)) return fail(`Frame ${i} has no events list.`);
  }

  return { ok: true, recording: data as unknown as ViewRecording };
}
