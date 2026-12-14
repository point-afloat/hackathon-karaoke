import { describe, expect, it } from "vitest";
import { drawSprite, loadAtlas, parseAtlas } from "./sprites";
import { stubCtx } from "./stubCtx";

const image = {} as CanvasImageSource;
const good = { x: 10, y: 20, w: 120, h: 90, dw: 40, dh: 30 };

describe("parseAtlas", () => {
  it("reads the scale and the frames", () => {
    const atlas = parseAtlas(image, { scale: 3, frames: { tree: good } })!;
    expect(atlas.scale).toBe(3);
    expect(atlas.frames.get("tree")).toEqual(good);
  });
  it("leaves a bad frame out and keeps the others", () => {
    const atlas = parseAtlas(image, { scale: 3, frames: { tree: good, broken: { x: 1, y: 2, w: 3, h: 4, dw: 1 }, zero: { ...good, w: 0 }, text: { ...good, x: "1" }, nothing: null } })!;
    expect([...atlas.frames.keys()]).toEqual(["tree"]);
  });
  it.each([
    ["not an object", 5],
    ["no scale", { frames: {} }],
    ["a zero scale", { scale: 0, frames: {} }],
    ["frames as a list", { scale: 3, frames: [good] }],
    ["no frames", { scale: 3 }],
    ["null", null],
  ])("refuses %s", (_name, description) => {
    expect(parseAtlas(image, description)).toBeUndefined();
  });
});

describe("drawSprite", () => {
  const atlas = parseAtlas(image, { scale: 3, frames: { tree: good } })!;
  it("draws from the atlas with its bottom centre at the point", () => {
    const ctx = stubCtx();
    drawSprite(ctx, atlas, "tree", 100, 80);
    expect(ctx.calls).toEqual([{ op: "drawImage", args: [image, 10, 20, 120, 90, 80, 50, 40, 30], style: "" }]);
  });
  it("draws nothing for an unknown name", () => {
    const ctx = stubCtx();
    drawSprite(ctx, atlas, "missing", 1, 1);
    expect(ctx.calls).toEqual([]);
  });
});

describe("loadAtlas", () => {
  const description = { scale: 3, frames: { tree: good } };
  it("loads the description and the image", async () => {
    const urls: string[] = [];
    const atlas = await loadAtlas("/assets/scene", {
      fetchJson: async (url) => (urls.push(url), description),
      loadImage: async (url) => (urls.push(url), image),
    });
    expect(atlas?.frames.has("tree")).toBe(true);
    expect(urls.sort()).toEqual(["/assets/scene/sprites.json", "/assets/scene/sprites.png"]);
  });
  it("gives no atlas when the image fails to load", async () => {
    const atlas = await loadAtlas("/a", {
      fetchJson: async () => description,
      loadImage: async () => {
        throw new Error("404");
      },
    });
    expect(atlas).toBeUndefined();
  });
  it("gives no atlas when the description is bad", async () => {
    expect(await loadAtlas("/a", { fetchJson: async () => "nope", loadImage: async () => image })).toBeUndefined();
  });
});
