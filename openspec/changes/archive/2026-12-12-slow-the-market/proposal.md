# Proposal

## Why

The market fills within minutes and the stall drains within a quarter minute of a crowd arriving. The game is meant to be slow and calm, something to watch grow over hours.

## What Changes

- The visitor count takes one step of at most 1 every 120 ticks (about two minutes) instead of a step of up to 4 every tick. Filling the market from 10 to about 55 visitors takes about an hour.
- A stall sells `visitors x share x 0.01` stock per tick (a fraction, no longer a whole number per visitor): one stall with 10 visitors needs about a quarter hour to empty.
- Random events are rarer: a visitor change about every four minutes and at most 3 visitors, weather about 4 an hour and 1 to 3 visitors, a boost about 14 an hour, a treat about 11 an hour.
- Stock becomes a fraction. Nothing else uses it as a whole number except the debug stall input, which keeps its whole-number starting stock.

## Capabilities

### Modified Capabilities
- `market-service`: the visitor drift is slow.
- `cozy-events`: the sales per visitor and the event chances.

## Impact

- Code: `packages/sim` (`Service.ts`, `loop.ts`, `StallSystem.ts`, `VisitorChangeProducer.ts`, `CozyProducers.ts`, `cozy.ts`) and their tests.
- Recording and replay: the frame format does not change, but a stall's stock may now carry decimals; recorded days from before this change replay as they were recorded.
- A new day behaves differently from an old one with the same seed.

## Out of Scope

- The tick interval, task timing and elf speed, and the service score weights.
