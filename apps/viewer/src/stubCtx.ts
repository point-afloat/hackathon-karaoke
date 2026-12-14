// A stand-in for a canvas context that records what is drawn, for tests.
export type Call = { op: string; args: unknown[]; style: unknown };
export type StubCtx = CanvasRenderingContext2D & { calls: Call[] };

export function stubCtx(): StubCtx {
  const calls: Call[] = [];
  let fillStyle: unknown = "";
  const proxy = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "calls") return calls;
        if (prop === "fillStyle") return fillStyle;
        return (...args: unknown[]) => {
          calls.push({ op: String(prop), args, style: fillStyle });
        };
      },
      set(_target, prop, value) {
        if (prop === "fillStyle") fillStyle = value;
        return true;
      },
    },
  );
  return proxy as unknown as StubCtx;
}
