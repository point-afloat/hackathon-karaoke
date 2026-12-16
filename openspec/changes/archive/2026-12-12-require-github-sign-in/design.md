# Design

**1. One gate.** `authRoutes.sessionOf(req)` already reads the cookie. A small `requireSession` in `server.ts` wraps `/api/state`, `/api/stream` and `/api/players`: if auth is configured and there is no session, answer 401 `{ error: "not signed in" }` with `cache-control: no-store`. If auth is not configured it lets everything through.

**2. The signed-in set.** `SignedIn` is a `Set` of worker ids in memory. It gains an id whenever the server sees a valid session: in `requireSession`, in `/api/me`, and in the callback. Adding an id for the first time queues a `worker_join` for it (idempotent in the sim), so an elf appears when the player signs in, even before any hook event.

**3. The hook route.** For an event of player P: when auth is configured, queue `worker_join` only if `workerIdFor(P)` is in the set; otherwise queue nothing. The answer stays 202 and the player registry is not updated, so unknown names are not listed.

**4. The viewer.** `loadAuthState` already tells signed-in from signed-out. When the state is signed-out and sign-in is on, `index.html` shows a `#signin` screen and hides `#stage`; the stream is not opened. When signed in, the stage appears, the stream opens and the sign-out button sits in the gear panel. When auth is off, the viewer behaves as now.

**4b. The poster.** `build_ui.py` scales the poster (portrait, 3:4) to `assets/ui/signin.png`. `#signin` shows it centred, as tall as the window allows (`object-fit: contain`) on the page's dark plum background, with the button over its lower part (between the monitor and the date plate). The button is a normal link to the sign-in route, so it works without scripts, and the picture has an empty `alt` since the page text names the action.

**5. 401 while watching.** If a stream or poll answers 401 (session expired after 12 hours), the viewer shows the sign-in screen again.

## Risks / Trade-offs

- A player who only runs hooks and never opens the page gets no elf. That is the intent.
- The set is rebuilt after a restart as players reload; until then hook events of those players create nothing.
- Making the state private means a spectator without a GitHub account sees nothing.
