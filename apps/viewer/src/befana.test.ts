import { describe, expect, it } from "vitest";
import { BEFANA_EXIT, BEFANA_GOODBYE, BEFANA_LINES, BEFANA_LINE_SECONDS, BEFANA_SPOT, BEFANA_WALK_SECONDS, Befana, befanaLine, befanaSprite, befanaTarget, hitBefana, OPEN_ENDED, BEFANA_HANDOUT_SECONDS } from "./befana.js";
import { isSolid, TENT, TREE_BASE_Y } from "./layout.js";

const DURATION = 90;

describe("her place", () => {
  it("is in front of the tree, clear of every stall, the tent and the tree", () => {
    expect(isSolid(BEFANA_SPOT.x, BEFANA_SPOT.y)).toBe(false);
    expect(BEFANA_SPOT.y).toBeGreaterThan(TREE_BASE_Y);
    expect(BEFANA_SPOT.x > TENT.x + TENT.w).toBe(true);
  });
});

describe("her phases", () => {
  it("walks to her place, stays, then heads for the gate and is gone", () => {
    expect(befanaTarget(-1, DURATION)).toBeUndefined();
    expect(befanaTarget(0, DURATION)).toEqual(BEFANA_SPOT);
    expect(befanaTarget(DURATION - BEFANA_WALK_SECONDS - 1, DURATION)).toEqual(BEFANA_SPOT);
    expect(befanaTarget(DURATION - BEFANA_WALK_SECONDS, DURATION)).toEqual(BEFANA_EXIT);
    expect(befanaTarget(DURATION + 5, DURATION)).toBeUndefined();
  });
  it("calls only while she stands there, one line at a time, and the line is a function of the time", () => {
    expect(befanaLine(5, DURATION)).toBeUndefined();
    expect(befanaLine(BEFANA_WALK_SECONDS, DURATION)).toBe(BEFANA_LINES[0]);
    expect(befanaLine(BEFANA_WALK_SECONDS + BEFANA_LINE_SECONDS, DURATION)).toBe(BEFANA_LINES[1]);
    expect(befanaLine(40, DURATION)).toBe(befanaLine(40, DURATION));
    expect(befanaLine(DURATION - BEFANA_WALK_SECONDS, DURATION)).toBe(BEFANA_GOODBYE); // she says goodbye as she sets off
    expect(befanaLine(DURATION - BEFANA_WALK_SECONDS + 10, DURATION)).toBeUndefined();
  });
});

describe("the sprite", () => {
  it("uses her own sprites, and a townsfolk figure until she has them", () => {
    expect(befanaSprite("left", (n) => n === "befana_left" || n === "befana_front")).toBe("befana_left");
    expect(befanaSprite("call", (n) => n === "befana_front")).toBe("befana_front");
    expect(befanaSprite("call", () => false)).toBe("folk_12");
  });
});

describe("the figure over a visit", () => {
  const run = (seconds: number) => {
    const b = new Befana();
    b.sync({ id: "x", startTick: 100, endTick: 100 + DURATION }, 100, 1, 0);
    let figure;
    for (let t = 0; t < seconds; t += 0.25) figure = b.update(t, 0.25);
    return { b, figure };
  };
  it("is on the way after 5 seconds, standing calling after 40, and gone after the visit", () => {
    const early = run(5).figure!;
    expect(early.calling).toBe(false);
    expect(early.pose).not.toBe("call");
    expect(early.place.y).toBeGreaterThan(BEFANA_SPOT.y);
    const mid = run(40).figure!;
    expect(mid.calling).toBe(true);
    expect(mid.pose).toBe("call");
    expect(mid.line).toBeDefined();
    expect(Math.hypot(mid.place.x - BEFANA_SPOT.x, mid.place.y - BEFANA_SPOT.y)).toBeLessThan(0.6);
    const end = run(DURATION + 20);
    expect(end.figure).toBeUndefined();
    expect(end.b.running).toBe(false);
  });
  it("does not start without a visit, and a visit that is already running starts at its phase", () => {
    const b = new Befana();
    b.sync(undefined, 0, 1, 0);
    expect(b.update(1, 0.25)).toBeUndefined();
    b.sync({ id: "y", startTick: 0, endTick: DURATION }, 30, 1, 0); // opened 30 seconds into the visit: she walks in and is calling by 55
    let figure;
    for (let t = 0; t < 25; t += 0.25) figure = b.update(t, 0.25);
    expect(figure?.pose).toBe("call");
  });
});

describe("a visit with no end", () => {
  it("keeps her at her place, calling, for as long as the market has not opened", () => {
    const b = new Befana();
    b.sync({ id: "w", startTick: 0 }, 0, 1, 0);
    let figure;
    for (let t = 0; t < 2000; t += 0.5) figure = b.update(t, 0.5);
    expect(figure).toMatchObject({ pose: "call", calling: true });
    expect(figure?.line).toBeDefined();
    expect(figure?.handingOut).toBe(true);
    expect(befanaTarget(1e6, OPEN_ENDED)).toEqual(BEFANA_SPOT);
  });
  it("sets off with a goodbye when the end tick arrives, and is gone later", () => {
    const b = new Befana();
    b.sync({ id: "w", startTick: 0 }, 0, 1, 0);
    let t = 0;
    for (; t < 100; t += 0.25) b.update(t, 0.25);
    b.sync({ id: "w", startTick: 0, endTick: 115 }, 100, 1, t); // the market opened: 15 seconds to the end
    let said: string | undefined;
    let gone = false;
    for (let i = 0; i < 100; i++, t += 0.25) {
      const figure = b.update(t, 0.25);
      if (figure?.line === BEFANA_GOODBYE) said = figure.line;
      if (!figure) gone = true;
    }
    expect(said).toBe(BEFANA_GOODBYE);
    expect(gone).toBe(true);
  });
});

describe("handing out", () => {
  it("starts only after she has said all her calls, and not while she is walking out", () => {
    const run = (until: number) => {
      const b = new Befana();
      b.sync({ id: "h", startTick: 0 }, 0, 1, 0);
      let figure;
      for (let t = 0; t < until; t += 0.25) figure = b.update(t, 0.25);
      return figure;
    };
    expect(run(BEFANA_HANDOUT_SECONDS - 2)?.calling).toBe(true);
    expect(run(BEFANA_HANDOUT_SECONDS - 2)?.handingOut).toBe(false);
    expect(run(BEFANA_HANDOUT_SECONDS + 4)?.handingOut).toBe(true); // at 1 s a tick: tick 30
  });

  it("starts at tick 30 after she arrived, whatever the length of a tick, and never before she has walked in", () => {
    const at = (tickSeconds: number, seconds: number) => {
      const b = new Befana();
      b.sync({ id: "t", startTick: 0 }, 0, tickSeconds, 0);
      let figure;
      for (let t = 0; t <= seconds; t += 0.25) figure = b.update(t, 0.25);
      return figure;
    };
    expect(at(1, 29)?.handingOut).toBe(false);
    expect(at(1, 31)?.handingOut).toBe(true);
    expect(at(2, 55)?.handingOut).toBe(false); // 30 ticks of 2 s
    expect(at(2, 61)?.handingOut).toBe(true);
    expect(at(0.1, BEFANA_WALK_SECONDS - 1)?.handingOut).toBe(false); // fast ticks: she has not walked in yet
    expect(at(0.1, BEFANA_WALK_SECONDS + 1)?.handingOut).toBe(true);
  });
});

describe("clicking her", () => {
  it("hits her figure and a little around it, and nothing far away", () => {
    expect(hitBefana({ x: BEFANA_SPOT.x, y: BEFANA_SPOT.y - 10 }, BEFANA_SPOT)).toBe(true);
    expect(hitBefana({ x: BEFANA_SPOT.x + 8, y: BEFANA_SPOT.y - 20 }, BEFANA_SPOT)).toBe(true);
    expect(hitBefana({ x: BEFANA_SPOT.x + 20, y: BEFANA_SPOT.y - 10 }, BEFANA_SPOT)).toBe(false);
    expect(hitBefana({ x: BEFANA_SPOT.x, y: BEFANA_SPOT.y - 40 }, BEFANA_SPOT)).toBe(false);
    expect(hitBefana({ x: BEFANA_SPOT.x, y: BEFANA_SPOT.y + 10 }, BEFANA_SPOT)).toBe(false);
  });
});

describe("walking without flicker", () => {
  it("does not change her picture often while she walks in, even when the frame times jump about", () => {
    const b = new Befana();
    b.sync({ id: "f", startTick: 0 }, 0, 1, 0);
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    let t = 0;
    let last: string | undefined;
    let changes = 0;
    while (t < BEFANA_WALK_SECONDS) {
      const dt = 0.004 + rand() * 0.05; // frames from 20 to 250 per second
      t += dt;
      const figure = b.update(t, dt);
      if (figure && figure.pose !== last) {
        if (last !== undefined) changes++;
        last = figure.pose;
      }
    }
    expect(changes).toBeLessThanOrEqual(4);
  });
});
