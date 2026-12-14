import { afterEach, describe, expect, it } from "vitest";
import { loadAuthConfig } from "../auth/config";
import type { FetchLike } from "../auth/github";
import { SESSION_COOKIE, STATE_COOKIE } from "../auth/session";
import { openBriefStore } from "../briefs/store";
import { startTestMarket } from "../testHelpers";
import { AMENDMENTS } from "./amendments";
import type { Card } from "./card";
import { openTombolaStore, type TombolaStore } from "./store";

const settings = loadAuthConfig({
  GITHUB_CLIENT_ID: "id",
  GITHUB_CLIENT_SECRET: "client-secret-value",
  SESSION_SECRET: "a-session-secret-that-is-long-enough!!",
  ALLOWED_GITHUB_USERS: "alice,bob,carol",
  PUBLIC_URL: "http://127.0.0.1:8080",
});
if (!settings.enabled) throw new Error("test config must be valid");
const config = settings.config;

const IDS: Record<string, number> = { alice: 11, bob: 22, carol: 33 };
const github: FetchLike = async (url, init) => {
  if (url.includes("access_token")) return new Response(JSON.stringify({ access_token: `token-${new URLSearchParams(String(init?.body)).get("code")}` }));
  const login = String((init?.headers as Record<string, string>)["authorization"]).replace("Bearer token-code-", "");
  return new Response(JSON.stringify({ id: IDS[login], login }));
};

const ALICE: Card = [[1, 2, 3, 4, 5], [11, 12, 13, 14, 15], [21, 22, 23, 24, 25]];
const BOB: Card = [[6, 7, 8, 9, 10], [16, 17, 18, 19, 20], [26, 27, 28, 29, 30]];

type Started = Awaited<ReturnType<typeof startTestMarket>>;
let started: Started | undefined;
let store: TombolaStore | undefined;
afterEach(async () => {
  await started?.market.close();
  started = undefined;
  store?.close();
  store = undefined;
});

// carol is the organizer. `next` forces which number the next draw picks.
async function start(options: { organizers?: string[]; amendment?: () => Promise<string> } = {}) {
  store = openTombolaStore(":memory:");
  const state = { next: 1 };
  const random = () => {
    const drawn = store!.draws();
    const left = Array.from({ length: 90 }, (_, i) => i + 1).filter((n) => !drawn.includes(n));
    const index = left.indexOf(state.next);
    return index < 0 ? 0 : (index + 0.5) / left.length;
  };
  const briefs = openBriefStore(":memory:");
  started = await startTestMarket({
    auth: { config, fetch: github, randomState: () => "st" },
    tombola: { store, briefs, organizers: options.organizers ?? ["carol"], random, ...(options.amendment ? { amendment: options.amendment as never } : {}) },
  });
  return { s: started, state, briefs };
}

async function signIn(s: Started, login: string): Promise<string> {
  const cb = await fetch(`${s.url}/auth/callback?code=code-${login}&state=st`, { redirect: "manual", headers: { cookie: `${STATE_COOKIE}=st` } });
  return cb.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
}
const draw = (s: Started, cookie?: string, headers: Record<string, string> = {}) => fetch(`${s.url}/api/tombola/draw`, { method: "POST", headers: { ...(cookie ? { cookie } : {}), ...headers } });
const mine = (s: Started, cookie?: string) => fetch(`${s.url}/api/tombola`, { headers: cookie ? { cookie } : {} });
const pub = async (s: Started) => (await (await fetch(`${s.url}/api/tombola/public`)).json()) as any;

describe("drawing", () => {
  it("needs a session, an organizer and the same origin", async () => {
    const { s } = await start();
    expect((await draw(s)).status).toBe(401);
    expect((await draw(s, await signIn(s, "alice"))).status).toBe(403);
    const carol = await signIn(s, "carol");
    expect((await draw(s, carol, { origin: "https://evil.example" })).status).toBe(403);
    expect((await pub(s)).draws).toEqual([]);
  });

  it("lets nobody draw when there is no organizer", async () => {
    const { s } = await start({ organizers: [] });
    expect((await draw(s, await signIn(s, "carol"))).status).toBe(403);
  });

  it("draws one new number each time, stored in order", async () => {
    const { s, state } = await start();
    const carol = await signIn(s, "carol");
    state.next = 42;
    expect(await (await draw(s, carol)).json()).toEqual({ number: 42, seq: 1, prizes: [] });
    state.next = 7;
    expect(((await (await draw(s, carol)).json()) as any).seq).toBe(2);
    expect((await pub(s)).draws).toEqual([42, 7]);
  });

  it("answers 409 after all 90 numbers", async () => {
    const { s } = await start();
    const carol = await signIn(s, "carol");
    for (let n = 0; n < 90; n++) expect((await draw(s, carol)).status).toBe(200);
    expect(new Set((await pub(s)).draws).size).toBe(90);
    expect((await draw(s, carol)).status).toBe(409);
  });

  it("gives distinct numbers to simultaneous draws", async () => {
    const { s } = await start();
    const carol = await signIn(s, "carol");
    const results = await Promise.all(Array.from({ length: 10 }, () => draw(s, carol)));
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(new Set((await pub(s)).draws).size).toBe(10);
  });
});

describe("cards and prizes", () => {
  it("makes a card on the first ask and keeps it", async () => {
    const { s } = await start();
    const alice = await signIn(s, "alice");
    const a = (await (await mine(s, alice)).json()) as any;
    expect(a.card).toHaveLength(3);
    expect(a.organizer).toBe(false);
    expect(await (await mine(s, alice)).json()).toEqual(a);
    expect(((await (await mine(s, await signIn(s, "carol"))).json()) as any).organizer).toBe(true);
    expect((await mine(s)).status).toBe(401);
  });

  it("gives ambo to the first card that reaches it, with an amendment only that player can read", async () => {
    const { s, state } = await start({ amendment: async () => "Add a very polite trumpet to the start screen." });
    store!.saveCard({ userId: 11, login: "alice", card: ALICE });
    store!.saveCard({ userId: 22, login: "bob", card: BOB });
    const [alice, bob, carol] = [await signIn(s, "alice"), await signIn(s, "bob"), await signIn(s, "carol")];
    state.next = 6;
    await draw(s, carol);
    state.next = 1;
    await draw(s, carol);
    state.next = 7; // bob has 6 and 7 in one row: ambo at draw 3
    const third = (await (await draw(s, carol)).json()) as any;
    expect(third.prizes).toEqual([{ tier: "ambo", login: "bob" }]);
    state.next = 2; // alice reaches ambo later, but the tier is taken
    expect(((await (await draw(s, carol)).json()) as any).prizes).toEqual([]);

    const bobView = (await (await mine(s, bob)).json()) as any;
    expect(bobView.prizes).toEqual([{ tier: "ambo", seq: 3, amendment: "Add a very polite trumpet to the start screen." }]);
    expect(((await (await mine(s, alice)).json()) as any).prizes).toEqual([]);
    expect((await pub(s)).prizes).toEqual([{ tier: "ambo", login: "bob", seq: 3 }]);
  });

  it("awards a tier to a card that is made late and already holds it", async () => {
    const { s, state } = await start();
    const carol = await signIn(s, "carol");
    for (const n of [1, 2, 3]) {
      state.next = n;
      await draw(s, carol);
    }
    store!.saveCard({ userId: 11, login: "alice", card: ALICE }); // made before the first ask here
    const alice = await signIn(s, "alice");
    await mine(s, alice); // the card exists already, so nothing new is evaluated
    state.next = 4;
    await draw(s, carol);
    const view = (await (await mine(s, alice)).json()) as any;
    expect(view.prizes.map((p: any) => p.tier)).toEqual(["ambo", "terno", "quaterna"]);
  });

  it("uses the brief of the winner for the amendment and falls back to the list for a player without one", async () => {
    const seen: unknown[] = [];
    const { s, state, briefs } = await start({ amendment: (async (brief: unknown) => { seen.push(brief); return "An amendment for you, dear winner."; }) as never });
    briefs.save({ userId: 11, login: "alice", brief: { product: "P", audience: "A", twist: "T", articles: ["x", "y"] }, riddle: "r", drawnAt: 1 });
    store!.saveCard({ userId: 11, login: "alice", card: ALICE });
    store!.saveCard({ userId: 22, login: "bob", card: BOB });
    const carol = await signIn(s, "carol");
    for (const n of [1, 2]) { state.next = n; await draw(s, carol); }
    expect(seen).toEqual([{ product: "P", audience: "A", twist: "T", articles: ["x", "y"] }]);
  });

  it("hands a brief of the new kind to the maker as stored", async () => {
    const seen: unknown[] = [];
    const { s, state, briefs } = await start({ amendment: (async (brief: unknown) => { seen.push(brief); return "An amendment for you, dear winner."; }) as never });
    const brief = { kind: "problem" as const, service: "Uber", item: "mugs", verb: "rate", tech: "t", absurd: ["a", "b"] as [string, string], title: "T", problem: "One. Two.", question: "How might we x?", constraints: ["c1", "c2", "c3"] };
    briefs.save({ userId: 11, login: "alice", brief, riddle: "r", drawnAt: 1 });
    store!.saveCard({ userId: 11, login: "alice", card: ALICE });
    const carol = await signIn(s, "carol");
    for (const n of [1, 2]) { state.next = n; await draw(s, carol); }
    expect(seen).toEqual([brief]);
  });

  it("uses a list entry when the default maker has no Mistral", async () => {
    const { s, state } = await start();
    store!.saveCard({ userId: 11, login: "alice", card: ALICE });
    const carol = await signIn(s, "carol");
    for (const n of [1, 2]) { state.next = n; await draw(s, carol); }
    const alice = (await (await mine(s, await signIn(s, "alice"))).json()) as any;
    expect(AMENDMENTS).toContain(alice.prizes[0].amendment);
  });
});

describe("views", () => {
  it("the public view needs no session and holds only numbers and prizes", async () => {
    const { s, state } = await start();
    store!.saveCard({ userId: 11, login: "alice", card: ALICE });
    const carol = await signIn(s, "carol");
    for (const n of [1, 2]) { state.next = n; await draw(s, carol); }
    const view = await pub(s);
    expect(Object.keys(view).sort()).toEqual(["draws", "prizes"]);
    expect(Object.keys(view.prizes[0]).sort()).toEqual(["login", "seq", "tier"]);
    expect(JSON.stringify(view)).not.toContain("amendment");
  });

  it("is never cached", async () => {
    const { s } = await start();
    const alice = await signIn(s, "alice");
    for (const res of [await mine(s, alice), await mine(s), await fetch(`${s.url}/api/tombola/public`), await draw(s)]) {
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("answers 404 for every route when sign-in is off", async () => {
    started = await startTestMarket();
    for (const [method, path] of [["GET", "/api/tombola"], ["GET", "/api/tombola/public"], ["POST", "/api/tombola/draw"]] as const) {
      expect((await fetch(started.url + path, { method })).status).toBe(404);
    }
  });
});
