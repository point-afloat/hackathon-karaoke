# Proposal

## Why

The market feels hectic: crowds arrive every few seconds, cozy events fire often, figures wander and bob quickly, and a bar under every stall adds visual noise. You asked to remove the inventory bars and to calm the market down.

## What Changes

- The stock bar under each open stall is removed. A stall that is nearly out of stock still shows the low-stock sign; the stock is not shown otherwise.
- The sim's event rates are lowered, with the same logic: a visitor change happens with chance 0.06 per tick (was 0.2) and moves at most 6 visitors (was 10); stall boosts 0.02 (was 0.04), weather 0.008 (was 0.015), a treat for an elf 0.015 (was 0.03). The numbers are constants so they are easy to tune.
- The viewer moves slower: visitors wander at about half their speed (crossing the plaza takes about a minute), elves walk at 18 pixels a second (was 30), and the bobbing of visitors, elves, the pigeon and the low-stock sign is half as fast.

## Capabilities

### Modified Capabilities
- `market-scene`: sprites mode no longer shows the stock as a bar.

## Impact

- Code: `apps/viewer/src/draw.ts`, `layout.ts`; `packages/sim` (`VisitorChangeProducer.ts`, `CozyProducers.ts`).
- Recording and replay: the frame format does not change. Recorded days keep the events they have; new days simply contain fewer of them. The viewer plays any recording at its own calm pace.
- The sim's tick rate is not changed (still one tick per second by default, set by `TICK_MS`).

## Out of Scope

- Rebalancing stock, service score or task rules, and the tick interval.
- Changing how many events a recorded day already contains.
