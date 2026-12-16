# Proposal

## Why

The market must run all day and be watched live by the team while their Claude Code sessions drive it. `runLive` can tick in real time, but it is a library: nothing starts it as a service, nothing lets a browser watch it, and nothing lets a teammate's Claude Code session reach it. This change makes the running market reachable and watchable, with the existing dashboard viewer as the first live view, so there is something running to look at before the real scene exists.

## What Changes

- A new `apps/server` package: one Node process that runs the market with `runLive`, records the day to `out/day.jsonl`, and serves HTTP.
- Live view: the server serves the viewer page and its scripts, a snapshot endpoint, and a Server-Sent Events stream that sends the current state first and then every tick's frame as it happens. A viewer that connects late sees the market as it is now.
- Hook endpoint: `POST /api/event` takes small JSON events from Claude Code hooks, protected by a shared token. `SessionStart` becomes a worker joining and `SessionEnd` a worker being released, with the worker's id derived from the player and the hashed session so the same session is always the same worker. Other known events are accepted and ignored for now.
- The viewer gets a live mode: it follows the stream, shows the latest tick, lets the scrubber look back over what it has received, and says when the connection is lost.
- Run with `node --import tsx src/main.ts` in `apps/server`; the port, host and token come from the environment.

## Capabilities

### New Capabilities
- `market-server`: running the market as a service, the snapshot, the live stream, and what is served.
- `hook-events`: the hook endpoint: authentication, validation, and how events become inputs.

### Modified Capabilities
- `run-viewer`: the viewer can also follow a live run, not only a file.

## Impact

- Code: new `apps/server/` (workspace package); `apps/viewer/src/viewer.ts` and one new small module for live state; the `run-viewer` main spec.
- No new dependencies: Node's `node:http` with Server-Sent Events, and validation by hand, because WebSocket and schema libraries are not installed. The server imports the sim by relative path until the workspace packages are linked by an install.
- No change to the sim, `runLive`, the recorders or the frame shape.
- Recording and replay: the live stream sends the same frames the recorders get, and the day is still written to `out/day.jsonl`. A viewer that joins late only has the frames from when it joined; the full day is in the file.

## Out of Scope

- WebSockets, live cursors and anything the browser sends besides the hook events.
- Actions beyond join and release (ornaments, mishaps, errands), and the other hook events' effects.
- GitHub login and webhooks, the post-commit hook, rate limits, HTTPS (run behind a proxy or tunnel), and a hook installer or `ping.sh`.
- Resuming a day after a restart; a restart begins a new day.
- Pixi, Phaser or any scene; the dashboard viewer is the view for now.
- Making the sim's rules richer.
