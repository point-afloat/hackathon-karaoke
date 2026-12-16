# Tasks

Apply after `add-market-hud`: it brings the panel component, the players list and the cards.

## 1. Masks and colours

- [x] 1.1 Add `AVATAR_COLOURS` and the avatar validation to `packages/shared`. Verify: tests for the range checks.
- [x] 1.2 Write the elf masks in `build_assets.py` with a count check per region and per look. Verify: the script asserts; a picture of the masks is checked by eye.

## 2. Recolouring and drawing (viewer)

- [x] 2.1 Add the pure `recolor` function and the painter with its cache. Verify: tests for only-regions-change, shading order, size, no input change.
- [x] 2.2 Draw elves with their player's avatar and show the level badge. Verify: draw tests for avatar, no avatar and the badges.

## 3. Server

- [x] 3.1 Add the avatar store and `GET` and `POST /api/avatar`, and the avatars in the players list. Verify: server tests for every status code, restart, own player only and no extra fields.

## 4. The creator

- [x] 4.1 Add the creator panel with the preview, open it on the first sign-in, and show the head of the player's elf in place of the GitHub picture on the cards and in the account row (the players list carries the avatar, not the picture address). Verify: tests for the choices, saving, the first-login rule and the failed save; a screenshot.

## 5. Check

- [x] 5.1 Run all packages and `openspec validate`. Verify: all green.
