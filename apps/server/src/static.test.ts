import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startTestMarket } from "./testHelpers";

let dir: string;
let started: Awaited<ReturnType<typeof startTestMarket>> | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "market-static-"));
  mkdirSync(join(dir, "dist"));
  writeFileSync(join(dir, "index.html"), "<h1>market</h1>");
  writeFileSync(join(dir, "dist", "viewer.js"), "console.log(1)");
  writeFileSync(join(dir, "package.json"), "{}");
  mkdirSync(join(dir, "assets", "scene"), { recursive: true });
  writeFileSync(join(dir, "assets", "scene", "background.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  writeFileSync(join(dir, "assets", "secret.png"), "not a scene image");
  writeFileSync(join(dir, "assets", "scene", "notes.txt"), "no");
  writeFileSync(join(dir, "assets", "scene", "sprites.json"), '{"scale":3,"frames":{}}');
  mkdirSync(join(dir, "assets", "ui"), { recursive: true });
  writeFileSync(join(dir, "assets", "ui", "clock_plate.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  writeFileSync(join(dir, "assets", "ui", "ui.json"), '{"factor":0.5,"images":{}}');
  writeFileSync(join(dir, "assets", "ui", "notes.txt"), "no");
});
afterEach(async () => {
  await started?.market.close();
  started = undefined;
  rmSync(dir, { recursive: true, force: true });
});

const get = (path: string) => fetch(`${started!.url}${path}`);
const raw = async (path: string) => {
  // fetch normalizes "..", so send the path as it is
  const { request } = await import("node:http");
  const url = new URL(started!.url);
  return new Promise<number>((resolve, reject) => {
    const req = request({ host: url.hostname, port: url.port, path, method: "GET" }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", reject);
    req.end();
  });
};

describe("static files", () => {
  it("serves the page and a compiled script", async () => {
    started = await startTestMarket({ staticDir: dir });
    const page = await get("/");
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toContain("text/html");
    expect(await page.text()).toBe("<h1>market</h1>");
    const script = await get("/dist/viewer.js");
    expect(script.status).toBe(200);
    expect(script.headers.get("content-type")).toContain("javascript");
  });

  it("serves a scene image as image/png", async () => {
    started = await startTestMarket({ staticDir: dir });
    const image = await get("/assets/scene/background.png");
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await image.arrayBuffer())).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  });

  it("serves the sprite description as JSON", async () => {
    started = await startTestMarket({ staticDir: dir });
    const description = await get("/assets/scene/sprites.json");
    expect(description.status).toBe(200);
    expect(description.headers.get("content-type")).toContain("application/json");
    expect(await description.json()).toEqual({ scale: 3, frames: {} });
  });

  it("serves a HUD picture as image/png and the HUD description as JSON", async () => {
    started = await startTestMarket({ staticDir: dir });
    const image = await get("/assets/ui/clock_plate.png");
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/png");
    const description = await get("/assets/ui/ui.json");
    expect(description.headers.get("content-type")).toContain("application/json");
    expect(await description.json()).toEqual({ factor: 0.5, images: {} });
  });

  it.each([
    ["/assets/ui/notes.txt"],
    ["/assets/ui/missing.png"],
    ["/assets/ui/../secret.png"],
    ["/assets/ui/%2e%2e/secret.png"],
    ["/assets/ui/sub/clock_plate.png"],
    ["/assets/ui/clock_plate.png.bak"],
    ["/assets/other/clock_plate.png"],
    ["/assets/ui/background.png"], // a scene picture is not in the HUD folder
    ["/assets/scene/clock_plate.png"], // and the other way round
  ])("answers 404 for the HUD path %s", async (path) => {
    started = await startTestMarket({ staticDir: dir });
    expect(await raw(path)).toBe(404);
  });

  it.each([
    ["/assets/scene/sprites.json.bak"],
    ["/assets/scene/../sprites.json"],
    ["/assets/secret.png"],
    ["/assets/scene/notes.txt"],
    ["/assets/scene/missing.png"],
    ["/assets/scene/../secret.png"],
    ["/assets/scene/%2e%2e/secret.png"],
    ["/assets/scene/sub/background.png"],
    ["/assets/scene/background.png.bak"],
  ])("answers 404 for the scene path %s", async (path) => {
    started = await startTestMarket({ staticDir: dir });
    expect(await raw(path)).toBe(404);
  });

  it.each([
    ["/etc/passwd"],
    ["/package.json"],
    ["/dist/../package.json"],
    ["/dist/%2e%2e/package.json"],
    ["/dist/missing.js"],
    ["/dist/viewer.js.map"],
    ["/index.html"],
  ])("answers 404 for %s", async (path) => {
    started = await startTestMarket({ staticDir: dir });
    expect(await raw(path)).toBe(404);
  });

  it("answers 404 for an unknown method and path", async () => {
    started = await startTestMarket({ staticDir: dir });
    const res = await fetch(`${started.url}/api/nothing`, { method: "POST" });
    expect(res.status).toBe(404);
  });
});
