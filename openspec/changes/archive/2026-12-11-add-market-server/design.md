# Design

## Context

`runLive` ticks the sim in real time and returns `{ stop, state, tick }`; recorders get every tick record; `InputQueue` holds inputs for the runner; `JsonLinesRecorder` appends the day to a file; `toFrame` makes the frame recorders store. `apps/viewer` is a static dashboard with pure logic (`parseRecording`, `tickView`) and a tiny file server. Node 26 is installed; `ws`, `zod` and `pnpm` are not available to install here, and the repo's `pnpm-workspace.yaml` already lists `apps/*`. See proposal.md for scope.

## Goals / Non-Goals

**Goals:**
- One command starts the market; a browser shows it live; a Claude Code hook can make a worker appear and leave.
- No new dependencies.

**Non-Goals:**
- The scene, cursors, richer actions, GitHub, resume and hardening (see proposal.md). The concept art's plaza and HUD belong to the client change; this change only has to make the data they need reachable.

## Decisions

**1. Server-Sent Events, not WebSockets.**
Watching is one-way (server to browser) and input comes by `POST`. SSE is built into `node:http` and `EventSource`, reconnects by itself, and needs no library. WebSockets become worth it for live cursors (browser to server), which is out of scope; the broadcast hub is the one place that would change.

**2. A `createMarketServer(options)` factory, and a thin `main.ts`.**
The factory takes the seed, interval, token, port, host, lines-file path, static directory, and the injectable `timer` and `now` that `runLive` accepts, and returns `{ listen(), close(), url, token, run }`. `main.ts` reads `PORT` (default 8080), `HOST` (default `127.0.0.1`), `SEED`, `TICK_MS`, `MARKET_TOKEN` and `DAY_FILE` from the environment and handles `SIGINT`/`SIGTERM`. Tests build the factory on port 0 with a fake timer and talk to it with `fetch`.

**3. Broadcast through a hub and a recorder.**
`SseHub` keeps the open responses, writes `event: <name>\ndata: <json>\n\n`, drops a client when its connection closes or a write fails, and sends a `: ping` comment on an interval to keep proxies from closing idle streams. `BroadcastRecorder` is a `SimRecorder` whose `onTick` sends a `frame` event with `toFrame(record)`. It sits next to the lines recorder and the console monitor in `runLive`'s list, so recorder error isolation applies to it too.

**4. A late viewer gets a gap-free start.**
The stream handler registers the client and writes the snapshot in the same synchronous step, using `run.state()`. Because `runLive` runs on one thread and ticks are synchronous, no tick can run in between, so the first frame after the snapshot is always the next tick.

**5. The hook event becomes an input through two small pure functions.**
- `parseHookEvent(body)` accepts an object with `event` (one of `SessionStart`, `UserPromptSubmit`, `PostToolUse`, `Notification`, `Stop`, `StopFailure`, `SubagentStart`, `SessionEnd`), `player` (1 to 40 characters) and `session` (a non-empty string up to 200), ignores any other field, and returns the three values or an error. The body is read with an 8 KB cap.
- `workerIdFor(player, session)` hashes `player + ":" + session` with SHA-256 and formats the first 16 bytes as a v4-shaped UUID. The same session gives the same worker; the session string is not kept.
`SessionStart` pushes `worker_join` and `SessionEnd` pushes `worker_release` onto the queue that `runLive` drains each tick; the other events answer `202` and do nothing yet. The answer for an accepted event is `202`, because it takes effect in the next tick.

**6. Token check.**
`Authorization: Bearer <token>`, compared by hashing both sides with SHA-256 and using `timingSafeEqual`, so length does not leak. With no `MARKET_TOKEN`, the server generates a random one and prints it at start, so it is never open by accident. The token travels in clear text over HTTP, so a real deployment needs TLS in front (out of scope).

**7. Static files come from a fixed list of routes.**
`/` is the viewer's `index.html`, `/dist/<name>.js` its compiled scripts, from a configurable directory that defaults to `apps/viewer`. Nothing else is read from disk. The viewer must be built first (`npm run build` in `apps/viewer`).

**8. The viewer decides live or file by asking the server.**
On load it requests `/api/state`: a 200 means live mode (connect to `/api/stream`), anything else means file mode as before (`/run.json`). Live logic is a pure `LiveFeed` module in the viewer: `start(snapshot)` makes the snapshot state position 0, `addFrame(frame)` appends, and a `following` flag is true until the user moves the scrubber back and true again when they press follow. While following, the position tracks the newest frame. The page shows "connection lost" when `EventSource` errors, and keeps what it has. `EventSource` reconnects on its own; a new snapshot then starts a new feed.

**9. The sim is imported by relative path.**
The server imports `runLive`, `InputQueue`, `JsonLinesRecorder` and the rest from `packages/sim/src` by relative path, because linking `@market/sim` needs an install that is not available here. Switching to the workspace dependency later is a mechanical change.

## Risks / Trade-offs

- **SSE can be buffered by proxies.** → The stream sends `cache-control: no-cache`, `x-accel-buffering: no` and a ping every 15 seconds.
- **Browsers allow about six connections per host over HTTP/1.1.** → Enough for a team of four with a tab or two each.
- **The viewer keeps every frame it receives.** → About 440 bytes per tick, so roughly 1.6 MB per hour; fine for a day.
- **Plain-text token and no rate limit.** → Local use and a trusted team for now; TLS and limits are listed as out of scope.
- **Ignoring most hook events.** The market shows workers arriving and leaving and not much else. → Deliberate; actions are a later change.
- **A restart starts a new day.** → The lines file of the previous day is replaced; resume is out of scope. The file name can be changed with `DAY_FILE` to keep it.
