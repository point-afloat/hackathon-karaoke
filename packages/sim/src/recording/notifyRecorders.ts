import type { SimRecorder } from "./SimRecorder";

export type RecorderHook = "onStart" | "onTick" | "onEnd";

export type RecorderErrorHandler = (
  error: unknown,
  info: { recorderIndex: number; hook: RecorderHook },
) => void;

export const logRecorderError: RecorderErrorHandler = (error, { recorderIndex, hook }) => {
  console.error(`Recorder ${recorderIndex} failed in ${hook}:`, error);
};

// Calls one hook on every recorder. A recorder that throws is reported through
// the handler and skipped for that call; the others still get the call, and a
// handler that throws does not stop anything either.
export function notifyRecorders(
  recorders: SimRecorder[],
  onRecorderError: RecorderErrorHandler,
  hook: RecorderHook,
  call: (recorder: SimRecorder) => void,
): void {
  recorders.forEach((recorder, recorderIndex) => {
    try {
      call(recorder);
    } catch (error) {
      try {
        onRecorderError(error, { recorderIndex, hook });
      } catch {
        // a broken error handler must not stop the run either
      }
    }
  });
}
