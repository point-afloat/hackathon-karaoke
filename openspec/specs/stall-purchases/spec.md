# stall-purchases Specification

## Purpose

Lets a player spend the coins of their elf at a stall for goods with a cosmetic or boost effect, as an input to the sim that is validated and recorded like any other.

## Requirements

### Requirement: The goods come from a checked catalogue
The goods SHALL be listed in a checked-in table of the sim with, for each item, an id, a name, a price in whole coins (1 to 20), a stock use (default 1), a kind (`cosmetic` or `boost`) and a limit per elf (default 1); a boost SHALL also give its effects (stamina gained, and for a trade-off the number of sluggish ticks and the speed factor). The file SHALL also list shelves of item ids. A broken file (an unknown kind, a price outside the range, a duplicate id, a shelf naming an unknown item, no shelf) SHALL fail the checks naming the field.

#### Scenario: A broken catalogue
- **WHEN** an item has a price of 0
- **THEN** the check fails and names the item and the field

### Requirement: A stall offers one shelf
Stall number `i` (its place in the list of stalls) SHALL offer the items of shelf `i` modulo the number of shelves. The market has six shelves, one for each of its six stalls in the order of their names in the viewer (Mulled Wine, Gifts & Stars, Bakery, Wood & Toys, Stars & Books, Cheese), so a stall sells what it looks like it sells: mulled wine only at the Mulled Wine stall, bûche de Noël and almonds at the Bakery, cheese only at the Cheese stall, and a real star as a cosmetic at each star stall (Sirius at Gifts & Stars, Polaris at Stars & Books). The shelves SHALL NOT share a good: each good is sold at exactly one stall, and every good is sold somewhere (Mulled Wine: mulled wine; Gifts & Stars: Sirius and the red scarf; Bakery: bûche de Noël and roasted almonds; Wood & Toys: the wooden horse, the candle lantern and the green hat; Stars & Books: Polaris and the book of stars; Cheese: cheese). The wooden horse and the book of stars are cosmetics. The bûche de Noël SHALL also make the elf work twice as fast for two minutes (120 ticks), the same effect as a treat; a longer speed-up already running SHALL NOT be shortened. The same stall SHALL offer the same goods all day.

#### Scenario: Shelves repeat
- **WHEN** there are 6 shelves and 7 stalls
- **THEN** the seventh stall offers the items of the first shelf

### Requirement: A purchase is a validated input
A `buy_item` input (worker id, stall id, item id) SHALL make one event only when: the elf exists and is not leaving, the stall is in the list of stalls (a stall enters it when it opens), the item is on that stall's shelf, the elf has at least the price in coins, the stall has at least the stock use, and the elf has not reached the item's limit. Otherwise it SHALL make no event and change nothing.

#### Scenario: Not enough coins
- **WHEN** an elf with 3 coins tries to buy an item that costs 4
- **THEN** no event is made and nothing changes

#### Scenario: A valid purchase
- **WHEN** an elf with 10 coins buys mulled wine (4 coins) at a stall with stock 8
- **THEN** the elf has 6 coins and the stall has 7 stock

### Requirement: A cosmetic is worn
A bought cosmetic SHALL be added to the elf's `wears` list. It SHALL have no other effect on the game.

#### Scenario: A hat
- **WHEN** an elf buys a green hat
- **THEN** its `wears` list ends with the hat's id and nothing else about its work changes

### Requirement: A boost cheers and may slow
A bought boost SHALL add its stamina to the elf's stamina (never above the maximum). A boost with a trade-off SHALL also set `sluggishUntilTick` to the current tick plus its sluggish ticks (never shorter than an effect already running). While sluggish, the elf's tasks SHALL progress at the item's factor (one half for mulled wine) instead of at full speed; a treat that is also active SHALL still double, so the two cancel. The sluggishness SHALL end by itself.

#### Scenario: Mulled wine
- **WHEN** an elf with stamina 50 buys mulled wine
- **THEN** its stamina is 90, and for 300 ticks its running task loses half a tick of work per tick

### Requirement: Buying never breaks the market
A purchase SHALL NOT take stock below zero, SHALL NOT make coins negative, and SHALL NOT change what visitors buy from the stall other than through the stock it uses. The visitor sales rules SHALL stay unchanged.

#### Scenario: Last unit
- **WHEN** a stall has stock 1 and an elf buys an item that uses 1
- **THEN** the stall has stock 0 and the next purchase there is refused
