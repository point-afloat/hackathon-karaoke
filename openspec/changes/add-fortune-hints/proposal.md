## Why

The brief a player draws is one line and a constraint, which some players will want a nudge on. The fortune teller's tent already has a crystal ball that tells fortunes, and the elves' coins now have a use (the stall goods); a bought hint gives the tent a purpose and gives coins a second thing to be spent on.

## What Changes

- A signed-in player with a brief and an elf clicks the crystal ball in the tent and can ask for a hint: a short creative idea for their own brief. A hint costs a fixed number of coins (4) and each player may buy up to 3.
- The hint is written by Mistral from the title and tagline of the player's brief only (never the constraint, the name or the login), checked (not empty, at most 40 words), and replaced by a curated fallback when Mistral is off, slow, fails or fails the check. A paid hint is always delivered.
- The hint is private like the brief: stored on the server (a new `hints` table), shown only to its owner (in the tent right after buying and in the brief panel under the brief), and never in the stream, the snapshot, the day file or the console.
- The coins are spent in the sim, so replays agree: a new input `buy_hint` makes a public event `hint_buy` (no text) when valid, and the elf carries a public counter `hints` so the viewer can show how many are left.
- A new route `POST /api/hint` (sign-in, same origin, rate limited, one at a time per player) turns the request into the input, waits for the sim to take the coins, then writes and stores the hint.
- The pool file gets two new fields, `hintPrompt` and `hintFallbacks`, checked at start.

## Capabilities

### New Capabilities
- `fortune-hints`: the price and limit, the paid-then-delivered flow, privacy of hints, and the crystal ball offer.

### Modified Capabilities
- `secret-briefs`: hints are part of the private view of a brief and are never public.
- `mistral-riddles`: Mistral also writes hints, from the title and tagline only, with checks and a fallback.
- `brief-pools`: the pool file also holds `hintPrompt` and `hintFallbacks`.
- `sim-input`: a new input `buy_hint`.
- `worker-lifecycle`: a hints counter and coins spent on hints.
- `market-server`: the hint route.
- `market-scene`: the crystal ball offers a hint.
- `market-hud`: the ticker line for a bought hint.

## Impact

`packages/sim` (the `buy_hint` input and `hint_buy` event, worker field `hints`, constants), `apps/server/src/briefs/` (pool fields and checks, hint writer, store table `hints`, the hint route), `apps/server/src/server.ts`, `apps/viewer` (tent panel, brief panel, ticker line), `SIGN_IN.md`, and `brief-pools.json` (new fields; the version stays 7 unless the user bumps it). The briefs database gets one new table, added when missing.

**Out of scope:** hints for other players or public hints; hints about the constraint; refunds; a price that rises per hint; changing how briefs are drawn; the tombola; the stall goods.

**Replay impact:** a new input and event (`buy_hint`, `hint_buy`) and a new worker field (`hints`); the elf's coins in the frames go down by the price. The hint text is recorded nowhere. Old recordings never contain the event or the field (missing means 0) and play as before; the viewer needs no sim code.
