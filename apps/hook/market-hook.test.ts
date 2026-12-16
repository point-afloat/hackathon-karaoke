import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { SKILL_NAMES, installSkills, removeSkills, rules, skillText, doctor, isOurHook, leave, addRepo, configDir, join as joinMarket, loadStored, saveStored, EVENT_NAMES, MAX_PLAYER_LENGTH, buildCommitEvent, buildEvent, check, runCommit, hashSession, HOOK_EVENTS, parseFlags, readConfig, withFlags, runHook, sendEvent, settingsSnippet } from "./market-hook.mjs";

const script = resolve(import.meta.dirname, "market-hook.mjs");
const config = { url: "https://market.example", token: "tok-1234567890", player: "Annika" };
const body = { event: "PostToolUse", player: "Annika", session: "abc" };
const noSleep = async () => {};

const reply = (status: number, headers: Record<string, string> = {}) => new Response("{}", { status, headers });

describe("readConfig", () => {
  const env = { MARKET_URL: "https://market.example/", MARKET_TOKEN: " tok ", MARKET_PLAYER: " Annika " };
  it("reads and cleans the settings", () => {
    expect(readConfig(env)).toEqual({ ok: true, config: { url: "https://market.example", token: "tok", player: "Annika" } });
  });
  it.each([
    ["no URL", { ...env, MARKET_URL: undefined }],
    ["a bad URL", { ...env, MARKET_URL: "market" }],
    ["a URL that is not http", { ...env, MARKET_URL: "file:///etc/passwd" }],
    ["no token", { ...env, MARKET_TOKEN: "  " }],
  ])("is not ok with %s", (_name, bad) => {
    expect(readConfig(bad).ok).toBe(false);
  });
  it("uses the operating-system user name when no player is set", () => {
    expect(readConfig({ ...env, MARKET_PLAYER: undefined }, () => "flo")).toMatchObject({ ok: true, config: { player: "flo" } });
  });
  it("cuts a long player name", () => {
    const result = readConfig({ ...env, MARKET_PLAYER: "x".repeat(100) });
    expect(result.ok && result.config.player).toHaveLength(MAX_PLAYER_LENGTH);
  });
  it("is not ok when there is no name at all", () => {
    expect(readConfig({ ...env, MARKET_PLAYER: undefined }, () => " ").ok).toBe(false);
  });
});

describe("buildEvent", () => {
  it("keeps exactly the event, the player and a hash of the session", () => {
    const input = { hook_event_name: "PostToolUse", session_id: "sess-secret", prompt: "my secret prompt", tool_input: { file_path: "/home/me/secret.txt" }, transcript_path: "/x" };
    const event = buildEvent(input, "Annika")!;
    expect(Object.keys(event).sort()).toEqual(["event", "player", "session"]);
    expect(event.session).toBe(hashSession("sess-secret"));
    expect(JSON.stringify(event)).not.toMatch(/sess-secret|secret prompt|secret\.txt/);
  });
  it("gives the same session value every time, and not the id", () => {
    const a = buildEvent({ hook_event_name: "Stop", session_id: "s1" }, "A")!;
    const b = buildEvent({ hook_event_name: "SessionEnd", session_id: "s1" }, "A")!;
    expect(a.session).toBe(b.session);
    expect(a.session).not.toBe("s1");
  });
  it.each([
    ["an unknown event", { hook_event_name: "Explode", session_id: "s" }],
    ["no session", { hook_event_name: "Stop" }],
    ["an empty session", { hook_event_name: "Stop", session_id: "" }],
    ["a string", "Stop"],
    ["null", null],
  ])("drops %s", (_name, input) => {
    expect(buildEvent(input, "A")).toBeUndefined();
  });
  it("knows the nine events of Claude Code, and Commit besides for the git hook", () => {
    expect(HOOK_EVENTS).toHaveLength(9);
    expect(HOOK_EVENTS).toContain("SubagentStop");
    expect(EVENT_NAMES).toHaveLength(10);
    expect(EVENT_NAMES).toContain("Commit");
  });
  it("does not take Commit from a hook input, only the git hook sends it", () => {
    expect(buildEvent({ hook_event_name: "Commit", session_id: "s" }, "A")).toBeUndefined();
  });
});

describe("sendEvent", () => {
  it("posts the body with the bearer token, without following redirects", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => (calls.push({ url, init }), reply(202))) as unknown as typeof fetch;
    expect(await sendEvent(config, body, { fetchFn, sleep: noSleep })).toBe("accepted");
    expect(calls[0]!.url).toBe("https://market.example/api/event");
    expect(calls[0]!.init.redirect).toBe("error");
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe(`Bearer ${config.token}`);
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual(body);
  });

  it("does not retry a refusal", async () => {
    let n = 0;
    const fetchFn = (async () => (n++, reply(401))) as unknown as typeof fetch;
    expect(await sendEvent(config, { ...body, event: "SessionStart" }, { fetchFn, sleep: noSleep })).toBe("refused");
    expect(n).toBe(1);
  });

  it("retries a limited session start, waiting Retry-After (at most 2 s)", async () => {
    const answers = [reply(429, { "retry-after": "30" }), reply(202)];
    const waits: number[] = [];
    const fetchFn = (async () => answers.shift()!) as unknown as typeof fetch;
    const outcome = await sendEvent(config, { ...body, event: "SessionStart" }, { fetchFn, sleep: async (ms) => void waits.push(ms) });
    expect(outcome).toBe("accepted");
    expect(waits).toEqual([2000]);
  });

  it("gives up after two retries", async () => {
    let n = 0;
    const fetchFn = (async () => (n++, reply(429))) as unknown as typeof fetch;
    expect(await sendEvent(config, { ...body, event: "SessionEnd" }, { fetchFn, sleep: noSleep })).toBe("limited");
    expect(n).toBe(3);
  });

  it("sends a limited tool call only once", async () => {
    let n = 0;
    const fetchFn = (async () => (n++, reply(429))) as unknown as typeof fetch;
    expect(await sendEvent(config, body, { fetchFn, sleep: noSleep })).toBe("limited");
    expect(n).toBe(1);
  });

  it("reports an unreachable server instead of throwing", async () => {
    const fetchFn = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await sendEvent(config, body, { fetchFn })).toBe("unreachable");
  });

  describe("against a server that never answers", () => {
    let hung: Server | undefined;
    afterEach(async () => {
      hung?.closeAllConnections();
      await new Promise((done) => hung?.close(done));
      hung = undefined;
    });
    it("gives up after the timeout", async () => {
      hung = createServer(() => {}); // never responds
      await new Promise<void>((done) => hung!.listen(0, "127.0.0.1", done));
      const port = (hung.address() as { port: number }).port;
      const started = Date.now();
      const outcome = await sendEvent({ ...config, url: `http://127.0.0.1:${port}` }, body, { timeoutMs: 150 });
      expect(outcome).toBe("unreachable");
      expect(Date.now() - started).toBeLessThan(1500);
    });
  });
});

describe("runHook", () => {
  const env = { MARKET_URL: "https://market.example", MARKET_TOKEN: "tok", MARKET_PLAYER: "Annika" };
  const input = JSON.stringify({ hook_event_name: "SessionStart", session_id: "s1", prompt: "secret" });
  it("sends the event it was given", async () => {
    const seen: string[] = [];
    const fetchFn = (async (_url: string, init: RequestInit) => (seen.push(init.body as string), reply(202))) as unknown as typeof fetch;
    expect(await runHook(input, env, { fetchFn })).toBe("accepted");
    expect(JSON.parse(seen[0]!)).toEqual({ event: "SessionStart", player: "Annika", session: hashSession("s1") });
  });
  it.each([
    ["no settings", input, {}],
    ["input that is not JSON", "{nope", env],
    ["an unknown event", JSON.stringify({ hook_event_name: "Explode", session_id: "s" }), env],
  ])("skips %s without calling the network", async (_name, text, usedEnv) => {
    let n = 0;
    const fetchFn = (async () => (n++, reply(202))) as unknown as typeof fetch;
    expect(await runHook(text, usedEnv, { fetchFn })).toBe("skipped");
    expect(n).toBe(0);
  });
  it("does not throw when fetch blows up", async () => {
    const fetchFn = (async () => {
      throw new Error("boom");
    }) as unknown as typeof fetch;
    await expect(runHook(input, env, { fetchFn })).resolves.toBe("unreachable");
  });
});

describe("settingsSnippet", () => {
  it("has the env block and a command hook for every event", () => {
    const snippet = settingsSnippet({ ...config, scriptPath: "/my dir/market-hook.mjs" });
    expect(snippet.env).toEqual({ MARKET_URL: config.url, MARKET_TOKEN: config.token, MARKET_PLAYER: "Annika" });
    expect(Object.keys(snippet.hooks)).toEqual([...HOOK_EVENTS]);
    for (const entries of Object.values(snippet.hooks)) {
      expect(entries).toEqual([{ hooks: [{ type: "command", command: 'node "/my dir/market-hook.mjs"' }] }]);
    }
  });
});

describe("parseFlags", () => {
  it("reads --name value pairs", () => {
    expect(parseFlags(["--url", "https://x", "--token", "t", "--player", "A B"])).toEqual({ url: "https://x", token: "t", player: "A B" });
  });
});

describe("withFlags", () => {
  it("lets flags override the environment", () => {
    expect(withFlags({ MARKET_URL: "a", MARKET_TOKEN: "b" }, { url: "c" })).toEqual({ MARKET_URL: "c", MARKET_TOKEN: "b" });
  });
});

describe("check", () => {
  const env = { MARKET_URL: "https://market.example", MARKET_TOKEN: "tok-very-secret", MARKET_PLAYER: "Annika" };
  const fetchWith = (status: number) => (async () => reply(status)) as unknown as typeof fetch;
  it.each([
    [202, true, /works/],
    [401, false, /token/],
    [429, false, /rate limiting/],
  ])("answers %i in plain words and never shows the token", async (status, ok, text) => {
    const result = await check(env, { fetchFn: fetchWith(status), sleep: noSleep });
    expect(result.ok).toBe(ok);
    expect(result.lines.join("\n")).toMatch(text);
    expect(result.lines.join("\n")).not.toContain("tok-very-secret");
  });
  it("says when the server is unreachable", async () => {
    const fetchFn = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    const result = await check(env, { fetchFn });
    expect(result.ok).toBe(false);
    expect(result.lines.join("\n")).toMatch(/did not answer/);
  });
  it("warns about plain http to a non-local host, but not to localhost", async () => {
    const remote = await check({ ...env, MARKET_URL: "http://market.example" }, { fetchFn: fetchWith(202) });
    expect(remote.lines.join("\n")).toMatch(/plain http/);
    const local = await check({ ...env, MARKET_URL: "http://localhost:8080" }, { fetchFn: fetchWith(202) });
    expect(local.lines.join("\n")).not.toMatch(/plain http/);
  });
  it("says what is missing", async () => {
    const result = await check({}, {});
    expect(result.ok).toBe(false);
    expect(result.lines[0]).toMatch(/MARKET_URL/);
  });
});

// The real script as Claude Code would run it.
function runScript(args: string[], stdin: string | undefined, env: Record<string, string>, cwd?: string) {
  return new Promise<{ code: number | null; stdout: string; stderr: string }>((done) => {
    const child = spawn(process.execPath, [script, ...args], { env: { PATH: process.env.PATH ?? "", ...env }, cwd, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (c) => (stdout += c));
    child.stderr.on("data", (c) => (stderr += c));
    child.on("close", (code) => done({ code, stdout, stderr }));
    child.stdin.end(stdin ?? "");
  });
}

describe("the command line", () => {
  const hookInput = JSON.stringify({ hook_event_name: "SessionStart", session_id: "s1" });
  const refused = { MARKET_URL: "http://127.0.0.1:1", MARKET_TOKEN: "tok-secret", MARKET_PLAYER: "A" };

  it.each([
    ["no settings", hookInput, {}],
    ["a server that is not there", hookInput, refused],
    ["input that is not JSON", "{nope", refused],
    ["empty input", "", refused],
    ["an unknown event", JSON.stringify({ hook_event_name: "Explode", session_id: "s" }), refused],
  ])("hook mode prints nothing and exits 0 with %s", async (_name, stdin, env) => {
    const result = await runScript([], stdin, env);
    expect(result).toEqual({ code: 0, stdout: "", stderr: "" });
  });

  it("setup prints valid JSON with nine hooks and writes no file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "hook-setup-"));
    const result = await runScript(["setup", "--url", "https://market.example", "--token", "abc", "--player", "Annika"], undefined, {}, dir);
    expect(result.code).toBe(0);
    const snippet = JSON.parse(result.stdout);
    expect(Object.keys(snippet.hooks)).toHaveLength(9);
    expect(snippet.hooks.SessionStart[0].hooks[0].command).toContain(script);
    expect(snippet.env.MARKET_PLAYER).toBe("Annika");
    expect(readdirSync(dir)).toEqual([]);
    expect(existsSync(join(dir, ".claude"))).toBe(false);
  });

  it("setup without a URL says what is missing and exits 1", async () => {
    const result = await runScript(["setup"], undefined, {});
    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/MARKET_URL/);
  });

  it("check takes the settings from flags too", async () => {
    const result = await runScript(["check", "--url", "http://127.0.0.1:1", "--token", "tok-secret"], undefined, {});
    expect(result.stdout).toMatch(/did not answer/);
    expect(result.stdout + result.stderr).not.toContain("tok-secret");
  });

  it("check reports an unreachable server, exits 1 and does not print the token", async () => {
    const result = await runScript(["check"], undefined, refused);
    expect(result.code).toBe(1);
    expect(result.stdout).toMatch(/did not answer/);
    expect(result.stdout + result.stderr).not.toContain("tok-secret");
  });
});

describe("commit mode", () => {
  it("builds exactly the event, the player and a stable hash, with nothing of the commit", () => {
    const event = buildCommitEvent("Annika");
    expect(Object.keys(event).sort()).toEqual(["event", "player", "session"]);
    expect(event.event).toBe("Commit");
    expect(event.session).toBe(buildCommitEvent("Annika").session);
    expect(event.session).not.toBe(buildCommitEvent("Ben").session);
    expect(event.session).toMatch(/^[0-9a-f]{32}$/);
  });

  it("sends one Commit with only those three keys, once, even when the server says 429", async () => {
    const sent: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      sent.push({ url, init });
      return reply(429, { "retry-after": "1" });
    }) as unknown as typeof fetch;
    const outcome = await runCommit({ MARKET_URL: config.url, MARKET_TOKEN: config.token, MARKET_PLAYER: "Annika" }, { fetchFn, sleep: noSleep });
    expect(outcome).toBe("limited");
    expect(sent).toHaveLength(1);
    const posted = JSON.parse(String(sent[0]!.init.body));
    expect(Object.keys(posted).sort()).toEqual(["event", "player", "session"]);
    expect(posted).toMatchObject({ event: "Commit", player: "Annika" });
  });

  it("skips without settings and never throws", async () => {
    expect(await runCommit({}, {})).toBe("skipped");
    expect(await runCommit({ MARKET_URL: config.url, MARKET_TOKEN: "t", MARKET_PLAYER: "A" }, { fetchFn: (async () => { throw new Error("boom"); }) as unknown as typeof fetch })).toBe("unreachable");
  });
});

describe("the command line in commit mode", () => {
  let server: Server | undefined;
  afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

  const listen = (status: number, received: { auth?: string; body?: string }[]) =>
    new Promise<string>((done) => {
      server = createServer((req, res) => {
        let text = "";
        req.on("data", (c) => (text += c));
        req.on("end", () => {
          received.push({ ...(req.headers.authorization ? { auth: req.headers.authorization } : {}), body: text });
          res.writeHead(status).end("{}");
        });
      }).listen(0, "127.0.0.1", () => done(`http://127.0.0.1:${(server!.address() as { port: number }).port}`));
    });

  // standard input is left open and never written to: a script that waited for it would hang until the test timed out
  const runOpenStdin = (args: string[], env: Record<string, string>) =>
    new Promise<{ code: number | null; stdout: string; stderr: string }>((done) => {
      const child = spawn(process.execPath, [script, ...args], { env: { PATH: process.env.PATH ?? "", ...env }, stdio: ["pipe", "pipe", "pipe"] });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (c) => (stdout += c));
      child.stderr.on("data", (c) => (stderr += c));
      child.on("close", (code) => done({ code, stdout, stderr }));
    });

  it("posts one Commit without reading standard input, prints nothing and exits 0", async () => {
    const received: { auth?: string; body?: string }[] = [];
    const url = await listen(202, received);
    const result = await runOpenStdin(["commit"], { MARKET_URL: url, MARKET_TOKEN: "tok-secret", MARKET_PLAYER: "Annika" });
    expect(result).toEqual({ code: 0, stdout: "", stderr: "" });
    expect(received).toHaveLength(1);
    expect(received[0]!.auth).toBe("Bearer tok-secret");
    expect(JSON.parse(received[0]!.body!)).toEqual({ event: "Commit", player: "Annika", session: buildCommitEvent("Annika").session });
  });

  it("exits 0 and prints nothing when the market refuses, limits or is not there", async () => {
    for (const status of [401, 429, 500]) {
      await new Promise<void>((done) => (server ? server.close(() => done()) : done()));
      const url = await listen(status, []);
      expect(await runOpenStdin(["commit"], { MARKET_URL: url, MARKET_TOKEN: "t", MARKET_PLAYER: "A" })).toEqual({ code: 0, stdout: "", stderr: "" });
    }
    expect(await runOpenStdin(["commit"], { MARKET_URL: "http://127.0.0.1:1", MARKET_TOKEN: "t", MARKET_PLAYER: "A" })).toEqual({ code: 0, stdout: "", stderr: "" });
    expect(await runOpenStdin(["commit"], {})).toEqual({ code: 0, stdout: "", stderr: "" });
  });

  it("gives up within the short timeout when the market never answers", async () => {
    const hang = createServer(() => {});
    await new Promise<void>((done) => hang.listen(0, "127.0.0.1", done));
    const started = Date.now();
    const result = await runOpenStdin(["commit"], { MARKET_URL: `http://127.0.0.1:${(hang.address() as { port: number }).port}`, MARKET_TOKEN: "t", MARKET_PLAYER: "A" });
    hang.closeAllConnections();
    await new Promise<void>((done) => hang.close(() => done()));
    expect(result.code).toBe(0);
    expect(Date.now() - started).toBeLessThan(4000);
  });
});

describe("saved settings", () => {
  const home = () => mkdtempSync(join(tmpdir(), "souk-home-"));
  it("are used when the environment has none, and the environment wins", () => {
    const stored = { url: "https://m.example", token: "stored-tok", player: "Annika" };
    expect(readConfig({}, () => "x", stored)).toEqual({ ok: true, config: { url: "https://m.example", token: "stored-tok", player: "Annika" } });
    expect(readConfig({ MARKET_TOKEN: "env-tok" }, () => "x", stored)).toMatchObject({ ok: true, config: { token: "env-tok" } });
  });
  it("are saved readable only by the player and read back; a missing or broken file gives nothing", () => {
    const h = home();
    expect(loadStored(h)).toBeUndefined();
    saveStored(h, { url: "https://m.example", token: "t", player: "A" });
    expect(statSync(join(configDir(h), "market.json")).mode & 0o777).toBe(0o600);
    expect(loadStored(h)).toMatchObject({ player: "A" });
    writeFileSync(join(configDir(h), "market.json"), "{nope");
    expect(loadStored(h)).toBeUndefined();
  });
});

describe("addRepo", () => {
  const setup = () => {
    const home = mkdtempSync(join(tmpdir(), "souk-home-"));
    mkdirSync(configDir(home), { recursive: true });
    writeFileSync(join(configDir(home), "market-hook.mjs"), "x");
    saveStored(home, { url: "https://m.example", token: "t", player: "A" });
    const repo = mkdtempSync(join(tmpdir(), "souk-repo-"));
    execFileSync("git", ["init", "-q", repo]);
    return { home, repo };
  };
  it("writes an executable post-commit hook that runs the saved script, and changes no git setting", () => {
    const { home, repo } = setup();
    const result = addRepo(repo, { home, nodePath: "/usr/bin/node" });
    expect(result.hooked).toBe(true);
    const file = join(repo, ".git", "hooks", "post-commit");
    expect(statSync(file).mode & 0o111).not.toBe(0);
    expect(readFileSync(file, "utf8")).toContain(`"/usr/bin/node" "${join(configDir(home), "market-hook.mjs")}" commit`);
    expect(readFileSync(join(repo, ".git", "config"), "utf8")).not.toMatch(/hooksPath/);
    expect(loadStored(home)?.repos).toHaveLength(1);
  });
  it("is safe to run twice and never overwrites a hook of the repository", () => {
    const { home, repo } = setup();
    addRepo(repo, { home });
    expect(addRepo(repo, { home }).lines.join()).toMatch(/already hooked/);
    const other = mkdtempSync(join(tmpdir(), "souk-repo-"));
    execFileSync("git", ["init", "-q", other]);
    writeFileSync(join(other, ".git", "hooks", "post-commit"), "#!/bin/sh\necho mine\n", { mode: 0o755 });
    const result = addRepo(other, { home });
    expect(result.hooked).toBe(false);
    expect(readFileSync(join(other, ".git", "hooks", "post-commit"), "utf8")).toBe("#!/bin/sh\necho mine\n");
    expect(result.lines.join("\n")).toContain("market-hook.mjs");
  });
  it("leaves a repository with its own hooks folder alone and says what to add", () => {
    const { home, repo } = setup();
    execFileSync("git", ["config", "core.hooksPath", ".githooks"], { cwd: repo });
    const result = addRepo(repo, { home });
    expect(result.hooked).toBe(false);
    expect(existsSync(join(repo, ".githooks"))).toBe(false);
    expect(result.lines.join("\n")).toMatch(/\.githooks/);
  });
  it("refuses a folder that is no repository, and a machine that has not joined", () => {
    const { home } = setup();
    expect(addRepo(mkdtempSync(join(tmpdir(), "souk-plain-")), { home }).ok).toBe(false);
    const { repo } = setup();
    expect(addRepo(repo, { home: mkdtempSync(join(tmpdir(), "souk-empty-")) }).lines.join()).toMatch(/not joined/);
  });
});

describe("join", () => {
  const scriptText = "#!/usr/bin/env node\n// the script\n";
  const answers = (join: { status: number; body?: unknown }, event = 202) =>
    (async (url: string) => {
      if (url.endsWith("/api/join")) return new Response(JSON.stringify(join.body ?? {}), { status: join.status });
      if (url.endsWith("/hook/market-hook.mjs")) return new Response(scriptText);
      return new Response("{}", { status: event });
    }) as unknown as typeof fetch;
  const fresh = () => {
    const home = mkdtempSync(join(tmpdir(), "souk-home-"));
    const repo = mkdtempSync(join(tmpdir(), "souk-repo-"));
    execFileSync("git", ["init", "-q", repo]);
    return { home, repo };
  };

  it("swaps the code, saves script and settings, hooks the repository, tests the connection and never prints the token", async () => {
    const { home, repo } = fresh();
    const result = await joinMarket({ url: "https://m.example/", code: "K7QX-92MD", home, cwd: repo }, { fetchFn: answers({ status: 200, body: { token: "secret-team-token", player: "annika" } }) });
    expect(result.ok).toBe(true);
    expect(result.lines.join("\n")).toMatch(/Joined as annika/);
    expect(result.lines.join("\n")).toMatch(/you are connected/);
    expect(result.lines.join("\n")).not.toContain("secret-team-token");
    expect(readFileSync(join(configDir(home), "market-hook.mjs"), "utf8")).toBe(scriptText);
    expect(loadStored(home)).toMatchObject({ url: "https://m.example", token: "secret-team-token", player: "annika" });
    expect(existsSync(join(repo, ".git", "hooks", "post-commit"))).toBe(true);
  });
  it("joins without a repository and says so", async () => {
    const { home } = fresh();
    const result = await joinMarket({ url: "https://m.example", code: "c", home, cwd: mkdtempSync(join(tmpdir(), "souk-plain-")) }, { fetchFn: answers({ status: 200, body: { token: "t", player: "a" } }) });
    expect(result.ok).toBe(true);
    expect(result.lines.join("\n")).toMatch(/not inside a git repository/);
  });
  it.each([
    [403, /not accepted/],
    [429, /Too many/],
    [404, /does not offer joining/],
    [500, /500/],
  ])("explains a %s answer and saves nothing", async (status, text) => {
    const { home } = fresh();
    const result = await joinMarket({ url: "https://m.example", code: "c", home }, { fetchFn: answers({ status }) });
    expect(result.ok).toBe(false);
    expect(result.lines.join("\n")).toMatch(text);
    expect(loadStored(home)).toBeUndefined();
  });
  it("reports an unreachable market, a bad address, and a test event that fails", async () => {
    const { home } = fresh();
    const down = (async () => { throw new Error("down"); }) as unknown as typeof fetch;
    expect((await joinMarket({ url: "https://m.example", code: "c", home }, { fetchFn: down })).lines.join()).toMatch(/did not answer/);
    expect((await joinMarket({ url: "market", code: "c", home })).ok).toBe(false);
    const result = await joinMarket({ url: "https://m.example", code: "c", home, cwd: home }, { fetchFn: answers({ status: 200, body: { token: "t", player: "a" } }, 401) });
    expect(result.ok).toBe(false);
    expect(result.lines.join()).toMatch(/test event did not get through/);
  });
});

describe("leave and doctor", () => {
  const joined = async () => {
    const home = mkdtempSync(join(tmpdir(), "souk-home-"));
    const repo = mkdtempSync(join(tmpdir(), "souk-repo-"));
    execFileSync("git", ["init", "-q", repo]);
    mkdirSync(configDir(home), { recursive: true });
    writeFileSync(join(configDir(home), "market-hook.mjs"), "x");
    saveStored(home, { url: "https://m.example", token: "secret-team-token", player: "annika" });
    addRepo(repo, { home });
    return { home, repo, file: join(repo, ".git", "hooks", "post-commit") };
  };
  const ok202 = (async () => new Response("{}", { status: 202 })) as unknown as typeof fetch;

  it("knows exactly its own hook file", () => {
    const line = '"/usr/bin/node" "/h/.config/souk/market-hook.mjs" commit >/dev/null 2>&1 || true';
    expect(isOurHook(`#!/bin/sh\n# souk-market-hook: x\n${line}\n`)).toBe(true);
    expect(isOurHook(`#!/bin/sh\n# souk-market-hook: x\n${line}\necho more\n`)).toBe(false);
    expect(isOurHook(`#!/bin/sh\n${line}\n`)).toBe(false);
  });
  it("leave removes our hook and the folder", async () => {
    const { home, file } = await joined();
    const result = leave({ home });
    expect(existsSync(file)).toBe(false);
    expect(existsSync(configDir(home))).toBe(false);
    expect(result.lines.join("\n")).toMatch(/hook removed/);
  });
  it("leave keeps a hook the player has edited, and says so", async () => {
    const { home, file } = await joined();
    writeFileSync(file, readFileSync(file, "utf8") + "echo mine\n");
    const result = leave({ home });
    expect(existsSync(file)).toBe(true);
    expect(result.lines.join("\n")).toMatch(/left alone/);
    expect(existsSync(configDir(home))).toBe(false);
  });
  it("leave on a clean machine says nothing was set up", () => {
    expect(leave({ home: mkdtempSync(join(tmpdir(), "souk-empty-")) }).lines.join()).toMatch(/Nothing was set up/);
  });
  it("doctor reports all fine, without the token", async () => {
    const { home, repo } = await joined();
    const result = await doctor({}, { home, fetchFn: ok202 });
    expect(result.ok).toBe(true);
    expect(result.lines.join("\n")).toContain(`OK: ${repo} is hooked.`);
    expect(result.lines.join("\n")).not.toContain("secret-team-token");
  });
  it("doctor names each failing part", async () => {
    const { home, repo, file } = await joined();
    rmSync(file);
    rmSync(join(configDir(home), "market-hook.mjs"));
    const down = (async () => { throw new Error("down"); }) as unknown as typeof fetch;
    const result = await doctor({}, { home, fetchFn: down });
    const text = result.lines.join("\n");
    expect(result.ok).toBe(false);
    expect(text).toMatch(/script is missing/);
    expect(text).toMatch(/did not answer/);
    expect(text).toContain(`${repo}: no post-commit hook`);
    expect(text).not.toContain("secret-team-token");
    expect((await doctor({}, { home: mkdtempSync(join(tmpdir(), "souk-empty-")), fetchFn: ok202 })).lines.join("\n")).toMatch(/no settings saved/);
  });
});

describe("piped into node", () => {
  it("runs the command when the script comes from standard input, as in the join one-liner", async () => {
    const home = mkdtempSync(join(tmpdir(), "souk-home-"));
    const result = await new Promise<{ code: number | null; stdout: string }>((done) => {
      const child = spawn(process.execPath, ["--input-type=module", "-", "doctor"], { env: { PATH: process.env.PATH ?? "", HOME: home, USERPROFILE: home } });
      let stdout = "";
      child.stdout.on("data", (c) => (stdout += c));
      child.on("close", (code) => done({ code, stdout }));
      child.stdin.end(readFileSync(script));
    });
    expect(result.stdout).toMatch(/no settings saved/);
    expect(result.code).toBe(1);
  });
});

describe("the Claude skills", () => {
  const joinWith = (home: string, skills?: boolean) =>
    joinMarket({ url: "https://m.example", code: "c", home, cwd: home, ...(skills === undefined ? {} : { skills }) }, {
      fetchFn: (async (url: string) => (url.endsWith("/api/join") ? new Response(JSON.stringify({ token: "t", player: "a" })) : url.endsWith(".mjs") ? new Response("#!/usr/bin/env node\n") : new Response("{}", { status: 202 }))) as unknown as typeof fetch,
    });
  const skillFile = (home: string, name: string) => join(home, ".claude", "skills", name, "SKILL.md");

  it("join installs both, creating ~/.claude/skills when it is missing", async () => {
    const home = mkdtempSync(join(tmpdir(), "souk-home-"));
    expect(existsSync(join(home, ".claude"))).toBe(false);
    await joinWith(home);
    for (const name of SKILL_NAMES) expect(readFileSync(skillFile(home, name), "utf8")).toMatch(new RegExp(`^---\\nname: ${name}\\n`));
  });
  it("join installs none with a no, and the settings still work", async () => {
    const home = mkdtempSync(join(tmpdir(), "souk-home-"));
    const result = await joinWith(home, false);
    expect(result.ok).toBe(true);
    expect(existsSync(join(home, ".claude"))).toBe(false);
  });
  it("each skill names only its one command", () => {
    const rulesSkill = skillText("souk-rules", "/h", "/usr/bin/node");
    const checkSkill = skillText("souk-check", "/h", "/usr/bin/node");
    expect(rulesSkill).toContain('allowed-tools: Bash("/usr/bin/node" "/h/.config/souk/market-hook.mjs" rules)');
    expect(checkSkill).toContain('allowed-tools: Bash("/usr/bin/node" "/h/.config/souk/market-hook.mjs" doctor)');
    expect(rulesSkill).not.toMatch(/doctor|leave|add-repo/);
    expect(checkSkill).not.toMatch(/ rules|leave|add-repo/);
  });
  it("are replaced while ours, kept once the player took them over, and removed by leave", async () => {
    const home = mkdtempSync(join(tmpdir(), "souk-home-"));
    installSkills(home);
    writeFileSync(skillFile(home, "souk-rules"), "my own skill\n");
    expect(installSkills(home).join()).toMatch(/not ours/);
    expect(readFileSync(skillFile(home, "souk-rules"), "utf8")).toBe("my own skill\n");
    expect(readFileSync(skillFile(home, "souk-check"), "utf8")).toContain("souk-market-skill");
    const result = leave({ home });
    expect(existsSync(skillFile(home, "souk-check"))).toBe(false);
    expect(existsSync(skillFile(home, "souk-rules"))).toBe(true);
    expect(result.lines.join("\n")).toMatch(/no longer ours/);
    expect(removeSkills(home).join()).toMatch(/no longer ours/);
  });
});

describe("rules", () => {
  const stored = () => {
    const home = mkdtempSync(join(tmpdir(), "souk-home-"));
    saveStored(home, { url: "https://m.example", token: "secret-team-token", player: "a" });
    return home;
  };
  it("prints the text the market serves", async () => {
    const fetchFn = (async (url: string) => new Response(url.endsWith("/hook/rules.md") ? "# Rules\nBe cozy.\n" : "", { status: 200 })) as unknown as typeof fetch;
    expect(await rules({}, { home: stored(), fetchFn })).toEqual({ ok: true, text: "# Rules\nBe cozy." });
  });
  it("says clearly when the market is unreachable, has no rules, or is not set up", async () => {
    const down = (async () => { throw new Error("down"); }) as unknown as typeof fetch;
    const a = await rules({}, { home: stored(), fetchFn: down });
    expect(a.ok).toBe(false);
    expect(a.text).toMatch(/did not answer/);
    expect(a.text).not.toContain("secret-team-token");
    expect((await rules({}, { home: stored(), fetchFn: (async () => new Response("", { status: 404 })) as unknown as typeof fetch })).text).toMatch(/404/);
    expect((await rules({}, { home: mkdtempSync(join(tmpdir(), "souk-empty-")) })).text).toMatch(/Not set up/);
  });
});
