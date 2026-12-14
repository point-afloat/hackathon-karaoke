import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// The Python setup script, run for real against a throw-away home folder, a throw-away git repository and a local server that records
// what it is sent. Nothing here touches the real home folder.
const template = readFileSync(resolve(import.meta.dirname, "market-setup.py"), "utf8");
const TOKEN = "tok-1234567890";
const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 32);

type Seen = { event: string; player: string; session: string; auth: string | undefined };
let server: Server | undefined;
let seen: Seen[] = [];
let status = 202;
let home = "";
let repo = "";
let file = "";

const python = (() => {
  try {
    execFileSync("python3", ["--version"]);
    return "python3";
  } catch {
    return undefined;
  }
})();
const describePython = python ? describe : describe.skip;

async function startServer(): Promise<string> {
  server = createServer((req, res) => {
    let text = "";
    req.on("data", (c) => (text += c));
    req.on("end", () => {
      seen.push({ ...JSON.parse(text), auth: req.headers.authorization });
      res.writeHead(status).end("{}");
    });
  });
  await new Promise<void>((done) => server!.listen(0, "127.0.0.1", done));
  return `http://127.0.0.1:${(server!.address() as { port: number }).port}`;
}

function render(url: string, player = "annika") {
  file = join(home, "downloads", "souk-setup.py");
  mkdirSync(join(home, "downloads"), { recursive: true });
  writeFileSync(file, template.replace('"@@MARKET_URL@@"', JSON.stringify(url)).replace('"@@MARKET_TOKEN@@"', JSON.stringify(TOKEN)).replace('"@@MARKET_PLAYER@@"', JSON.stringify(player)));
}

const run = (args: string[] = [], cwd = repo, input?: string) =>
  new Promise<{ code: number; out: string }>((done) => {
    const child = execFile(python!, [file, ...args], { cwd, env: { ...process.env, HOME: home, USERPROFILE: home } }, (error, stdout, stderr) =>
      done({ code: error ? ((error as { code?: number }).code ?? 1) : 0, out: stdout + stderr }),
    );
    if (input !== undefined) child.stdin!.end(input);
  });

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "souk-home-"));
  repo = join(home, "repo");
  mkdirSync(repo);
  execFileSync("git", ["init", "-q"], { cwd: repo });
  seen = [];
  status = 202;
});
afterEach(async () => {
  await new Promise<void>((done) => (server ? server.close(() => done()) : done()));
  server = undefined;
  rmSync(home, { recursive: true, force: true });
});

describePython("setup", () => {
  it("copies itself into the player's folder (readable only by them), hooks the repository, hooks Claude Code and sends a test event", async () => {
    render(await startServer());
    const result = await run();
    expect(result.code).toBe(0);
    expect(result.out).toContain("you are connected");
    expect(result.out).not.toContain(TOKEN); // the token is never printed
    const copy = join(home, ".config", "souk", "souk-hook.py");
    expect(existsSync(copy)).toBe(true);
    if (process.platform !== "win32") expect(statSync(copy).mode & 0o777).toBe(0o600);
    const hook = readFileSync(join(repo, ".git", "hooks", "post-commit"), "utf8");
    expect(hook).toMatch(/^#!\/bin\/sh\n# souk-market-hook: /);
    expect(hook).toContain("souk-hook.py\" commit >/dev/null 2>&1 || true");
    const settings = JSON.parse(readFileSync(join(home, ".claude", "settings.json"), "utf8"));
    for (const event of ["SessionStart", "UserPromptSubmit", "PostToolUse", "Notification", "Stop", "StopFailure", "SubagentStart", "SubagentStop", "SessionEnd"]) {
      expect(settings.hooks[event][0].hooks[0].command).toContain("souk-hook.py\" hook");
    }
    expect(seen).toEqual([{ event: "Notification", player: "annika", session: hash("setup"), auth: `Bearer ${TOKEN}` }]);
  });

  it("is safe to run again: nothing is added twice", async () => {
    render(await startServer());
    await run();
    await run();
    const settings = JSON.parse(readFileSync(join(home, ".claude", "settings.json"), "utf8"));
    expect(settings.hooks.Stop).toHaveLength(1);
    expect(settings.hooks.Stop[0].hooks).toHaveLength(1);
  });

  it("keeps the settings and hooks the player already has, and backs the settings up first", async () => {
    mkdirSync(join(home, ".claude"));
    const mine = { model: "opus", hooks: { Stop: [{ hooks: [{ type: "command", command: "echo mine" }] }], PreToolUse: [{ hooks: [{ type: "command", command: "echo pre" }] }] } };
    writeFileSync(join(home, ".claude", "settings.json"), JSON.stringify(mine));
    render(await startServer());
    await run();
    const settings = JSON.parse(readFileSync(join(home, ".claude", "settings.json"), "utf8"));
    expect(settings.model).toBe("opus");
    expect(settings.hooks.PreToolUse).toEqual(mine.hooks.PreToolUse);
    expect(settings.hooks.Stop[0]).toEqual(mine.hooks.Stop[0]);
    expect(settings.hooks.Stop).toHaveLength(2);
    expect(JSON.parse(readFileSync(join(home, ".claude", "settings.json.souk-backup"), "utf8"))).toEqual(mine);
  });

  it("leaves a settings file it cannot read alone, and says what to add by hand", async () => {
    mkdirSync(join(home, ".claude"));
    writeFileSync(join(home, ".claude", "settings.json"), "{ not json");
    render(await startServer());
    const result = await run();
    expect(readFileSync(join(home, ".claude", "settings.json"), "utf8")).toBe("{ not json");
    expect(result.out).toContain("could not be read as settings");
  });

  it("never replaces a post-commit hook of the player, and prints the line to add", async () => {
    const hookFile = join(repo, ".git", "hooks", "post-commit");
    mkdirSync(join(repo, ".git", "hooks"), { recursive: true });
    writeFileSync(hookFile, "#!/bin/sh\necho mine\n");
    chmodSync(hookFile, 0o755);
    render(await startServer());
    const result = await run();
    expect(readFileSync(hookFile, "utf8")).toBe("#!/bin/sh\necho mine\n");
    expect(result.out).toContain("already has a post-commit hook");
    expect(result.out).toContain("souk-hook.py\" commit");
  });

  it("outside a repository it still hooks Claude Code and says the commit hook was skipped", async () => {
    render(await startServer());
    const result = await run([], home);
    expect(result.out).toContain("is not a git repository");
    expect(result.out).toContain("add-repo");
    expect(existsSync(join(home, ".claude", "settings.json"))).toBe(true);
  });

  it("setup <folder> and add-repo (from the saved copy) hook a repository from anywhere", async () => {
    render(await startServer());
    const first = join(home, "first");
    const second = join(home, "second");
    for (const dir of [first, second]) {
      mkdirSync(dir);
      execFileSync("git", ["init", "-q"], { cwd: dir });
    }
    const outside = join(home, "elsewhere");
    mkdirSync(outside);
    const result = await run(["setup", first], outside);
    expect(result.out).toContain("now count on the tree");
    expect(existsSync(join(first, ".git", "hooks", "post-commit"))).toBe(true);
    file = join(home, ".config", "souk", "souk-hook.py"); // the saved copy
    const again = await run(["add-repo", second], outside);
    expect(again.out).toContain("now count on the tree");
    expect(existsSync(join(second, ".git", "hooks", "post-commit"))).toBe(true);
  });

  it("says plainly when the market refuses or does not answer, and exits with an error", async () => {
    status = 403;
    render(await startServer());
    const refused = await run();
    expect(refused.code).toBe(1);
    expect(refused.out).toContain("refused");
    render("http://127.0.0.1:9");
    const nobody = await run();
    expect(nobody.code).toBe(1);
    expect(nobody.out).toContain("did not answer");
  });
});

describePython("the hooks it installs", () => {
  it("hook mode sends the event name, the player and a hash of the session id, and nothing else", async () => {
    render(await startServer());
    await run();
    seen = [];
    const copy = join(home, ".config", "souk", "souk-hook.py");
    file = copy;
    await run(["hook"], repo, JSON.stringify({ hook_event_name: "PostToolUse", session_id: "s-1", tool_name: "Bash", prompt: "secret prompt", cwd: "/secret/path" }));
    expect(seen).toEqual([{ event: "PostToolUse", player: "annika", session: hash("s-1"), auth: `Bearer ${TOKEN}` }]);
    expect(JSON.stringify(seen)).not.toMatch(/secret|Bash/);
  });

  it("hook mode ignores unknown events, a missing session and garbage, and prints nothing", async () => {
    render(await startServer());
    await run();
    seen = [];
    file = join(home, ".config", "souk", "souk-hook.py");
    for (const input of [JSON.stringify({ hook_event_name: "Commit", session_id: "x" }), JSON.stringify({ hook_event_name: "Stop" }), "not json", ""]) {
      const result = await run(["hook"], repo, input);
      expect(result).toEqual({ code: 0, out: "" });
    }
    expect(seen).toEqual([]);
  });

  it("commit mode sends a Commit event, and a real git commit triggers it through the hook", async () => {
    render(await startServer());
    await run();
    seen = [];
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "--allow-empty", "-q", "-m", "x"], { cwd: repo, env: { ...process.env, HOME: home } });
    await new Promise((done) => setTimeout(done, 1500));
    expect(seen).toEqual([{ event: "Commit", player: "annika", session: hash("git-commit:annika"), auth: `Bearer ${TOKEN}` }]);
  });

  it("stays silent and exits normally when the market is down", async () => {
    render("http://127.0.0.1:9");
    await run().catch(() => undefined);
    file = join(home, ".config", "souk", "souk-hook.py");
    expect(await run(["commit"])).toEqual({ code: 0, out: "" });
  });
});

describePython("leave", () => {
  it("removes only what the setup added: its hook entries, its commit hook and its folder", async () => {
    mkdirSync(join(home, ".claude"));
    const mine = { hooks: { Stop: [{ hooks: [{ type: "command", command: "echo mine" }] }] } };
    writeFileSync(join(home, ".claude", "settings.json"), JSON.stringify(mine));
    render(await startServer());
    await run();
    file = join(home, ".config", "souk", "souk-hook.py");
    const copy = file;
    const result = await run(["leave"]);
    expect(result.code).toBe(0);
    expect(existsSync(copy)).toBe(false);
    expect(existsSync(join(repo, ".git", "hooks", "post-commit"))).toBe(false);
    expect(JSON.parse(readFileSync(join(home, ".claude", "settings.json"), "utf8"))).toEqual(mine);
  });
});
