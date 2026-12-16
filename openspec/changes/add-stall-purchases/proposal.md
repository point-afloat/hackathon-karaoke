## Why

The stalls sell to the visitors, but the players themselves cannot buy anything, and the coins their elves earn from finished tasks have no use. Letting a player spend those coins at a stall ties the work (commits and agent tasks) to something they can see and feel in the market.

## What Changes

- A signed-in player clicks an open stall (the stall interior already opens on a click) and sees the goods of that stall with their prices and their own coins. A "Buy" button buys one item.
- A new sim input `buy_item` (worker, stall, item) is validated in the sim (the elf exists, the stall is open and offers the item, enough coins, enough stock, the per-item limit not reached). A valid purchase takes the price in coins from the elf and one unit of stock from the stall, then applies the item's effect.
- Goods have two kinds of effect, from a checked-in catalogue:
  - **cosmetic**: a hat, a scarf and the like; the elf wears it (shown in the scene and on its player card), no effect on the game;
  - **boost** with a trade-off: for example mulled wine cheers the elf (stamina at once) but makes it sluggish (its tasks take twice as long) for a while.
- A new route `POST /api/purchase` (sign-in, same origin, rate limited like the preferences route) turns a purchase into the input; `GET /api/goods` serves the catalogue to the panel.
- The elf's state carries what it wears and until when it is sluggish, so the viewer draws and replays it from frames without sim code. Old recordings stay valid (missing fields mean none).

## Capabilities

### New Capabilities
- `stall-purchases`: the goods catalogue, which stall offers what, the validation and the effects of a purchase, and the rules for coins, stock and limits.

### Modified Capabilities
- `worker-lifecycle`: coins can now be spent; an elf can wear cosmetics and be cheered or sluggish for a while (task progress slows while sluggish).
- `sim-input`: a new input type `buy_item`.
- `market-server`: the purchase route and the goods route.
- `market-scene`: a stall interior with goods to buy; elves show what they wear and look sluggish.
- `market-hud`: the player's coins and a "bought" message.

## Impact

`packages/sim` (a goods catalogue file and its check, the `buy_item` input and event, the worker fields `wears` and `sluggishUntilTick`, task progress, stamina), `apps/server` (a purchase route, `GET /api/goods`, wiring in `server.ts`), `apps/viewer` (the interior panel, elf cosmetics, coins display), `SIGN_IN.md` only if a setting is added (none planned). No database: the state lives in the sim and the day file.

**Out of scope:** real money; trading or gifting between players; changing the visitor sales rules (`SALE_PER_VISITOR`); the tombola and the briefs; refunds; a shop for the stall's own boosts (stall popularity).

**Replay impact:** `buy_item` is an input, so it enters the tick record as an event and old recordings never contain it. The new elf fields (`wears`, `sluggishUntilTick`) and the changed stock and coins are in every frame's state; a viewer draws a finished day from the frames and does not need the catalogue (the catalogue is only used by the live shop panel). Old days have none of the fields and play as before.
