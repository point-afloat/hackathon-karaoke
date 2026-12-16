# Design

## Decisions

**1. Start the download with a link click, from the ready press.** The press handler runs after the user's click, but the download starts after the server's answer, so a bare `a.click()` could be blocked as not from a user gesture. Browsers allow a download started by a script from an anchor while the page still has transient user activation (a few seconds after the click). The press answers in milliseconds, so the click on a hidden `<a href="/hook/setup.py" download="souk-setup.py">` is made in the `.then` of the press. If the browser blocks it, nothing is shown to fail; the text then offers the visible link. The link is made once per tab (`sessionStorage` key), so a second press, a reload, or the intro again never downloads a second time by itself. Alternative: fetch the file as a blob and save it with a script. Rejected: it puts the token in the page's memory for no gain.

**2. The text is the safety net.** `waitingText` stays as it is (pure and tested); a second pure function (`setupNote`) gives the sentence about the file: it says the file `souk-setup.py` was saved and the command, plus the visible link ("Download it again"). It is shown with the waiting text in the intro panel and in the settings box while the market waits. Pure text, so it is tested without a page.

**3. The server does not change.** `GET /hook/setup.py` already needs a session, refuses a cross-site request, is rate limited per player, answers `no-store` with `attachment`, and marks the player's join as redeemed. An automatic download therefore counts as the "join" step of the guide, which is what we want: the guide's circle turns on the first event the hook sends, as before.

**4. One root Dockerfile, build and run in two stages.** Stage one: `node:24` with corepack and pnpm (the version of `packageManager`), copy the manifests and the lockfile first so the install layer caches, `pnpm install --frozen-lockfile`, copy the sources, `pnpm --filter @market/viewer build`. Stage two: `node:24-slim`, a non-root user, the installed `node_modules`, the sources the server imports at run time (`apps/server`, `apps/viewer` with its `dist` and `assets`, `apps/hook`, `packages`, `docs/rules.md`), `ENV HOST=0.0.0.0 PORT=8080 DAY_FILE=/data/day.jsonl BRIEFS_DB=/data/briefs.db AVATARS_DB=/data/avatars.db TOMBOLA_DB=/data/tombola.db`, `VOLUME /data`, `EXPOSE 8080`, and `CMD ["node", "--import", "tsx", "apps/server/src/main.ts"]`. The server runs from TypeScript source through `tsx`, as it does in development (`node:sqlite` needs Node 24, which is why the version is pinned). Alternative: compile the server. Rejected: it imports the sim by relative path into `packages/*/src`, and a compile step is more to get wrong for a one-time event.

**5. The files the server serves are checked, not assumed.** The server finds them by paths relative to its own sources (`../../hook/market-setup.py`, `../../../docs/rules.md`). The image keeps the same relative layout, and a check (`docker run ... test -f`) in the tasks proves each file exists in the built image.

**6. No secret in the image.** No `ARG` or `ENV` carries a secret. The `.dockerignore` drops `.env` files, `out/`, `node_modules`, `dist`, `.git`, and the OpenSpec folder, so a local secret file can never be copied in by a stray `COPY`. The operator sets the real values as environment variables on the host.

## Risks / Trade-offs

- **A blocked automatic download.** Some browsers or settings block it. The text and the guide still have the link, so the cost is one extra click.
- **The file is in the player's Downloads folder with the token inside.** It is the same file the guide offers today; the script's own text and the guide already tell the player to delete it after it has run. The note repeats that.
- **Running from source in the image** is slower to start and larger than a compiled one. Acceptable for one day.
- **No registry or CI here.** The image is built by the operator or by Sliplane from the repository; this change only makes the repository buildable.
