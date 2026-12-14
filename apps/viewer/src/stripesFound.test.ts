import { describe, expect, it } from "vitest";
import { CIRCLE, CLICK_MARGIN, EFFECT_SECONDS, FoundStripes, HOP_SECONDS, STRIPES_SIZE, circlePixels, hitStripes, hopOffset, sparkles } from "./stripesFound.js";

const place = { x: 100, y: 110 };

describe("the click on him", () => {
  it("hits his figure and a margin of 3 pixels around it, and nothing further away", () => {
    expect(hitStripes({ x: 100, y: 100 }, place)).toBe(true);
    expect(hitStripes({ x: 100 + STRIPES_SIZE.halfWidth + CLICK_MARGIN, y: 100 }, place)).toBe(true);
    expect(hitStripes({ x: 100 + STRIPES_SIZE.halfWidth + CLICK_MARGIN + 1, y: 100 }, place)).toBe(false);
    expect(hitStripes({ x: 100, y: 110 - STRIPES_SIZE.height - CLICK_MARGIN - 1 }, place)).toBe(false);
    expect(hitStripes({ x: 100, y: 110 + CLICK_MARGIN + 1 }, place)).toBe(false);
  });
});

describe("the effect", () => {
  it("hops in the first seconds and is still after that", () => {
    expect(hopOffset(0)).toBe(0);
    expect([0.15, 0.3, 0.45].some((t) => hopOffset(t) > 0)).toBe(true);
    expect(hopOffset(HOP_SECONDS)).toBe(0);
    expect(hopOffset(3)).toBe(0);
  });
  it("draws the circle round him over the pen's time, and keeps it", () => {
    expect(circlePixels(0.05, place).length).toBeLessThan(circlePixels(0.4, place).length);
    expect(circlePixels(CIRCLE.draw, place).length).toBe(circlePixels(3, place).length);
    const all = circlePixels(1, place);
    expect(Math.max(...all.map((p) => p.x)) - Math.min(...all.map((p) => p.x))).toBeGreaterThanOrEqual(CIRCLE.rx * 2 - 2);
    expect(circlePixels(-1, place)).toEqual([]);
  });
  it("sends out sparkles that fade and are gone after a short while", () => {
    expect(sparkles(0.2, place)).toHaveLength(8);
    expect(sparkles(2.2, place)[0]!.alpha).toBeLessThan(1);
    expect(sparkles(2.5, place)).toEqual([]);
  });
  it("is a pure function of the clock", () => {
    expect(circlePixels(0.3, place)).toEqual(circlePixels(0.3, place));
    expect(sparkles(0.7, place)).toEqual(sparkles(0.7, place));
  });
});

describe("the found man over time", () => {
  const found = { foundBy: "elf", tick: 50 };
  const run = (seconds: number, startAt = 50) => {
    const f = new FoundStripes();
    f.sync(found, startAt, 1, 0, place);
    let figure;
    for (let t = 0; t <= seconds; t += 0.25) figure = f.update(t, 0.25);
    return { f, figure };
  };
  it("stands at his place with the effect for about 4 seconds", () => {
    const { figure } = run(2);
    expect(figure).toMatchObject({ place, effect: true });
    expect(run(3.75).figure?.effect).toBe(true);
  });
  it("then walks to the gate and is gone", () => {
    const walking = run(EFFECT_SECONDS + 1).figure!;
    expect(walking.effect).toBe(false);
    expect(walking.place.y).toBeGreaterThan(place.y);
    const end = run(EFFECT_SECONDS + 30);
    expect(end.figure).toBeUndefined();
    expect(end.f.running).toBe(false);
  });
  it("shows nothing to a viewer that opens long after the find, or has no place for him", () => {
    expect(run(2, 50 + EFFECT_SECONDS + 1).figure).toBeUndefined();
    const none = new FoundStripes();
    none.sync(found, 50, 1, 0, undefined);
    expect(none.update(1, 0.25)).toBeUndefined();
    const unfound = new FoundStripes();
    unfound.sync(undefined, 50, 1, 0, place);
    expect(unfound.update(1, 0.25)).toBeUndefined();
  });
  it("starts in the middle of the effect when the frame is a little after the find, and only once per find", () => {
    const f = new FoundStripes();
    f.sync(found, 52, 1, 10, place);
    expect(f.update(10, 0.25)?.t).toBeCloseTo(2);
    f.sync(found, 53, 1, 11, place);
    expect(f.update(11, 0.25)?.t).toBeCloseTo(3);
  });
});
