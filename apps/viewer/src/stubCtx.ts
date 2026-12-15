// A stand-in for a canvas context that records what is drawn, for tests.
export type Call = { op: string; args: unknown[]; style: unknown };
export type StubCtx = CanvasRenderingContext2D & { calls: Call[]; alphaLog: number[] }; // alphaLog: every value given to globalAlpha

export function stubCtx(): StubCtx {
  const calls: Call[] = [];
  let fillStyle: unknown = "";
  let globalAlpha = 1;
  const alphaLog: number[] = [];
  const proxy = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "calls") return calls;
        if (prop === "alphaLog") return alphaLog;
        if (prop === "globalAlpha") return globalAlpha;
        if (prop === "fillStyle") return fillStyle;
        return (...args: unknown[]) => {
          calls.push({ op: String(prop), args, style: fillStyle });
        };
      },
      set(_target, prop, value) {
        if (prop === "fillStyle") fillStyle = value;
        if (prop === "globalAlpha") {
          globalAlpha = value as number;
          alphaLog.push(globalAlpha);
        }
        return true;
      },
    },
  );
  return proxy as unknown as StubCtx;
}
