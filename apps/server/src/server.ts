import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, renameSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { InputQueue } from "../../../packages/sim/src/input/InputQueue";
import { DEFAULT_TICK_INTERVAL_MS, runLive, type LiveRun, type LiveTimer } from "../../../packages/sim/src/live/runLive";
import { JsonLinesRecorder } from "../../../packages/sim/src/recording/JsonLinesRecorder";
import { createClosedMarket, createOpenMarket } from "../../../packages/sim/src/loop";
import { DEFAULT_STALL_THRESHOLDS } from "../../../packages/sim/src/types/market";
import { loadDay } from "../../../packages/sim/src/recording/loadDay";
import type { SimState } from "../../../packages/sim/src/types/simstate";
import type { SimRecorder } from "../../../packages/sim/src/recording/SimRecorder";
import { createAuthRoutes, type AuthOptions } from "./auth/routes";
import { createAvatarRoutes, type AvatarOptions } from "./avatars/routes";
import { createBriefRoutes, type BriefOptions } from "./briefs/routes";
import { createHintRoutes } from "./briefs/hintRoutes";
import { loadPool } from "./briefs/pool";
import { createTombolaRoutes, type TombolaOptions } from "./tombola/routes";
import { createPreferenceRoutes } from "./preferences/routes";
import { createPurchaseRoutes } from "./purchase/routes";
import { PlayerRegistry } from "./players";
import { parseDebugAction } from "./debugActions";
import { createReadyRoutes } from "./ready/routes";
import { createPhases } from "./intro/phases";
import { createStripesRoutes } from "./stripes/routes";
import { createJoinRoutes, type JoinLimits } from "./join/routes";
import { DEFAULT_TREE_SETTINGS, type TreeSettings } from "./treeSettings";
import { parseHookEvent, treeBin, workerIdFor } from "./hookEvents";
import { createTokenBuckets, DEFAULT_EVENT_LIMITS, retryAfterSeconds, type EventLimits } from "./rateLimit";
import { BroadcastRecorder, DEFAULT_PING_MS, SseHub, type IntervalTimer } from "./sse";

export const MAX_BODY_BYTES = 8 * 1024;

export type MarketServerOptions = {
  seed: number;
  tickIntervalMs?: number;
  // When the market's day starts (an ISO time); the HUD shows startAt + tick * tickMs.
  // Defaults to the time the server started.
  startAt?: string;
  // Hook calls need `Authorization: Bearer <token>`. Generated when not given.
  token?: string;
  port?: number;
  host?: string;
  // Where the day is appended as it happens; none when left out.
  dayFile?: string;
  // Continue the day in `dayFile` when it holds one. Without it, an existing file is
  // never overwritten: it is renamed to a backup first.
  resume?: boolean;
  // GitHub sign-in. Left out, the sign-in routes answer 404 and nothing else changes.
  auth?: AuthOptions;
  // Start a new day with the market already open (no ready button, no Befana, no waiting). Only for tests and rehearsals.
  skipIntro?: boolean;
  // Secret briefs (need sign-in). Left out, the brief routes answer 404.
  briefs?: BriefOptions;
  // The tombola (needs sign-in). Left out, its routes answer 404.
  tombola?: TombolaOptions;
  // Players' avatars (need sign-in). Left out, the avatar routes answer 404 and no player has one.
  avatars?: AvatarOptions;
  // Caps on POST /api/event (a burst and a sustained rate, overall and per player).
  eventLimits?: Partial<EventLimits>;
  // Local test mode: POST /api/debug can add and remove workers, change the visitors
  // and create tasks. Refused unless the server listens on a loopback address.
  debug?: boolean;
  // Where index.html and dist/ are served from. Defaults to apps/viewer.
  staticDir?: string;
  // Extra recorders, such as the console monitor.
  recorders?: SimRecorder[];
  pingMs?: number;
  // Injectable for tests.
  timer?: LiveTimer;
  now?: () => number;
  // The wall clock and time zone that put a commit into a 5-minute bin of the day (injectable for tests).
  wallNow?: () => number;
  // How the tree's time line runs; sent to the viewer with the clock. Defaults to 09:00 to 14:00, hourly, Berlin, 4 players.
  tree?: TreeSettings;
  // How much team activity (commits plus finished tasks) opens each stall once the market is open.
  stallThresholds?: number[];
  // Joining from a player's machine (needs sign-in): where the hook script is served from, and the rate limits of the join routes.
  hookScript?: string;
  setupScript?: string;
  rulesFile?: string;
  // A choir every this many minutes of real time, starting that long after the start (0 or missing: no scheduled choir).
  choirEveryMinutes?: number;
  joinLimits?: Partial<JoinLimits>;
  pingTimer?: IntervalTimer;
};

export type MarketServer = {
  token: string;
  tokenWasGenerated: boolean;
  run: LiveRun;
  // Set when the day was continued from the file: the tick it continued from.
  resumedFromTick: number | undefined;
  // Set when an existing day file was moved aside to start a new day.
  backedUpTo: string | undefined;
  clients(): number;
  listen(): Promise<string>; // resolves with the base url
  close(): Promise<void>;
};

const defaultRules = resolve(dirname(fileURLToPath(import.meta.url)), "../../../docs/rules.md");
const defaultHookScript = resolve(dirname(fileURLToPath(import.meta.url)), "../../hook/market-hook.mjs");
const defaultSetupScript = resolve(dirname(fileURLToPath(import.meta.url)), "../../hook/market-setup.py");
const defaultStaticDir = resolve(dirname(fileURLToPath(import.meta.url)), "../../viewer");

const contentTypes = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  json: "application/json; charset=utf-8",
  png: "image/png",
};

const LOOPBACK_HOSTS = ["127.0.0.1", "::1", "localhost"];
const isLoopbackHost = (host: string): boolean => LOOPBACK_HOSTS.includes(host);

// The host part of a Host header value ("127.0.0.1:8080", "[::1]:8080", "localhost").
function hostnameOf(hostHeader: string | undefined): string {
  if (!hostHeader) return "";
  const bracket = /^\[([^\]]+)\]/.exec(hostHeader);
  return bracket ? bracket[1]! : hostHeader.split(":")[0]!;
}

const digest = (text: string): Buffer => createHash("sha256").update(text).digest();

function tokenMatches(header: string | undefined, token: string): boolean {
  const given = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  return timingSafeEqual(digest(given), digest(token)); // equal length, so no length leak
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": contentTypes.json, "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

// Reads at most MAX_BODY_BYTES; resolves undefined when the body is larger.
function readBody(req: IncomingMessage): Promise<string | undefined> {
  return new Promise((resolveBody) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) tooLarge = true;
      else chunks.push(chunk);
    });
    req.on("end", () => resolveBody(tooLarge ? undefined : Buffer.concat(chunks).toString("utf8")));
    req.on("error", () => resolveBody(undefined));
  });
}

export function createMarketServer(options: MarketServerOptions): MarketServer {
  const {
    seed,
    tickIntervalMs,
    port = 8080,
    host = "127.0.0.1",
    dayFile,
    staticDir = defaultStaticDir,
    recorders = [],
    pingMs = DEFAULT_PING_MS,
    debug = false,
  } = options;
  if (debug && !isLoopbackHost(host)) {
    throw new Error(`Test mode (debug) is only allowed on a loopback address, not on "${host}".`);
  }
  const tickMs = tickIntervalMs ?? DEFAULT_TICK_INTERVAL_MS;

  // Continue the day from its file, or start a new one. A day file is never
  // overwritten: without a usable resume it is moved aside.
  let initialState: SimState | undefined;
  let resumedFromTick: number | undefined;
  let backedUpTo: string | undefined;
  if (dayFile) {
    if (options.resume) {
      const day = loadDay(dayFile);
      if (day) {
        initialState = day.recording.frames.at(-1)?.state ?? day.recording.initialState;
        resumedFromTick = initialState.tick;
      }
    }
    if (!initialState && existsSync(dayFile)) {
      backedUpTo = `${dayFile}.${new Date().toISOString().replace(/[:.]/g, "-")}.bak`;
      renameSync(dayFile, backedUpTo);
    }
  }

  // With sign-in on a new day waits for its players: no stall, a market that is not open yet. Without it, or when
  // continuing a day, the state is the usual (or the resumed) one.
  // SKIP_INTRO: the market is open from the first tick, so nobody has to press ready, meet Befana or make an elf first.
  if (!initialState && options.auth) initialState = options.skipIntro ? createOpenMarket(seed) : createClosedMarket(seed);

  // The file does not store when the day began. Without a configured start, a
  // resumed day is shown as if its latest tick happened just now.
  const startAt =
    options.startAt ??
    new Date(Date.now() - (resumedFromTick ?? 0) * tickMs).toISOString();
  const treeSettings = options.tree ?? DEFAULT_TREE_SETTINGS;
  const clock = { startAt, tickMs, tree: treeSettings };
  const tokenWasGenerated = options.token === undefined;
  const token = options.token ?? randomBytes(16).toString("hex");

  // Players who have signed in since the server started (worker ids). A valid session seen for the
  // first time brings the player's elf into the market; hook events only join signed-in players.
  const signedIn = new Set<string>();
  const authRoutes = options.auth
    ? createAuthRoutes({
        ...options.auth,
        onSession: (session) => {
          const workerId = workerIdFor(session.login);
          if (signedIn.has(workerId)) return;
          if (signedIn.size >= limits.maxPlayers) return;
          signedIn.add(workerId);
          players.record(session.login);
          queue.push({ type: "worker_join", workerId });
        },
      })
    : undefined;

  // With sign-in on, the market's data is for signed-in players only.
  const requireSession = (req: IncomingMessage, res: ServerResponse): boolean => {
    if (!authRoutes || authRoutes.sessionOf(req)) return true;
    req.resume();
    sendJson(res, 401, { error: "not signed in" });
    return false;
  };

  // A brief can be drawn again only while La Befana hands the surprises out: from the moment she is on the plaza until she is sent away (the brief itself can be taken from tick BEFANA_MIN_TICKS).
  // A day with no opening to wait for (no sign-in wait, SKIP_INTRO) has no handout, so there the draw stays open.
  const handingOut = (s: SimState): boolean =>
    s.befana !== undefined || s.market === undefined || (s.market.open && (s.market.openedTick ?? 0) === 0); // opened at tick 0: SKIP_INTRO

  // who has asked La Befana for their surprise in this opening (a player with a brief from an earlier day still has to come to her)
  const tookSurprise = new Set<number>();
  // who pressed "Continue" on it: she leaves when every ready player has, or after the fallback
  const continued = new Set<number>();
  const briefRoutes = authRoutes && options.briefs ? createBriefRoutes({ ...options.briefs, sessionOf: authRoutes.sessionOf, onTaken: (id) => {
          tookSurprise.add(id);
        },
        onContinued: (id) => {
          continued.add(id);
          phases?.check();
        }, canReroll: () => handingOut(run.state()) }) : undefined;

  // hints for the player's own brief, bought at the fortune teller (the coins are taken by the sim; the text stays here)
  const hintRoutes = authRoutes && options.briefs
    ? createHintRoutes({
        sessionOf: authRoutes.sessionOf,
        store: options.briefs.store,
        pool: options.briefs.pool ?? loadPool(),
        state: () => run.state(),
        push: (input) => queue.push(input),
        take: (player) => playerLimit.take(player),
        readBody,
        ...(options.briefs.hint ? { write: options.briefs.hint } : {}),
      })
    : undefined;

  const tombolaRoutes = authRoutes && options.tombola ? createTombolaRoutes({ ...options.tombola, sessionOf: authRoutes.sessionOf }) : undefined;

  const limitClock = options.now ?? Date.now;
  const limits = { ...DEFAULT_EVENT_LIMITS, ...options.eventLimits };
  const globalLimit = createTokenBuckets({ ...limits.global, now: limitClock });
  const playerLimit = createTokenBuckets({ ...limits.perPlayer, now: limitClock, maxKeys: limits.maxPlayers });

  const hub = new SseHub(pingMs, options.pingTimer);
  const queue = new InputQueue();
  const players = new PlayerRegistry(limits.maxPlayers);

  // a signed-in player gets a one-use code to join from their own machine, and the hook script is served
  const joinRoutes = authRoutes && options.auth
    ? createJoinRoutes({
        sessionOf: authRoutes.sessionOf,
        token,
        publicUrl: options.auth.config.publicUrl,
        scriptPath: options.hookScript ?? defaultHookScript,
        setupPath: options.setupScript ?? defaultSetupScript,
        rulesPath: options.rulesFile ?? defaultRules,
        readBody,
        now: limitClock,
        ...(options.wallNow ? { wallNow: options.wallNow } : {}),
        maxCodes: limits.maxPlayers,
        ...(options.joinLimits ? { limits: options.joinLimits } : {}),
      })
    : undefined;

  // the market waits for its players: each presses "I'm ready", and the last press calls La Befana. The phases watcher then
  // opens the market (everyone has their brief) and its first stall (everyone has an elf).
  const readyRoutes = authRoutes
    ? createReadyRoutes({
        sessionOf: authRoutes.sessionOf,
        needed: treeSettings.players,
        isOpen: () => run.state().market?.open !== false || run.state().befana !== undefined,
        onAllReady: () => phases?.check(),
        onReady: () => briefRoutes?.prefetch(), // the fresh briefs are written while the others get ready
        now: limitClock,
        maxPlayers: limits.maxPlayers,
      })
    : undefined;
  const phases = readyRoutes
    ? createPhases({
        needed: treeSettings.players,
        readyIds: () => readyRoutes.readyIds(),
        // with briefs off there is nothing to hand out
        hasBrief: (id) => !options.briefs || continued.has(id),
        hasElf: (id) => options.avatars?.store.get(id) !== undefined,
        state: () => run.state(),
        push: (input) => queue.push(input),
      })
    : undefined;

  // a signed-in player found the man in the striped hat: the sim decides whether it counts
  const stripesRoutes = authRoutes
    ? createStripesRoutes({ sessionOf: authRoutes.sessionOf, find: (workerId) => queue.push({ type: "find_stripes", workerId }), now: limitClock, maxPlayers: limits.maxPlayers })
    : undefined;

  // a signed-in player makes and changes their own avatar
  const avatarRoutes = authRoutes && options.avatars
    ? createAvatarRoutes({ ...options.avatars, sessionOf: authRoutes.sessionOf, take: (player) => playerLimit.take(player), readBody })
    : undefined;

  // players set the preferences of their own character after signing in
  const preferenceRoutes = authRoutes
    ? createPreferenceRoutes({
        sessionOf: authRoutes.sessionOf,
        state: () => run.state(),
        push: (input) => queue.push(input),
        take: (player) => playerLimit.take(player),
        readBody,
        known: (player) => players.record(player),
      })
    : undefined;

  // players buy goods at the stalls with the coins of their elf; the goods list is public
  const purchaseRoutes = authRoutes
    ? createPurchaseRoutes({
        sessionOf: authRoutes.sessionOf,
        state: () => run.state(),
        push: (input) => queue.push(input),
        take: (player) => playerLimit.take(player),
        readBody,
      })
    : undefined;

  const run = runLive({
    seed,
    ...(initialState ? { initialState } : {}),
    ...(tickIntervalMs !== undefined ? { tickIntervalMs } : {}),
    recorders: [{ onTick: (record) => phases?.check(record.next) }, ...(dayFile ? [new JsonLinesRecorder(dayFile, { continue: resumedFromTick !== undefined })] : []), new BroadcastRecorder(hub), ...recorders],
    inputs: () => queue.drain(),
    rules: { stallThresholds: options.stallThresholds ?? DEFAULT_STALL_THRESHOLDS },
    ...(options.timer ? { timer: options.timer } : {}),
    ...(options.now ? { now: options.now } : {}),
  });

  const snapshot = () => ({ tick: run.tick(), state: run.state(), clock, ...(debug ? { debug: true } : {}) });

  function handleStream(req: IncomingMessage, res: ServerResponse): void {
    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    });
    // Register and send the snapshot in one synchronous step: no tick can run in
    // between, so the next frame this client gets is the next tick.
    const remove = hub.add(res);
    req.on("close", remove);
    hub.sendTo(res, "snapshot", snapshot());
  }

  function tooMany(req: IncomingMessage, res: ServerResponse, retryAfterMs: number): void {
    req.resume();
    res.writeHead(429, {
      "content-type": contentTypes.json,
      "cache-control": "no-store",
      "retry-after": String(retryAfterSeconds(retryAfterMs)),
    });
    res.end(JSON.stringify({ error: "too many events" }));
  }

  async function handleEvent(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!tokenMatches(req.headers.authorization, token)) {
      req.resume();
      sendJson(res, 401, { error: "unauthorized" });
      return;
    }
    // Overall cap first, so a flood is refused before its bodies are read.
    const overall = globalLimit.take("all");
    if (!overall.ok) return tooMany(req, res, overall.retryAfterMs);
    const text = await readBody(req);
    if (text === undefined) {
      sendJson(res, 400, { error: "body too large" });
      return;
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      sendJson(res, 400, { error: "body is not JSON" });
      return;
    }
    const parsed = parseHookEvent(body);
    if (!parsed.ok) {
      sendJson(res, 400, { error: parsed.error });
      return;
    }

    const { player } = parsed.event;
    const own = playerLimit.take(player.toLowerCase());
    if (!own.ok) return tooMany(req, res, own.retryAfterMs);
    // every event of a player makes sure their character is in the market (a join for a
    // character that is already there is ignored by the sim); a session ending releases
    // nobody, and the other events have no further effect yet
    // With sign-in on, only a player who has signed in gets an elf; the event is still accepted so
    // a hook never fails, but it joins nobody and adds no name to the players list.
    const workerId = workerIdFor(player);
    if (!authRoutes || signedIn.has(workerId)) {
      players.record(player);
      queue.push({ type: "worker_join", workerId });
      joinRoutes?.record(workerId, parsed.event.event === "Commit");
      // a commit lights the tree in the bin of the server's own time; a finished agent hangs an ornament
      if (parsed.event.event === "Commit") queue.push({ type: "commit", workerId, bin: treeBin((options.wallNow ?? Date.now)(), treeSettings.tz) });
      else if (parsed.event.event === "Stop" || parsed.event.event === "SubagentStop") queue.push({ type: "hang_ornament", workerId });
    }
    sendJson(res, 202, { accepted: true });
  }

  // Test mode only. No token (it is local), but a page in the same browser must not be
  // able to call it: the Host must be a loopback name (against DNS rebinding), the
  // Origin, when sent, must be this server, and only JSON is accepted.
  async function handleDebug(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const reject = (status: number, error: string) => {
      req.resume();
      sendJson(res, status, { error });
    };
    const hostHeader = req.headers.host;
    if (!isLoopbackHost(hostnameOf(hostHeader))) return reject(403, "forbidden host");
    const origin = req.headers.origin;
    if (origin !== undefined && origin !== `http://${hostHeader}`) return reject(403, "forbidden origin");
    if (!/^application\/json\s*(;|$)/i.test(req.headers["content-type"] ?? "")) {
      return reject(415, "content type must be application/json");
    }
    const text = await readBody(req);
    if (text === undefined) return sendJson(res, 413, { error: "body too large" });
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return sendJson(res, 400, { error: "body is not JSON" });
    }
    const parsed = parseDebugAction(body);
    if (!parsed.ok) return sendJson(res, 400, { error: parsed.error });
    queue.push(parsed.input);
    sendJson(res, 202, { accepted: true, ...(parsed.workerId ? { workerId: parsed.workerId } : {}) });
  }

  async function handleStatic(pathname: string, res: ServerResponse): Promise<void> {
    let file: { path: string; type: string } | undefined;
    if (pathname === "/") file = { path: resolve(staticDir, "index.html"), type: contentTypes.html };
    else {
      const script = /^\/dist\/([a-z0-9_-]+\.js)$/i.exec(pathname);
      if (script) file = { path: resolve(staticDir, "dist", script[1]!), type: contentTypes.js };
      // the pictures of the scene and of the HUD, two folders and only png and json files
      const image = /^\/assets\/(scene|ui)\/([a-z0-9_-]+\.(?:png|json))$/i.exec(pathname);
      if (image) file = { path: resolve(staticDir, "assets", image[1]!.toLowerCase(), image[2]!), type: image[2]!.endsWith(".json") ? contentTypes.json : contentTypes.png };
    }
    if (!file) {
      res.writeHead(404).end("not found");
      return;
    }
    try {
      const body = await readFile(file.path);
      res.writeHead(200, { "content-type": file.type, "cache-control": "no-store" }).end(body);
    } catch {
      res.writeHead(404).end("not found");
    }
  }

  const server: Server = createServer((req, res) => {
    const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
    const method = req.method ?? "GET";

    const fail = (error: unknown) => {
      console.error("Request failed:", error);
      if (!res.headersSent) res.writeHead(500).end("error");
      else res.end();
    };

    if (authRoutes?.matches(method, pathname)) {
      authRoutes.handle(req, res, pathname).catch(fail);
      return;
    }
    if (hintRoutes?.matches(method, pathname)) {
      hintRoutes.handle(req, res, method).catch(fail);
      return;
    }
    if (briefRoutes?.matches(method, pathname)) {
      briefRoutes.handle(req, res, pathname, method).catch(fail);
      return;
    }
    if (tombolaRoutes?.matches(method, pathname)) {
      tombolaRoutes.handle(req, res, pathname, method).catch(fail);
      return;
    }
    if (stripesRoutes?.matches(method, pathname)) {
      stripesRoutes.handle(req, res);
      return;
    }
    if (readyRoutes?.matches(method, pathname)) {
      readyRoutes.handle(req, res, method);
      return;
    }
    if (joinRoutes?.matches(method, pathname)) {
      joinRoutes.handle(req, res, method, pathname).catch(fail);
      return;
    }
    if (avatarRoutes?.matches(method, pathname)) {
      avatarRoutes.handle(req, res, method).catch(fail);
      return;
    }
    if (purchaseRoutes?.matches(method, pathname)) {
      purchaseRoutes.handle(req, res, method, pathname).catch(fail);
      return;
    }
    if (preferenceRoutes?.matches(method, pathname)) {
      preferenceRoutes.handle(req, res, pathname, method).catch(fail);
      return;
    }
    if (method === "GET" && pathname === "/api/players") {
      if (!requireSession(req, res)) return;
      const elves = options.avatars?.store.all();
      return sendJson(res, 200, {
        players: players.list().map((p) => {
          // the name the player gave their elf is the display name; nobody else's name for them is ever used
          const elf = elves?.get(p.name.toLowerCase());
          return elf ? { ...p, elf, ...(elf.name ? { displayName: elf.name } : {}) } : p;
        }),
      });
    }
    if (method === "GET" && pathname === "/health") return sendJson(res, 200, { ok: true, tick: run.tick() });
    if (method === "GET" && pathname === "/api/state") {
      if (!requireSession(req, res)) return;
      return sendJson(res, 200, snapshot());
    }
    if (method === "GET" && pathname === "/api/stream") {
      if (!requireSession(req, res)) return;
      return handleStream(req, res);
    }
    if (method === "POST" && pathname === "/api/event") {
      handleEvent(req, res).catch(fail);
      return;
    }
    if (debug && method === "POST" && pathname === "/api/debug") {
      handleDebug(req, res).catch(fail);
      return;
    }
    if (method === "GET") {
      handleStatic(pathname, res).catch(fail);
      return;
    }
    res.writeHead(404).end("not found");
  });

  // the scheduled choir: an ordinary `choir` input every N minutes, so it is in the record like any other event (a choir that is
  // still singing makes the input change nothing)
  const scheduler: LiveTimer = options.timer ?? {
    set: (fn, ms) => setTimeout(fn, ms),
    clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  };
  let choirTimer: unknown;
  const choirEveryMs = (options.choirEveryMinutes ?? 0) * 60_000;
  function armChoir(): void {
    if (!(choirEveryMs > 0)) return;
    choirTimer = scheduler.set(() => {
      queue.push({ type: "choir" });
      armChoir();
    }, choirEveryMs);
  }

  return {
    token,
    tokenWasGenerated,
    run,
    resumedFromTick,
    backedUpTo,
    clients: () => hub.size,
    listen: () =>
      new Promise((resolveListen, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
          hub.startPing();
          armChoir();
          const address = server.address() as AddressInfo;
          resolveListen(`http://${host}:${address.port}`);
        });
      }),
    close: () =>
      new Promise((resolveClose) => {
        run.stop();
        if (choirTimer !== undefined) scheduler.clear(choirTimer);
        choirTimer = undefined;
        hub.close();
        server.close(() => resolveClose());
        server.closeAllConnections();
      }),
  };
}
