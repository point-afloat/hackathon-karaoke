import { ConsoleMonitor } from "../../../packages/sim/src/monitoring/ConsoleMonitor";
import { loadAuthConfig } from "./auth/config";
import { secureRandom } from "./briefs/draw";
import { loadBriefSettings } from "./briefs/briefSettings";
import { writeFreshBriefs, writeHint, writeRiddle } from "./briefs/poolWriter";
import { loadPool, type Pool, type PoolBrief } from "./briefs/pool";
import { randomBytes } from "node:crypto";
import { loadMistralConfig } from "./briefs/mistralConfig";
import { openAvatarStore } from "./avatars/store";
import { openBriefStore } from "./briefs/store";
import { openTombolaStore } from "./tombola/store";
import { makeAmendmentMaker } from "./tombola/amendments";
import { createMarketServer } from "./server";
import { loadTreeSettings } from "./treeSettings";
import { loadMarketSettings } from "./marketSettings";

// Runs the market as a service. Everything is configured by environment variables.
const SEED = Number(process.env.SEED ?? 1729);
const TICK_MS = Number(process.env.TICK_MS ?? 1000);
const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? "127.0.0.1";
const DAY_FILE = process.env.DAY_FILE ?? "out/day.jsonl";
const QUIET = process.env.QUIET === "1"; // no tick lines in the console
const DEBUG = process.env.DEBUG_CONTROLS === "1"; // local test mode: POST /api/debug (loopback only)
const RESUME = process.env.RESUME === "1"; // continue the day in DAY_FILE after a restart

// How the Christmas tree's time line runs (TREE_START, TREE_END, TREE_SLOT_MINUTES, TREE_TZ, TREE_PLAYERS); a wrong value stops the start.
const treeSettings = loadTreeSettings(process.env);
if (!treeSettings.ok) {
  console.error(`Cannot start: ${treeSettings.error}`);
  process.exit(1);
}

// How many players the day waits for and how team activity opens stalls (MARKET_PLAYERS, MARKET_STALL_THRESHOLDS); a wrong value stops the start.
// The pool the briefs are drawn from (briefs/brief-pools.json, or the file named in BRIEF_POOLS_FILE); a broken file stops the start.
let pool: Pool;
try {
  pool = loadPool(process.env.BRIEF_POOLS_FILE?.trim() || undefined);
} catch (error) {
  console.error(`Cannot start: ${error instanceof Error ? error.message : "the brief pool file is broken"}`);
  process.exit(1);
}
// The seed of the day's draw: BRIEF_SEED when set (to repeat a draw), else new at every start. Logged, with the pool version.
const briefSeed = process.env.BRIEF_SEED?.trim() || randomBytes(6).toString("hex");

// FRESH_BRIEFS (default on) and BRIEF_REROLLS (default 3); a wrong value stops the start.
const briefSettings = loadBriefSettings(process.env);
if (!briefSettings.ok) {
  console.error(`Cannot start: ${briefSettings.error}`);
  process.exit(1);
}

const marketSettings = loadMarketSettings(process.env);
if (!marketSettings.ok) {
  console.error(`Cannot start: ${marketSettings.error}`);
  process.exit(1);
}

// A choir comes every CHOIR_EVERY_MINUTES minutes of real time (0 or not set: none except from the debug button).
const CHOIR_EVERY_MINUTES = Number(process.env.CHOIR_EVERY_MINUTES?.trim() || 0);
if (!Number.isFinite(CHOIR_EVERY_MINUTES) || CHOIR_EVERY_MINUTES < 0) {
  console.error(`Cannot start: CHOIR_EVERY_MINUTES must be a number of minutes, 0 or more (got "${process.env.CHOIR_EVERY_MINUTES}")`);
  process.exit(1);
}

// GitHub sign-in is on only when all of its settings are present (see auth/config.ts).
const authSettings = loadAuthConfig(process.env);

// Secret briefs live in a SQLite file and need sign-in.
const BRIEFS_DB = process.env.BRIEFS_DB ?? "out/briefs.db";
const briefStore = authSettings.enabled ? openBriefStore(BRIEFS_DB) : undefined;

// The text of a brief (and its riddle) comes from Mistral when it is configured, else from the template.
const mistralSettings = loadMistralConfig(process.env);
const mistralConfig = mistralSettings.enabled ? mistralSettings.config : undefined;
const liveFetch = (url: string, init?: RequestInit) => fetch(url, init);

// The tombola: its own SQLite file; organizers (who may draw) are named by login.
const TOMBOLA_DB = process.env.TOMBOLA_DB ?? "out/tombola.db";
const organizers = (process.env.ORGANIZER_GITHUB_USERS ?? "").split(",").map((l) => l.trim().toLowerCase()).filter((l) => /^[a-z\d](?:[a-z\d-]{0,38})$/.test(l));
const tombolaStore = authSettings.enabled ? openTombolaStore(TOMBOLA_DB) : undefined;

// Players' avatars: their own SQLite file, kept across restarts (nothing secret in it).
const AVATARS_DB = process.env.AVATARS_DB ?? "out/avatars.db";
const avatarStore = authSettings.enabled ? openAvatarStore(AVATARS_DB) : undefined;

const market = createMarketServer({
  seed: SEED,
  tickIntervalMs: TICK_MS,
  port: PORT,
  host: HOST,
  dayFile: DAY_FILE,
  resume: RESUME,
  debug: DEBUG,
  skipIntro: process.env.SKIP_INTRO === "1",
  tree: treeSettings.settings,
  stallThresholds: marketSettings.settings.stallThresholds,
  choirEveryMinutes: CHOIR_EVERY_MINUTES,
  ...(authSettings.enabled ? { auth: { config: authSettings.config } } : {}),
  ...(tombolaStore
    ? {
        tombola: {
          store: tombolaStore,
          organizers,
          amendment: makeAmendmentMaker({ twists: pool.tombolaTwists }),
        },
      }
    : {}),
  ...(avatarStore ? { avatars: { store: avatarStore } } : {}),
  ...(briefStore ? { briefs: {
          store: briefStore,
          pool,
          seed: briefSeed,
          rerolls: briefSettings.settings.rerolls,
          riddle: (brief: PoolBrief) => writeRiddle(mistralConfig, liveFetch, pool, brief),
          hint: (brief: PoolBrief, userId: number, n: number, have: string[]) => writeHint(mistralConfig, liveFetch, pool, brief, userId, n, have),
          ...(mistralConfig && briefSettings.settings.freshBriefs ? { fresh: () => writeFreshBriefs(mistralConfig, liveFetch, pool, secureRandom) } : {}),
        } } : {}),
  ...(process.env.DAY_START ? { startAt: process.env.DAY_START } : {}),
  ...(process.env.MARKET_TOKEN ? { token: process.env.MARKET_TOKEN } : {}),
  recorders: QUIET ? [] : [new ConsoleMonitor()],
});

const url = await market.listen();
console.log(`Market open at ${url}  (seed ${SEED}, one tick per ${TICK_MS} ms, day in ${DAY_FILE})`);
if (market.resumedFromTick !== undefined) {
  console.log(`Resumed the day from tick ${market.resumedFromTick} (${DAY_FILE}).`);
  if (!process.env.DAY_START) console.log("DAY_START is not set: the clock shows the resumed tick as now. Set DAY_START to the day's real start to keep the HUD time right.");
} else if (RESUME) {
  console.log(`No day to resume in ${DAY_FILE}: started a new one.`);
}
if (market.backedUpTo) console.log(`The previous day file was kept as ${market.backedUpTo}`);
if (authSettings.enabled) {
  console.log(`GitHub sign-in is ON (${authSettings.config.allowedLogins.length} allowed users, callback ${authSettings.config.publicUrl}/auth/callback).`);
  console.log(`Secret briefs are ON (database ${BRIEFS_DB}).`);
  console.log(`Tombola is ON (database ${TOMBOLA_DB}). ${organizers.length > 0 ? `Organizers: ${organizers.join(", ")}.` : "No organizer: set ORGANIZER_GITHUB_USERS, nobody can draw."}`);
  for (const login of organizers) {
    if (!authSettings.config.allowedLogins.includes(login)) console.log(`Warning: organizer ${login} is not in ALLOWED_GITHUB_USERS and cannot sign in.`);
  }
  if (mistralSettings.enabled) {
    console.log(`Riddles are written by Mistral (model ${mistralSettings.config.model}), with generic riddles as the fallback.`);
  } else {
    console.log(`Riddles are generic. Mistral is off. Missing: ${mistralSettings.missing.join(", ")}.`);
  }
} else {
  console.log(`GitHub sign-in is off. Missing: ${authSettings.missing.join(", ")}.`);
}
{
  const m = marketSettings.settings;
  console.log(`Market: waits for ${m.players} players (${m.playersFrom === "default" ? "default" : `from ${m.playersFrom}`}), a stall opens at ${m.stallThresholds.join(", ")} commits and finished tasks.`);
  console.log(`Briefs: pool version ${pool.version}, seed ${briefSeed}, ${briefSettings.settings.rerolls} re-rolls each, fresh briefs ${briefSettings.settings.freshBriefs && mistralConfig ? "on" : "off"}.`);
  const t = treeSettings.settings;
  console.log(`Tree: ${t.start} to ${t.end}, one row every ${t.slotMinutes} min, ${t.players} players, time zone ${t.tz}.`);
}
if (process.env.SKIP_INTRO === "1") console.log("SKIP_INTRO is on: a new day starts with the market open (no ready button, no Befana). Not for the real day.");
if (DEBUG) console.log("TEST MODE: debug controls are ON (POST /api/debug, no token). Local only; never set DEBUG_CONTROLS on the real day.");
console.log(`Hook token: ${market.token}${market.tokenWasGenerated ? "  (generated; set MARKET_TOKEN to choose one)" : ""}`);

let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    const tick = market.run.tick();
    market.close().then(() => {
      briefStore?.close();
      tombolaStore?.close();
      avatarStore?.close();
      console.log(`Market closed after tick ${tick}.`);
      process.exit(0);
    });
  });
}
