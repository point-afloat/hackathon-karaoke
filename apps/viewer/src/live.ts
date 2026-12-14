import type { Clock } from "./clock.js";
import type { ViewFrame, ViewRecording, ViewState } from "./recording.js";

export type Snapshot = { tick: number; state: ViewState; clock?: Clock | undefined; debug?: boolean };

// What the viewer has received from a live run. The snapshot state is position 0
// (the viewer joined here); every frame after it is the next position. While
// following, the position tracks the newest frame. Moving the scrubber back
// stops following until the user asks to follow again.
export class LiveFeed {
  recording: ViewRecording = { schemaVersion: 1, seed: 0, initialState: emptyState(), frames: [] };
  position = 0;
  following = true;
  lost = false;
  clock: Clock | undefined = undefined;
  // The server is in local test mode (it takes debug actions).
  debug = false;

  // A snapshot starts a new feed: on connect, and again after a reconnect.
  start(snapshot: Snapshot): void {
    this.recording = {
      schemaVersion: 1,
      seed: 0,
      initialState: snapshot.state,
      startTick: snapshot.tick,
      frames: [],
    };
    this.position = 0;
    this.following = true;
    this.lost = false;
    this.clock = snapshot.clock;
    this.debug = snapshot.debug === true;
  }

  addFrame(frame: ViewFrame): void {
    this.recording.frames.push(frame);
    if (this.following) this.position = this.last;
  }

  get last(): number {
    return this.recording.frames.length;
  }

  // The scrubber: anywhere before the newest frame stops following.
  seek(position: number): void {
    this.position = Math.min(Math.max(position, 0), this.last);
    this.following = this.position === this.last;
  }

  follow(): void {
    this.following = true;
    this.position = this.last;
  }

  connectionLost(): void {
    this.lost = true;
  }

  connectionRestored(): void {
    this.lost = false;
  }
}

function emptyState(): ViewState {
  return { visitors: 0, Stalls: [], Workers: [], SimTasks: [] };
}
