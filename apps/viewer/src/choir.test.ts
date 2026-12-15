import { describe, expect, it } from "vitest";
import { CHOIR_EXIT, CHOIR_LEAVE_SECONDS, CHOIR_ROW, CHOIR_STAGGER, Choir, SINGERS, choirNotes, choirTarget, standingPose } from "./choir";
import { CHOIR_AUDIENCE, CHOIR_STANDOFF, CHOIR_ZONE, Crowd, IDLE_SPOTS, Walkers, isSolid } from "./layout";

const run = (choir: Choir, from: number, to: number, step = 0.1) => {
  let last = choir.update(from, 0);
  for (let t = from + step; t <= to + 1e-9; t += step) last = choir.update(t, step);
  return last;
};

describe("choirTarget", () => {
  it("lets the singers in one after the other, holds them in the row and lets them out in the same order", () => {
    expect(choirTarget(0, 0, 60)).toEqual(CHOIR_ROW[0]);
    expect(choirTarget(2, 0, 60)).toBeUndefined();
    expect(choirTarget(2, 2 * CHOIR_STAGGER, 60)).toEqual(CHOIR_ROW[2]);
    expect(choirTarget(3, 30, 60)).toEqual(CHOIR_ROW[3]);
    const out = 60 - CHOIR_LEAVE_SECONDS;
    expect(choirTarget(0, out, 60)).toEqual(CHOIR_EXIT);
    expect(choirTarget(3, out, 60)).toEqual(CHOIR_ROW[3]); // the last one is not yet leaving
    expect(choirTarget(0, 61, 60)).toBeUndefined();
  });

  it("keeps the row clear of stalls, the tent and the tree", () => {
    expect(CHOIR_ROW).toHaveLength(SINGERS);
    for (const p of CHOIR_ROW) expect(isSolid(p.x, p.y), `${p.x},${p.y}`).toBe(false);
  });
});

describe("standingPose", () => {
  it("swaps between the singing and the smiling face every 2 seconds, singers out of step", () => {
    expect(standingPose(0, 0)).toBe("front_sing");
    expect(standingPose(0, 2.1)).toBe("front_smile");
    expect(standingPose(0, 4.1)).toBe("front_sing");
    expect(standingPose(1, 1.4)).not.toBe(standingPose(0, 1.4));
  });
});

describe("choirNotes", () => {
  it("is the same for the same time, different a second later, and rises and fades", () => {
    const place = { x: 150, y: 119 };
    expect(choirNotes(1, place, 10)).toEqual(choirNotes(1, place, 10));
    expect(choirNotes(1, place, 10)).not.toEqual(choirNotes(1, place, 11));
    const notes = choirNotes(0, place, 20);
    expect(notes.length).toBeGreaterThan(0);
    for (const n of notes) {
      expect(n.y).toBeLessThan(place.y);
      expect(n.alpha).toBeGreaterThan(0);
      expect(n.alpha).toBeLessThanOrEqual(1);
      expect(n.sprite).toMatch(/^note_/);
    }
    // they stay within the rise above the singer, and the notes of one moment are at different heights
    for (const n of notes) expect(n.y).toBeGreaterThanOrEqual(place.y - 13 - 14);
    expect(new Set(notes.map((n) => Math.round(n.y))).size).toBeGreaterThan(1);
  });
});

describe("Choir", () => {
  it("is empty before it starts and after it has gone", () => {
    const choir = new Choir();
    expect(choir.update(0, 0.1)).toEqual([]);
    choir.start(100, 40);
    expect(choir.running).toBe(true);
    run(choir, 100, 160);
    expect(choir.update(160.1, 0.1)).toEqual([]);
    expect(choir.running).toBe(false);
  });

  it("walks the singers in through the gate to the row, where they stand and sing", () => {
    const choir = new Choir();
    choir.start(0, 80);
    const early = run(choir, 0, 1.2);
    expect(early.length).toBeGreaterThan(0);
    expect(early.every((f) => !f.singing)).toBe(true);
    const settled = run(choir, 3, 40);
    expect(settled).toHaveLength(SINGERS);
    for (const f of settled) {
      expect(f.singing).toBe(true);
      expect(f.pose).toMatch(/^front_/);
      expect(Math.hypot(f.place.x - CHOIR_ROW[f.index]!.x, f.place.y - CHOIR_ROW[f.index]!.y)).toBeLessThan(0.5);
      expect(isSolid(f.place.x, f.place.y)).toBe(false);
    }
  });

  it("waits until all four are in place, mouths closed, then starts singing together", () => {
    const choir = new Choir();
    choir.start(0, 120);
    let started: number | undefined;
    for (let t = 0.1; t < 20; t += 0.1) {
      const figures = choir.update(t, 0.1);
      const singing = figures.filter((f) => f.singing).length;
      if (started === undefined && singing > 0) started = t;
      // never one by one: either nobody sings or all four do
      expect([0, SINGERS]).toContain(singing);
      // nobody shows the singing face before they all sing, and one who stands and waits keeps its mouth closed
      if (singing === 0) for (const f of figures) expect(f.pose).not.toBe("front_sing");
      if (singing === 0 && t > 14) for (const f of figures) expect(f.pose).toBe("front_smile");
    }
    expect(started).toBeDefined();
    expect(started!).toBeGreaterThan(3 * CHOIR_STAGGER); // not before the last one has even come in
  });

  it("stops singing when the first one sets off to leave", () => {
    const choir = new Choir();
    choir.start(0, 60);
    run(choir, 0, 40);
    const before = choir.update(40.1, 0.1);
    expect(before.every((f) => f.singing)).toBe(true);
    const after = run(choir, 40.2, 49);
    expect(after.some((f) => f.singing)).toBe(false);
  });

  it("shows a side or back pose while walking, and never the singing front face before they sing", () => {
    const choir = new Choir();
    choir.start(0, 80);
    for (let t = 0.1; t < 9; t += 0.1) {
      for (const f of choir.update(t, 0.1)) if (!f.singing) expect(f.pose).toMatch(/^(back|right_sing|left_sing|front_smile)$/); // walking, or waiting with the mouth closed
    }
  });

  it("comes in at the bottom of the gate's opening and each singer is gone as it gets back there, so nobody piles up in the arch", () => {
    const choir = new Choir();
    choir.start(0, 60);
    const first = choir.update(0.1, 0.1);
    expect(first).toHaveLength(1);
    expect(Math.hypot(first[0]!.place.x - CHOIR_EXIT.x, first[0]!.place.y - CHOIR_EXIT.y)).toBeLessThan(2); // starts at the gate
    run(choir, 0.1, 40);
    let most = 0;
    for (let t = 40.1; t < 58; t += 0.1) {
      const figures = choir.update(t, 0.1);
      most = Math.max(most, figures.length);
      for (const f of figures) expect(Math.hypot(f.place.x - CHOIR_EXIT.x, f.place.y - CHOIR_EXIT.y), `singer ${f.index} waits at the gate`).toBeGreaterThan(1);
    }
    expect(most).toBeGreaterThan(0);
    expect(choir.update(58.1, 0.1)).toEqual([]); // all gone before the end
    expect(choir.running).toBe(false);
  });

  it("walks them out again at the end", () => {
    const choir = new Choir();
    choir.start(0, 60);
    run(choir, 0, 40);
    const leaving = run(choir, 40, 52);
    expect(leaving.some((f) => !f.singing)).toBe(true);
    expect(leaving.some((f) => f.place.y > 125)).toBe(true); // heading down to the gate
  });
});

describe("round the singers", () => {
  const inZone = (p: { x: number; y: number }) => p.x >= CHOIR_ZONE.x && p.x <= CHOIR_ZONE.x + CHOIR_ZONE.w && p.y >= CHOIR_ZONE.y && p.y <= CHOIR_ZONE.y + CHOIR_ZONE.h;

  it("keeps the audience's places and the singers' row apart: the row is in the zone, the audience is outside it and on open ground", () => {
    for (const p of CHOIR_ROW) expect(inZone(p)).toBe(true);
    for (const p of CHOIR_AUDIENCE) {
      expect(inZone(p), `${p.x},${p.y}`).toBe(false);
      expect(isSolid(p.x, p.y), `${p.x},${p.y}`).toBe(false);
    }
  });

  it("gathers the first visitors at the audience's places and keeps everybody out of the zone", () => {
    const crowd = new Crowd();
    let places = crowd.update(12, 0, 0.1);
    for (let t = 0; t < 200; t += 0.1) places = crowd.update(12, 100 + t, 0.1, CHOIR_AUDIENCE);
    CHOIR_AUDIENCE.forEach((spot, i) => expect(Math.hypot(places[i]!.x - spot.x, places[i]!.y - spot.y), `visitor ${i}`).toBeLessThan(1));
    for (const p of places) expect(inZone(p), `${p.x},${p.y}`).toBe(false);
  });

  it("walkers that keep clear never step into the zone, and a walker already inside walks out", () => {
    const walkers = new Walkers(14, (target) => ({ ...target }));
    walkers.update(new Map([["a", { x: 160, y: 118 }]]), 0.1); // stands in the zone
    walkers.setClear(true);
    let at = { x: 160, y: 118 };
    for (let t = 0; t < 400; t++) {
      at = walkers.update(new Map([["a", { x: 160, y: 118 }]]), 0.1).get("a")!; // wants to stay right in the row
      if (t > 150) expect(inZone(at), `${at.x},${at.y}`).toBe(false);
    }
  });

  it("keeps elves that wait for work well away from the singers", () => {
    const walkers = new Walkers();
    walkers.setClear(true, CHOIR_STANDOFF);
    const targets = new Map(IDLE_SPOTS.map((p, i) => [String(i), p]));
    let places = new Map<string, { x: number; y: number }>();
    for (let t = 0; t < 900; t++) places = walkers.update(targets, 0.1);
    const near = (p: { x: number; y: number }) => p.x >= CHOIR_ZONE.x - CHOIR_STANDOFF + 1 && p.x <= CHOIR_ZONE.x + CHOIR_ZONE.w + CHOIR_STANDOFF - 1 && p.y >= CHOIR_ZONE.y - CHOIR_STANDOFF + 1 && p.y <= CHOIR_ZONE.y + CHOIR_ZONE.h + CHOIR_STANDOFF - 1;
    for (const [id, p] of places) expect(near(p), `elf ${id} at ${p.x.toFixed(1)},${p.y.toFixed(1)}`).toBe(false);
  });

  it("goes back to wandering when the audience is no longer given", () => {
    const crowd = new Crowd();
    for (let t = 0; t < 100; t += 0.1) crowd.update(6, 0, 0.1, CHOIR_AUDIENCE);
    let places = crowd.update(6, 500, 0.1);
    for (let t = 0; t < 600; t += 0.1) places = crowd.update(6, 500 + t, 0.1);
    expect(places.some((p, i) => Math.hypot(p.x - CHOIR_AUDIENCE[i]!.x, p.y - CHOIR_AUDIENCE[i]!.y) > 5)).toBe(true);
  });
});

describe("Choir.sync: following the frames", () => {
  const frame = { id: "c1", startTick: 100, endTick: 140 };

  it("starts a choir when a frame shows a new one, and never twice for the same id", () => {
    const choir = new Choir();
    choir.sync(undefined, 99, 1, 0);
    expect(choir.running).toBe(false);
    choir.sync(frame, 100, 1, 10);
    expect(choir.running).toBe(true);
    // the same choir again later: no restart (the singers are not put back at the gate)
    choir.update(10, 0);
    const mid = choir.update(30, 0.1);
    choir.sync(frame, 120, 1, 30);
    expect(choir.update(30.1, 0.1).length).toBe(mid.length);
  });

  it("starts at the phase the ticks say when a viewer opens in the middle of a song", () => {
    const choir = new Choir();
    choir.sync(frame, 120, 1, 50); // 20 seconds in
    const figures = choir.update(50, 0.1);
    expect(figures.length).toBeGreaterThan(0);
  });

  it("scales the duration by the length of a tick, and never makes it shorter than the singers need", () => {
    const choir = new Choir();
    choir.sync(frame, 100, 2, 0); // 40 ticks of two seconds: 80 seconds
    for (let t = 0.1; t < 70; t += 0.1) choir.update(t, 0.1);
    expect(choir.running).toBe(true);
    for (let t = 70; t < 110; t += 0.1) choir.update(t, 0.1);
    expect(choir.running).toBe(false);
    const fast = new Choir();
    fast.sync(frame, 100, 0.5, 0); // 40 ticks of half a second would be 20 seconds: the minimum holds
    for (let t = 0.1; t < 30; t += 0.1) fast.update(t, 0.1);
    expect(fast.running).toBe(true);
  });

  it("keeps the choir that is out when a frame shows none", () => {
    const choir = new Choir();
    choir.sync(frame, 100, 1, 0);
    choir.update(0, 0);
    choir.sync(undefined, 141, 1, 5);
    expect(choir.running).toBe(true);
  });
});

describe("a choir of a fast sim", () => {
  it("still walks in, sings and walks out when its ticks are short (the choir lasts fewer seconds than the walking takes)", () => {
    for (const tickSeconds of [1, 0.25, 0.1]) {
      const c = new Choir();
      let t = 0;
      let sang = false;
      c.sync({ id: "a", startTick: 10, endTick: 50 }, 10, tickSeconds, t);
      for (let i = 0; i < 60 * 60; i++) {
        t += 1 / 60;
        if (c.update(t, 1 / 60).some((f) => f.singing)) sang = true;
      }
      expect(sang).toBe(true);
      expect(c.running).toBe(false); // and gone again
    }
  });
});
