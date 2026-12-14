import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openAvatarStore, type AvatarStore } from "./avatars/store";
import { loadAuthConfig } from "./auth/config";
import { signInWithCode, type FetchLike } from "./auth/github";
import { SESSION_COOKIE, STATE_COOKIE, signSession, verifySession } from "./auth/session";
import { workerIdFor } from "./hookEvents";
import { PlayerRegistry } from "./players";
import { startTestMarket } from "./testHelpers";

// The only name the market shows for a player, besides the GitHub login, is the one they typed for their elf.
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
const options = { clientId: "c", clientSecret: "s", code: "x", redirectUri: "http://127.0.0.1/cb" };

describe("the GitHub profile", () => {
  it("is read for the login, the id and the picture only: the profile name is never taken", async () => {
    const github: FetchLike = async (url) =>
      url.includes("access_token") ? json({ access_token: "t" }) : json({ id: 4242, login: "annikaw", name: "Annika Weber", email: "a@b.c", bio: "x" });
    const user = await signInWithCode(github, options);
    expect(user).toEqual({ id: 4242, login: "annikaw" });
  });
});

describe("the session", () => {
  const secret = "a-session-secret-that-is-long-enough!!";
  const exp = 2_000_000_000;
  it("holds no name, and a cookie made while a profile name was read loses it", () => {
    const old = signSession({ id: 1, login: "annikaw", displayName: "Annika Weber", exp } as never, secret);
    expect(verifySession(old, secret, 1)).toEqual({ id: 1, login: "annikaw", exp });
  });
});

describe("PlayerRegistry", () => {
  it("lists the login only; an event cannot rename", () => {
    const registry = new PlayerRegistry();
    registry.record("annikaw");
    registry.record("ANNIKAW");
    expect(registry.list()).toEqual([{ id: workerIdFor("annikaw"), name: "annikaw" }]);
  });
});

describe("the avatar store keeps the elf's name", () => {
  const dirs: string[] = [];
  let store: AvatarStore | undefined;
  afterEach(() => {
    store?.close();
    store = undefined;
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  it("saves it with the look, and without one it stays missing", () => {
    store = openAvatarStore(":memory:");
    expect(store.save(1, "annikaw", { look: 1, hat: 2, scarf: 3, coat: 4, name: "Pip" }, 1)).toEqual({ look: 1, hat: 2, scarf: 3, coat: 4, name: "Pip" });
    expect(store.save(1, "annikaw", { look: 1, hat: 2, scarf: 3, coat: 4 }, 2)).toEqual({ look: 1, hat: 2, scarf: 3, coat: 4 });
  });
  it("opens a file made before elves had names, and keeps its avatars", () => {
    const dir = mkdtempSync(join(tmpdir(), "avatars-"));
    dirs.push(dir);
    const path = join(dir, "avatars.db");
    const old = new DatabaseSync(path);
    old.exec("create table avatars (user_id integer primary key, login text not null, look integer not null, hat integer not null, scarf integer not null, coat integer not null, updated_at integer not null)");
    old.exec("insert into avatars values (7, 'bob', 0, 1, 2, 3, 5)");
    old.close();
    store = openAvatarStore(path);
    expect(store.get(7)).toEqual({ look: 0, hat: 1, scarf: 2, coat: 3 });
    expect(store.save(7, "bob", { look: 0, hat: 1, scarf: 2, coat: 3, name: "Bobby" }, 6).name).toBe("Bobby");
  });
});

describe("GET /api/players with sign-in", () => {
  const settings = loadAuthConfig({
    GITHUB_CLIENT_ID: "id",
    GITHUB_CLIENT_SECRET: "client-secret-value",
    SESSION_SECRET: "a-session-secret-that-is-long-enough!!",
    ALLOWED_GITHUB_USERS: "annikaw",
    PUBLIC_URL: "http://127.0.0.1:8080",
  });
  if (!settings.enabled) throw new Error("test config must be valid");
  let started: Awaited<ReturnType<typeof startTestMarket>> | undefined;
  let store: AvatarStore | undefined;
  afterEach(async () => {
    await started?.market.close();
    store?.close();
    started = undefined;
    store = undefined;
  });

  it("shows the login until the player names their elf, then the name they typed; GitHub's name and events change nothing", async () => {
    const github: FetchLike = async (url) =>
      url.includes("access_token") ? json({ access_token: "t" }) : json({ id: 4242, login: "annikaw", name: "Annika Weber" });
    store = openAvatarStore(":memory:");
    started = await startTestMarket({ auth: { config: settings.config, fetch: github, randomState: () => "st" }, avatars: { store } });
    const cb = await fetch(`${started.url}/auth/callback?code=c&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
    const cookie = cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
    const list = async () => ((await (await fetch(`${started!.url}/api/players`, { headers: { cookie } })).json()) as { players: unknown[] }).players;
    const save = (body: object) =>
      fetch(`${started!.url}/api/avatar`, { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) });

    expect(await list()).toEqual([{ id: workerIdFor("annikaw"), name: "annikaw" }]); // not "Annika Weber"

    expect((await save({ look: 0, hat: 1, scarf: 2, coat: 3, name: "  Pip   the Elf " })).status).toBe(200);
    expect(await list()).toEqual([{ id: workerIdFor("annikaw"), name: "annikaw", elf: { look: 0, hat: 1, scarf: 2, coat: 3, name: "Pip the Elf" }, displayName: "Pip the Elf" }]);

    await fetch(`${started.url}/api/event`, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer secret" }, body: JSON.stringify({ event: "Stop", player: "ANNIKAW", session: "s" }) });
    expect(await list()).toMatchObject([{ displayName: "Pip the Elf" }]);

    await save({ look: 0, hat: 1, scarf: 2, coat: 3 }); // an elf saved without a name
    expect(await list()).toEqual([{ id: workerIdFor("annikaw"), name: "annikaw", elf: { look: 0, hat: 1, scarf: 2, coat: 3 } }]);
  });
});
