# Tasks

## 1. The name from GitHub

- [x] 1.1 Read the profile `name` at sign-in with `cleanDisplayName`, keep it in the session cookie (old cookies stay valid), record it in `PlayerRegistry` and return `displayName` in `GET /api/players`; hook events can neither set nor change a name. Sensitive (sign-in and session): stop after this task. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/server` pass, with tests for a profile with a name, without one, with control characters and a 60-character name, an old cookie without it, a later sign-in with a changed name, and an event that tries to change it.

## 2. The HUD

- [x] 2.1 Show `displayName ?? name ?? "Elf <short id>"` on the cards and in the ticker's messages about an elf. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/viewer` pass, with tests for a card with a display name, with only a login, with neither, and ticker lines that name the person (cocoa, joined, level-up) and fall back to the short id; plus a screenshot of the cards and the ticker.

## 3. Check

- [x] 3.1 Sync the specs, run `openspec validate --specs` and all packages. Verify: all green.
