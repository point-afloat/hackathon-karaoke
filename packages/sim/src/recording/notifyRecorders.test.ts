import { describe, expect, it } from "vitest";
import { notifyRecorders } from "./notifyRecorders";
import type { SimRecorder } from "./SimRecorder";

describe("notifyRecorders", () => {
  it("reports a throwing recorder with its index and hook, and still calls the others", () => {
    const calls: string[] = [];
    const errors: { recorderIndex: number; hook: string }[] = [];
    const recorders: SimRecorder[] = [
      { onEnd: () => calls.push("a") },
      {
        onEnd: () => {
          throw new Error("boom");
        },
      },
      { onEnd: () => calls.push("c") },
    ];
    notifyRecorders(recorders, (_e, info) => errors.push(info), "onEnd", (r) => r.onEnd?.());
    expect(calls).toEqual(["a", "c"]);
    expect(errors).toEqual([{ recorderIndex: 1, hook: "onEnd" }]);
  });

  it("does not stop when the error handler itself throws", () => {
    const calls: string[] = [];
    const recorders: SimRecorder[] = [
      {
        onEnd: () => {
          throw new Error("boom");
        },
      },
      { onEnd: () => calls.push("second") },
    ];
    expect(() =>
      notifyRecorders(
        recorders,
        () => {
          throw new Error("handler broke");
        },
        "onEnd",
        (r) => r.onEnd?.(),
      ),
    ).not.toThrow();
    expect(calls).toEqual(["second"]);
  });

  it("skips hooks a recorder does not implement", () => {
    expect(() => notifyRecorders([{}], () => {}, "onTick", (r) => r.onEnd?.())).not.toThrow();
  });
});
