# Tasks

## 1. Server (sensitive: auth and sessions)

- [x] 1.1 Add `requireSession` for the state, stream and players routes, and the signed-in set with its join on first sight. Verify: server tests for 401 without and 200 with a session, sign-in off, the page staying public, and the join on sign-in.
- [x] 1.2 Make the hook route join only signed-in players. Verify: server tests for not signed in (202, no worker, no list entry), sign-in bringing the elf, later events, and sign-in off; update the existing hook tests that assume joining.

## 2. Viewer

- [x] 2.1 Add the poster as `assets/ui/signin.png` (asset script, served, listed in the UI picture test) and the sign-in page with it, hide the stage and the stream until signed in, move the sign-out into the gear panel and remove the corner box; handle 401 while watching. Verify: viewer tests for the states and a screenshot of the screen.

## 3. Check

- [x] 3.1 Run all packages and `openspec validate`; sync the hook README and the specs. Verify: all green.
