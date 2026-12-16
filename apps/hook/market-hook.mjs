#!/usr/bin/env node
// Le Souk-Mercatino de Weihnachten: the hook that turns your Claude Code session into an
// elf in the market. One file, no dependencies, Node 18 or newer.
//
//   node market-hook.mjs setup --url https://... --token ...   print the settings to merge
//   node market-hook.mjs check                                  test the connection
//   node market-hook.mjs join --url ... --code ...              join with the one-use code from the market page
//   node market-hook.mjs add-repo [path]                        count the commits of one more repository
//   node market-hook.mjs commit                                 a git post-commit hook runs this
//   (no argument)                                               hook mode: Claude Code runs this
//
// Only three things ever leave your machine: the event name, your player name and a hash
// of the session id. Prompts, tool names, file paths and the transcript are never read.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join as joinPath, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const HOOK_EVENTS = [
  "SessionStart",
  "UserPromptSubmit",
  "PostToolUse",
  "Notification",
  "Stop",
  "StopFailure",
  "SubagentStart",
  "SubagentStop",
  "SessionEnd",
];

// What the market accepts: the nine events of Claude Code and `Commit`, which only a git post-commit hook sends.
export const EVENT_NAMES = [...HOOK_EVENTS, "Commit"];

export const MAX_PLAYER_LENGTH = 40;
export const TIMEOUT_MS = 1500;
export const MAX_RETRIES = 2;
export const MAX_WAIT_MS = 2000;

const RETRIED_EVENTS = ["SessionStart", "SessionEnd"];

/** @typedef {{ url: string, token: string, player: string }} Config */
/** @typedef {{ url?: string, token?: string, player?: string, repos?: string[] }} Stored */
/** @typedef {{ ok: true, config: Config } | { ok: false, reason: string }} ConfigResult */
/** @typedef {"accepted" | "refused" | "limited" | "unreachable"} Outcome */

/**
 * The environment first, then what `join` saved in the player's own settings file.
 * @param {Record<string, string | undefined>} env
 * @param {() => string} [whoami]
 * @param {Stored} [stored]
 * @returns {ConfigResult}
 */
export function readConfig(env, whoami = () => userInfo().username, stored) {
  const rawUrl = (env.MARKET_URL ?? stored?.url)?.trim();
  if (!rawUrl) return { ok: false, reason: "MARKET_URL is not set" };
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return { ok: false, reason: "MARKET_URL is not a valid URL" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, reason: "MARKET_URL must start with http:// or https://" };
  }
  const token = (env.MARKET_TOKEN ?? stored?.token)?.trim();
  if (!token) return { ok: false, reason: "MARKET_TOKEN is not set" };
  let player = (env.MARKET_PLAYER ?? stored?.player)?.trim();
  if (!player) {
    try {
      player = whoami().trim();
    } catch {
      player = "";
    }
  }
  player = player.slice(0, MAX_PLAYER_LENGTH);
  if (!player) return { ok: false, reason: "MARKET_PLAYER is not set and no user name was found" };
  return { ok: true, config: { url: url.href.replace(/\/+$/, ""), token, player } };
}

/**
 * The only fields read from the hook's input are the event name and the session id.
 * @param {unknown} input
 * @param {string} player
 * @returns {{ event: string, player: string, session: string } | undefined}
 */
export function buildEvent(input, player) {
  if (typeof input !== "object" || input === null) return undefined;
  const { hook_event_name: event, session_id: sessionId } = /** @type {Record<string, unknown>} */ (input);
  if (typeof event !== "string" || !HOOK_EVENTS.includes(event)) return undefined;
  if (typeof sessionId !== "string" || sessionId.length === 0) return undefined;
  return { event, player, session: hashSession(sessionId) };
}

/** The player's own folder: the script, the settings `join` saved and nothing else. @param {string} [home] */
export const configDir = (home = homedir()) => joinPath(home, ".config", "souk");

/** What `join` saved, or nothing. Never throws. @param {string} [home] @returns {Stored | undefined} */
export function loadStored(home = homedir()) {
  try {
    const data = JSON.parse(readFileSync(joinPath(configDir(home), "market.json"), "utf8"));
    return typeof data === "object" && data !== null && !Array.isArray(data) ? data : undefined;
  } catch {
    return undefined;
  }
}

/** Saves the settings, readable only by the player. @param {string} home @param {Stored} data */
export function saveStored(home, data) {
  const dir = configDir(home);
  mkdirSync(dir, { recursive: true });
  const file = joinPath(dir, "market.json");
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  chmodSync(file, 0o600);
}

/** @param {string} sessionId */
export const hashSession = (sessionId) => createHash("sha256").update(sessionId).digest("hex").slice(0, 32);

/**
 * @typedef {{
 *   fetchFn?: typeof fetch,
 *   sleep?: (ms: number) => Promise<void>,
 *   timeoutMs?: number,
 * }} SendDeps
 */

/**
 * Posts one event. Never throws. Session start and end are tried again when the server
 * says 429; everything else is sent once.
 * @param {Config} config
 * @param {{ event: string, player: string, session: string }} body
 * @param {SendDeps} [deps]
 * @returns {Promise<Outcome>}
 */
export async function sendEvent(config, body, deps = {}) {
  const fetchFn = deps.fetchFn ?? fetch;
  const sleep = deps.sleep ?? ((/** @type {number} */ ms) => new Promise((done) => setTimeout(done, ms)));
  const timeoutMs = deps.timeoutMs ?? TIMEOUT_MS;
  const retries = RETRIED_EVENTS.includes(body.event) ? MAX_RETRIES : 0;
  const payload = JSON.stringify({ event: body.event, player: body.player, session: body.session });

  for (let attempt = 0; ; attempt++) {
    /** @type {Response} */
    let response;
    try {
      response = await fetchFn(`${config.url}/api/event`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${config.token}` },
        body: payload,
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      return "unreachable";
    }
    if (response.status >= 200 && response.status < 300) return "accepted";
    if (response.status === 429) {
      if (attempt >= retries) return "limited";
      const seconds = Number(response.headers.get("retry-after"));
      const wait = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1000, MAX_WAIT_MS) : 1000;
      await sleep(wait);
      continue;
    }
    return "refused";
  }
}

/**
 * Hook mode: standard input in, nothing out. Returns what happened for tests and for
 * `check`; the command line ignores it.
 * @param {string} stdinText
 * @param {Record<string, string | undefined>} env
 * @param {SendDeps & { whoami?: () => string, home?: string }} [deps]
 * @returns {Promise<Outcome | "skipped">}
 */
export async function runHook(stdinText, env, deps = {}) {
  try {
    const configured = readConfig(env, deps.whoami, loadStored(deps.home));
    if (!configured.ok) return "skipped";
    let input;
    try {
      input = JSON.parse(stdinText);
    } catch {
      return "skipped";
    }
    const body = buildEvent(input, configured.config.player);
    if (!body) return "skipped";
    return await sendEvent(configured.config, body, deps);
  } catch {
    return "skipped";
  }
}

/**
 * The event of a git commit. A git hook gives the script nothing to read, so there is no input: the session is a
 * hash of a fixed word and the player, which only has to be the same every time.
 * @param {string} player
 * @returns {{ event: string, player: string, session: string }}
 */
export const buildCommitEvent = (player) => ({ event: "Commit", player, session: hashSession(`git-commit:${player}`) });

/**
 * Commit mode: no standard input, nothing printed, sent once with the short timeout. Never throws.
 * @param {Record<string, string | undefined>} env
 * @param {SendDeps & { whoami?: () => string, home?: string }} [deps]
 * @returns {Promise<Outcome | "skipped">}
 */
export async function runCommit(env, deps = {}) {
  try {
    const configured = readConfig(env, deps.whoami, loadStored(deps.home));
    if (!configured.ok) return "skipped";
    return await sendEvent(configured.config, buildCommitEvent(configured.config.player), deps);
  } catch {
    return "skipped";
  }
}

const isLocalHost = (/** @type {string} */ host) => ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);

/**
 * The settings to merge into ~/.claude/settings.json. Nothing is written.
 * @param {{ url: string, token: string, player: string, scriptPath: string }} options
 */
export function settingsSnippet({ url, token, player, scriptPath }) {
  const command = `node "${scriptPath}"`;
  return {
    env: { MARKET_URL: url, MARKET_TOKEN: token, MARKET_PLAYER: player },
    hooks: Object.fromEntries(HOOK_EVENTS.map((event) => [event, [{ hooks: [{ type: "command", command }] }]])),
  };
}

/**
 * A plain-words report of whether the connection works. Never contains the token.
 * @param {Record<string, string | undefined>} env
 * @param {SendDeps & { whoami?: () => string, home?: string }} [deps]
 * @returns {Promise<{ ok: boolean, lines: string[] }>}
 */
export async function check(env, deps = {}) {
  const configured = readConfig(env, deps.whoami, loadStored(deps.home));
  if (!configured.ok) return { ok: false, lines: [`Not set up: ${configured.reason}.`] };
  const { config } = configured;
  const lines = [`Market: ${config.url}`, `Player: ${config.player}`];
  const url = new URL(config.url);
  if (url.protocol === "http:" && !isLocalHost(url.hostname)) {
    lines.push("Warning: this address is plain http, so the token travels unencrypted. Use https if you can.");
  }
  const outcome = await sendEvent(config, { event: "Notification", player: config.player, session: hashSession("check") }, deps);
  /** @type {Record<Outcome, [string, boolean]>} */
  const answers = {
    accepted: ["It works: the market accepted the test event.", true],
    refused: ["The market refused the event. The token is probably wrong, or this is not the market server.", false],
    limited: ["The market is rate limiting you right now. Wait a few seconds and try again.", false],
    unreachable: ["The market did not answer. Check the address, your network and that the server is running.", false],
  };
  const [message, ok] = answers[outcome];
  lines.push(message);
  return { ok, lines };
}

const HOOK_MARKER = "# souk-market-hook";

/** @param {string[]} args @param {string} cwd @returns {string | undefined} */
function git(args, cwd) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return undefined;
  }
}

/** The line that makes git run the script after a commit. @param {string} home @param {string} [nodePath] */
export const hookLine = (home, nodePath = process.execPath) => `"${nodePath}" "${joinPath(configDir(home), "market-hook.mjs")}" commit >/dev/null 2>&1 || true`;

/** The whole post-commit file we write. @param {string} home @param {string} line */
const hookFileText = (home, line) =>
  `#!/bin/sh\n${HOOK_MARKER}: counts this commit on the market's tree. Remove it with: node "${joinPath(configDir(home), "market-hook.mjs")}" leave\n${line}\n`;

/** True only for a hook file that is exactly what `add-repo` writes (any node path), so a hook the player edited is never touched. @param {string} text */
export const isOurHook = (text) => {
  const lines = text.split("\n");
  return lines.length === 4 && lines[3] === "" && lines[0] === "#!/bin/sh" && /^# souk-market-hook: [^\n]*$/.test(lines[1] ?? "") && /^"[^"\n]+" "[^"\n]+market-hook\.mjs" commit >\/dev\/null 2>&1 \|\| true$/.test(lines[2] ?? "");
};

/** Where a repository's post-commit hook lives, or undefined when the path is no repository any more. @param {string} repo */
const hookFileOf = (repo) => {
  const dir = git(["rev-parse", "--git-path", "hooks"], repo);
  return dir ? joinPath(resolve(repo, dir), "post-commit") : undefined;
};

/**
 * Hooks one repository: writes `.git/hooks/post-commit` when there is none. An existing hook, or a repository with a hooks folder of its
 * own, is never touched: the line to add is printed instead. No git setting is changed.
 * @param {string} path
 * @param {{ home?: string, nodePath?: string }} [options]
 * @returns {{ ok: boolean, hooked: boolean, lines: string[] }}
 */
export function addRepo(path, options = {}) {
  const home = options.home ?? homedir();
  const top = git(["rev-parse", "--show-toplevel"], resolve(path));
  if (!top) return { ok: false, hooked: false, lines: [`${resolve(path)} is not a git repository.`] };
  if (!existsSync(joinPath(configDir(home), "market-hook.mjs"))) {
    return { ok: false, hooked: false, lines: ["The market is not joined on this machine yet: run the join command from the market page first."] };
  }
  const line = hookLine(home, options.nodePath);
  const own = git(["config", "--get", "core.hooksPath"], top);
  if (own) {
    return { ok: true, hooked: false, lines: [`${top}: this repository keeps its hooks in its own folder (${own}), so nothing was changed.`, `Add this line to its post-commit hook:`, line] };
  }
  const hooksDir = resolve(top, git(["rev-parse", "--git-path", "hooks"], top) ?? joinPath(".git", "hooks"));
  const file = joinPath(hooksDir, "post-commit");
  if (existsSync(file)) {
    if (readFileSync(file, "utf8").includes(HOOK_MARKER)) return { ok: true, hooked: true, lines: [`${top}: already hooked.`] };
    return { ok: true, hooked: false, lines: [`${top} already has a post-commit hook, so it was not changed.`, `Add this line to it:`, line] };
  }
  mkdirSync(hooksDir, { recursive: true });
  writeFileSync(file, hookFileText(home, line), { mode: 0o755 });
  chmodSync(file, 0o755);
  const stored = loadStored(home);
  if (stored) saveStored(home, { ...stored, repos: [...new Set([...(stored.repos ?? []), top])] });
  return { ok: true, hooked: true, lines: [`${top}: hooked. Its commits now light your bulb.`] };
}

/**
 * Joins the market with the one-use code from the market page: swaps the code for the token and the player's name, saves the script and
 * the settings in the player's own folder, hooks the current repository when there is one, and sends a test event. Safe to run again.
 * The token is never printed.
 * @param {{ url: string, code: string, cwd?: string, home?: string, nodePath?: string, skills?: boolean }} options
 * @param {SendDeps} [deps]
 * @returns {Promise<{ ok: boolean, lines: string[] }>}
 */
export async function join(options, deps = {}) {
  const fetchFn = deps.fetchFn ?? fetch;
  const home = options.home ?? homedir();
  let base;
  try {
    base = new URL(options.url);
    if (base.protocol !== "http:" && base.protocol !== "https:") throw new Error("protocol");
  } catch {
    return { ok: false, lines: ["--url must be the market's address, starting with http:// or https://."] };
  }
  const root = base.href.replace(/\/+$/, "");
  /** @type {string[]} */
  const lines = [];
  if (base.protocol === "http:" && !isLocalHost(base.hostname)) lines.push("Warning: this address is plain http, so the token travels unencrypted.");

  /** @type {{ token?: unknown, player?: unknown }} */
  let answer;
  try {
    const response = await fetchFn(`${root}/api/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: options.code }),
      redirect: "error",
      signal: AbortSignal.timeout(deps.timeoutMs ?? 5000),
    });
    if (response.status === 403) return { ok: false, lines: [...lines, "The code was not accepted: it is wrong, already used or older than 15 minutes. Copy a fresh command from the market page."] };
    if (response.status === 429) return { ok: false, lines: [...lines, "Too many tries. Wait a minute and run the command again."] };
    if (response.status === 404) return { ok: false, lines: [...lines, "This market does not offer joining (sign-in is not on). Ask the organizer."] };
    if (!response.ok) return { ok: false, lines: [...lines, `The market answered ${response.status}. Try again in a moment.`] };
    answer = /** @type {any} */ (await response.json());
  } catch {
    return { ok: false, lines: [...lines, "The market did not answer. Check the address, your network and that the server is running."] };
  }
  if (typeof answer?.token !== "string" || !answer.token || typeof answer?.player !== "string" || !answer.player) {
    return { ok: false, lines: [...lines, "The market's answer was not what a market sends."] };
  }

  /** @type {string} */
  let script;
  try {
    const response = await fetchFn(`${root}/hook/market-hook.mjs`, { redirect: "error", signal: AbortSignal.timeout(deps.timeoutMs ?? 5000) });
    script = response.ok ? await response.text() : "";
  } catch {
    script = "";
  }
  if (!script.startsWith("#!/usr/bin/env node")) return { ok: false, lines: [...lines, "Could not download the hook script from the market."] };

  const dir = configDir(home);
  mkdirSync(dir, { recursive: true });
  writeFileSync(joinPath(dir, "market-hook.mjs"), script, { mode: 0o644 });
  const before = loadStored(home);
  saveStored(home, { url: root, token: answer.token, player: answer.player, repos: before?.repos ?? [] });
  lines.push(`Joined as ${answer.player}. The settings are in ${dir}.`);

  const here = addRepo(options.cwd ?? process.cwd(), { home, ...(options.nodePath ? { nodePath: options.nodePath } : {}) });
  if (here.ok) lines.push(...here.lines);
  else lines.push("You are not inside a git repository, so none is hooked yet: run \"add-repo\" inside one.");

  if (options.skills !== false) lines.push(...installSkills(home, options.nodePath));

  const config = { url: root, token: answer.token, player: answer.player };
  const outcome = await sendEvent(config, { event: "Notification", player: answer.player, session: hashSession("join") }, deps);
  if (outcome === "accepted") lines.push("The market received a test event: you are connected.");
  else lines.push(`The test event did not get through (${outcome}). Run \"check\" to see why.`);
  return { ok: outcome === "accepted", lines };
}

const SKILL_MARKER = "<!-- souk-market-skill: written by the market hook script; remove this line to keep the file for yourself -->";
/** @type {("souk-rules" | "souk-check")[]} */
export const SKILL_NAMES = ["souk-rules", "souk-check"];

/** Where the two Claude skills live. @param {string} home */
export const skillsDir = (home = homedir()) => joinPath(home, ".claude", "skills");

/**
 * The text of one skill. It names exactly one command and nothing else.
 * @param {"souk-rules" | "souk-check"} name
 * @param {string} home
 * @param {string} [nodePath]
 */
export function skillText(name, home, nodePath = process.execPath) {
  const script = joinPath(configDir(home), "market-hook.mjs");
  const command = `"${nodePath}" "${script}" ${name === "souk-rules" ? "rules" : "doctor"}`;
  const [description, what] =
    name === "souk-rules"
      ? ["Explain the rules of Le Souk-Mercatino de Weihnachten, the Christmas market game, for example what the tree lights, elves and stalls mean. Use when asked how the market works.", "prints the market's rules. Explain them to the person in plain words and answer their question from them."]
      : ["Check the connection to the Christmas market (Le Souk-Mercatino de Weihnachten): settings, server and the hooked repositories. Use when the elf or the tree lights do not react.", "tests the connection and names every part that works or does not. Tell the person what it found and what to do about each problem."];
  return `---
name: ${name}
description: ${description}
allowed-tools: Bash(${command})
---
${SKILL_MARKER}

Run this one command and nothing else:

\`\`\`
${command}
\`\`\`

It ${what}
`;
}

/**
 * Writes the two skills, creating ~/.claude/skills when it is missing. A skill file that no longer holds our marker (the player took it over) is kept.
 * @param {string} home
 * @param {string} [nodePath]
 * @returns {string[]}
 */
export function installSkills(home, nodePath) {
  /** @type {string[]} */
  const lines = [];
  for (const name of SKILL_NAMES) {
    const dir = joinPath(skillsDir(home), name);
    const file = joinPath(dir, "SKILL.md");
    if (existsSync(file) && !readFileSync(file, "utf8").includes("souk-market-skill")) {
      lines.push(`The skill /${name} already exists and is not ours, so it was left alone.`);
      continue;
    }
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, skillText(name, home, nodePath));
    lines.push(`Skill /${name} installed.`);
  }
  return lines;
}

/** Removes the skills that still hold our marker. @param {string} home @returns {string[]} */
export function removeSkills(home) {
  /** @type {string[]} */
  const lines = [];
  for (const name of SKILL_NAMES) {
    const dir = joinPath(skillsDir(home), name);
    const file = joinPath(dir, "SKILL.md");
    if (!existsSync(file)) continue;
    if (readFileSync(file, "utf8").includes("souk-market-skill")) {
      rmSync(dir, { recursive: true, force: true });
      lines.push(`Skill /${name} removed.`);
    } else lines.push(`The skill /${name} is no longer ours, so it was left alone.`);
  }
  return lines;
}

/**
 * Prints the market's rules, fetched from the market itself.
 * @param {Record<string, string | undefined>} env
 * @param {SendDeps & { home?: string }} [deps]
 * @returns {Promise<{ ok: boolean, text: string }>}
 */
export async function rules(env, deps = {}) {
  const configured = readConfig(env, undefined, loadStored(deps.home));
  if (!configured.ok) return { ok: false, text: `Not set up: ${configured.reason}. Run the join command from the market page.` };
  try {
    const response = await (deps.fetchFn ?? fetch)(`${configured.config.url}/hook/rules.md`, { redirect: "error", signal: AbortSignal.timeout(deps.timeoutMs ?? 5000) });
    if (!response.ok) return { ok: false, text: `The market has no rules to show right now (it answered ${response.status}).` };
    return { ok: true, text: (await response.text()).trimEnd() };
  } catch {
    return { ok: false, text: "The market did not answer, so the rules cannot be shown. Check your network and try again." };
  }
}

/** Asks a yes/no question on the terminal (not on standard input: that is the script when piped). Defaults to yes, also without a terminal. @param {string} question */
export async function askYes(question) {
  try {
    const input = createReadStream("/dev/tty");
    await new Promise((done, fail) => {
      input.once("open", done);
      input.once("error", fail);
    });
    const rl = createInterface({ input, output: process.stdout });
    const answer = await new Promise((done) => rl.question(`${question} [Y/n] `, done));
    rl.close();
    input.destroy();
    return !/^n/i.test(String(answer).trim());
  } catch {
    return true;
  }
}

/**
 * Takes the market off this machine: removes the post-commit hooks that are exactly ours and the settings folder. Nothing else is touched.
 * @param {{ home?: string }} [options]
 * @returns {{ ok: boolean, lines: string[] }}
 */
export function leave(options = {}) {
  const home = options.home ?? homedir();
  const dir = configDir(home);
  /** @type {string[]} */
  const lines = [];
  for (const repo of loadStored(home)?.repos ?? []) {
    const file = existsSync(repo) ? hookFileOf(repo) : undefined;
    if (!file || !existsSync(file)) {
      lines.push(`${repo}: no hook there any more.`);
    } else if (isOurHook(readFileSync(file, "utf8"))) {
      rmSync(file);
      lines.push(`${repo}: hook removed.`);
    } else {
      lines.push(`${repo}: its post-commit hook is not exactly ours, so it was left alone. Remove the market line from it yourself.`);
    }
  }
  lines.push(...removeSkills(home));
  if (existsSync(dir)) {
    rmSync(dir, { recursive: true, force: true });
    lines.push(`Removed ${dir}.`);
  } else lines.push("Nothing was set up on this machine.");
  return { ok: true, lines };
}

/**
 * Names every part that is working or broken: the saved settings, the script, the connection and each repository. Never contains the token.
 * @param {Record<string, string | undefined>} env
 * @param {SendDeps & { whoami?: () => string, home?: string }} [deps]
 * @returns {Promise<{ ok: boolean, lines: string[] }>}
 */
export async function doctor(env, deps = {}) {
  const home = deps.home ?? homedir();
  const stored = loadStored(home);
  /** @type {string[]} */
  const lines = [];
  let ok = true;
  const fail = (/** @type {string} */ text) => {
    ok = false;
    lines.push(`PROBLEM: ${text}`);
  };
  if (!stored) fail("no settings saved: run the join command from the market page.");
  else lines.push(`OK: settings saved for ${stored.player ?? "?"} at ${stored.url ?? "?"}.`);
  if (existsSync(joinPath(configDir(home), "market-hook.mjs"))) lines.push("OK: the hook script is in place.");
  else fail("the hook script is missing from your settings folder: run the join command again.");

  const connection = await check(env, deps);
  lines.push(...connection.lines.map((l) => (connection.ok ? `OK: ${l}` : `PROBLEM: ${l}`)));
  if (!connection.ok) ok = false;

  const repos = stored?.repos ?? [];
  if (repos.length === 0) fail("no repository is hooked yet: run \"add-repo\" inside one.");
  for (const repo of repos) {
    const file = existsSync(repo) ? hookFileOf(repo) : undefined;
    if (!file || !existsSync(file)) fail(`${repo}: no post-commit hook (run "add-repo" there).`);
    else if (!readFileSync(file, "utf8").includes("market-hook.mjs")) fail(`${repo}: its post-commit hook does not run the market script (run "add-repo" there to see the line to add).`);
    else lines.push(`OK: ${repo} is hooked.`);
  }
  return { ok, lines };
}

/**
 * Settings from the environment, overridden by --url, --token and --player.
 * @param {Record<string, string | undefined>} env
 * @param {Record<string, string>} flags
 */
export function withFlags(env, flags) {
  return {
    ...env,
    ...(flags.url ? { MARKET_URL: flags.url } : {}),
    ...(flags.token ? { MARKET_TOKEN: flags.token } : {}),
    ...(flags.player ? { MARKET_PLAYER: flags.player } : {}),
  };
}

/** @param {string[]} args */
export function parseFlags(args) {
  /** @type {Record<string, string>} */
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg?.startsWith("--") && args[i + 1] !== undefined && !args[i + 1]?.startsWith("--")) {
      flags[arg.slice(2)] = /** @type {string} */ (args[i + 1]);
      i++;
    }
  }
  return flags;
}

const USAGE = `Usage:
  node market-hook.mjs setup --url <market url> --token <token> [--player <name>]
  node market-hook.mjs check [--url <market url> --token <token> --player <name>]
  node market-hook.mjs join --url <market url> --code <code from the market page> [--no-skills]
  node market-hook.mjs add-repo [path]      hook one more repository (default: the current one)
  node market-hook.mjs rules                print the market's rules
  node market-hook.mjs doctor               name everything that works or does not
  node market-hook.mjs leave                remove the hooks we wrote and the settings folder
  node market-hook.mjs commit          (run by a git post-commit hook; sends one Commit event, prints nothing)
Hook mode (no argument) is run by Claude Code, reads the hook input from standard input and prints nothing.`;

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (command === "setup") {
    const flags = parseFlags(rest);
    const configured = readConfig(withFlags(process.env, flags));
    if (!configured.ok) {
      console.error(`${configured.reason}.\n${USAGE}`);
      process.exitCode = 1;
      return;
    }
    const { config } = configured;
    console.log(JSON.stringify(settingsSnippet({ ...config, scriptPath: resolve(fileURLToPath(import.meta.url)) }), null, 2));
    console.error("\nMerge this into ~/.claude/settings.json (the \"env\" and \"hooks\" keys), then restart Claude Code. Nothing was written.");
    return;
  }
  if (command === "check") {
    const result = await check(withFlags(process.env, parseFlags(rest)));
    console.log(result.lines.join("\n"));
    process.exitCode = result.ok ? 0 : 1;
    return;
  }
  if (command === "join") {
    const flags = parseFlags(rest);
    if (!flags.url || !flags.code) {
      console.error(`join needs --url and --code.\n${USAGE}`);
      process.exitCode = 1;
      return;
    }
    const skills = rest.includes("--no-skills") ? false : await askYes("Install the two Claude skills /souk-rules and /souk-check (in ~/.claude/skills)?");
    const result = await join({ url: flags.url, code: flags.code, skills });
    console.log(result.lines.join("\n"));
    process.exitCode = result.ok ? 0 : 1;
    return;
  }
  if (command === "add-repo") {
    const result = addRepo(rest[0] && !rest[0].startsWith("--") ? rest[0] : process.cwd());
    console.log(result.lines.join("\n"));
    process.exitCode = result.ok ? 0 : 1;
    return;
  }
  if (command === "rules") {
    const result = await rules(withFlags(process.env, parseFlags(rest)));
    console.log(result.text);
    process.exitCode = result.ok ? 0 : 1;
    return;
  }
  if (command === "doctor") {
    const result = await doctor(withFlags(process.env, parseFlags(rest)));
    console.log(result.lines.join("\n"));
    process.exitCode = result.ok ? 0 : 1;
    return;
  }
  if (command === "leave") {
    console.log(leave().lines.join("\n"));
    return;
  }
  if (command === "commit") {
    // silent, never reads standard input (git gives it nothing), and the exit code is 0 whatever happens
    await runCommit(process.env);
    return;
  }
  if (command !== undefined) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  if (process.stdin.isTTY) {
    console.log(USAGE);
    return;
  }
  // Hook mode: silent, and the exit code is 0 whatever happens.
  await runHook(await readStdin(), process.env);
}

// Also when the script is piped into node (`curl ... | node - join`): there is no file path then.
const isEntryPoint = process.argv[1] === undefined || process.argv[1] === "-" || import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isEntryPoint) {
  main().catch(() => {}).finally(() => process.exit(process.exitCode ?? 0));
}
