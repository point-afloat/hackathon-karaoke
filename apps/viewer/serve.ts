import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Serves the viewer page, its compiled scripts and one recording, on localhost
// only. Browsers do not load module scripts or fetch files from file://.
const root = dirname(fileURLToPath(import.meta.url));
const recordingPath = resolve(process.argv[2] ?? resolve(root, "../../packages/sim/out/run.json"));
const port = Number(process.env.PORT ?? 4173);

const types: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  json: "application/json; charset=utf-8",
  png: "image/png",
};

// Only these routes exist; nothing else on disk can be reached.
function fileFor(pathname: string): { path: string; type: string } | undefined {
  if (pathname === "/") return { path: resolve(root, "index.html"), type: types.html! };
  if (pathname === "/run.json") return { path: recordingPath, type: types.json! };
  const script = /^\/dist\/([a-z0-9_-]+\.js)$/i.exec(pathname);
  if (script) return { path: resolve(root, "dist", script[1]!), type: types.js! };
  const image = /^\/assets\/(scene|ui)\/([a-z0-9_-]+\.(?:png|json))$/i.exec(pathname);
  if (image) return { path: resolve(root, "assets", image[1]!.toLowerCase(), image[2]!), type: image[2]!.endsWith(".json") ? types.json! : types.png! };
  return undefined;
}

createServer(async (req, res) => {
  const target = fileFor(new URL(req.url ?? "/", "http://localhost").pathname);
  if (!target) {
    res.writeHead(404).end("not found");
    return;
  }
  try {
    const body = await readFile(target.path);
    res.writeHead(200, { "content-type": target.type, "cache-control": "no-store" }).end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Viewer on http://127.0.0.1:${port}  (recording: ${recordingPath})`);
});
