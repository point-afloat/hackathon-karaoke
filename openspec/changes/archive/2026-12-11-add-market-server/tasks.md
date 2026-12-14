# Tasks

Commands run from the named package folder. Use `npx tsc --noEmit` for types and `npx vitest run` for tests (the `test` script starts vitest in watch mode).

## 1. Hook events (`apps/server`)

- [x] 1.1 Scaffold the package: `package.json` (name `@market/server`, scripts `typecheck`, `test`, `start`), `tsconfig.json` extending the base config. Verify: `npx tsc --noEmit` passes in `apps/server` with the first source file below.
- [x] 1.2 Add `parseHookEvent(body)` and `workerIdFor(player, session)` in `src/hookEvents.ts`. Verify: tests show a valid body accepted and extra fields dropped, rejection of a non-object, an unknown event, a missing or too long `player`, a missing `session`; and `workerIdFor` giving a v4-shaped UUID, the same id for the same input, and different ids for another session or another player.

## 2. Live stream

- [x] 2.1 Add `SseHub` and `BroadcastRecorder` in `src/sse.ts`. Verify: tests with fake responses show the event format (`event:` and `data:` lines and a blank line), a client dropped after its connection closes or a write throws while the others still receive, and the ping comment written on the injected interval.
- [x] 2.2 Add `createMarketServer` with `/health`, `GET /api/state` and `GET /api/stream`, running `runLive` with a lines recorder and the broadcast recorder. Verify: tests on port 0 with a fake timer show `/health` reporting tick 3 after 3 ticks, the snapshot carrying tick 5 and its state after 5 ticks, a client connecting during tick 12 receiving a snapshot of tick 12 then the frame of tick 13 and no other frame between, and two clients where one disconnects and the other still gets every frame.

## 3. Hook endpoint

- [x] 3.1 Add `POST /api/event`: token check, 8 KB body cap, validation, mapping. Verify: tests show 401 for a missing or wrong token with no input applied, 400 for a body that is not JSON, too large, lacks `player` or names an unknown event, 202 for an accepted event, and 202 with no input for `Stop`.
- [x] 3.2 Show the session lifecycle end to end: tests with a fake timer post `SessionStart` and see one extra worker in the next tick's frame, post it twice and still see one worker, post `SessionEnd` and see the same worker gone after the following tick when it is idle. Verify: `npx vitest run` passes, and a generated token is used when none is given.

## 4. Static files and entry point

- [x] 4.1 Serve `/` and `/dist/<name>.js` from a configurable directory and answer 404 for everything else. Verify: tests with a temp directory show 200 for both, 404 for `/etc/passwd`, `/dist/../package.json`, an encoded `..` path and a missing script.
- [x] 4.2 Add `src/main.ts`: environment variables, listen, print the URL and token, stop cleanly on SIGINT and SIGTERM (stop the run, close streams, close the server). Verify: starting it with `TICK_MS=100`, then sending SIGINT to that process, exits 0 and leaves a lines file with a header and one line per tick that ran.

## 5. Live viewer (`apps/viewer`)

- [x] 5.1 Add the pure `LiveFeed` module (`start`, `addFrame`, following on and off, a connection-lost flag). Verify: tests show the snapshot becoming position 0, the position tracking the newest frame while following, staying put after the scrubber is moved back while frames arrive, following again on request, and the lost flag set without dropping frames.
- [x] 5.2 Wire live mode into `viewer.ts` and `index.html`: ask `/api/state`, connect `EventSource` to `/api/stream`, show a follow button and a status line, fall back to file mode otherwise. Verify: `npx tsc --noEmit` and `npx tsc -p tsconfig.build.json` pass in `apps/viewer`, existing viewer tests pass, and `grep -R "packages/sim" dist` finds nothing.

## 6. Integration

- [x] 6.1 Run it for real: build the viewer, start the server with a token and `TICK_MS=200`, post `SessionStart` with `curl`, read `/api/stream` with `curl -N` for a second, post `SessionEnd`, then stop the server. Verify: the stream shows a `snapshot` then `frame` events, a frame lists a `worker_join` and the state has one more worker, later a `worker_release`, `/` returns the page, and the process exits 0.
- [x] 6.2 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim`, `packages/shared`, `apps/viewer` and `apps/server`, and `openspec validate add-market-server`. Verify: all succeed. The user then opens the page and sees the market tick and a worker appear.

## Workflow follow-up

- Archive the change after review.
