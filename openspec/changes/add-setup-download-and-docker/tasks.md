# Tasks

## 1. The download from the ready press

- [x] 1.1 Pure texts and the once-per-tab rule in `apps/viewer/src/ready.ts`: `setupNote(state)` (saved with the command, the token warning, the link text; or the link only when blocked) and `downloadOnce(storage)` (true only the first time per tab session). Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/viewer` pass, with tests for the saved text, the blocked text, the Windows hint, and the once-only rule with an empty and a used storage.
- [x] 1.2 Start the download from the press in `viewer.ts` (a hidden link clicked after the server accepts the press, once per tab), show the note in the intro panel and the settings box with a visible "Download it again" link, and keep the guide's link. Sensitive (the file holds the team token): stop after this task. Verify: the same commands pass, a headless browser run shows a download once after the press (the file appears with the market's token slot filled, not read by the page) and none on a refused press, and `git grep` shows the page never reads the response body.

## 2. The Docker image

- [x] 2.1 Add the root `Dockerfile` and `.dockerignore` as designed. Deployment: stop after this task. Verify: `docker build` succeeds, `docker run --rm <image> id -u` is not 0, `docker run --rm <image> test -f` succeeds for `apps/hook/market-setup.py`, `apps/hook/market-hook.mjs`, `docs/rules.md` and `apps/viewer/dist/viewer.js`, and `docker history` and `docker inspect` show no secret.
- [x] 2.2 Run the container with a volume and check it serves: start it, fetch `/` and `/api/state`, stop it, start it again on the same volume with `RESUME=1` and see the day continue. Verify: the commands and their output, and that the container's data files are in the volume.

## 3. Docs and check

- [x] 3.1 Document running the image in `apps/server/SIGN_IN.md`. Verify: the section lists the port, the volume and every variable of the spec, and matches `main.ts` and `marketSettings.ts`.
- [x] 3.2 Sync the specs, run `openspec validate --specs` and all packages' tests and type checks. Verify: all green.
