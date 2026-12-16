# Proposal

## Why

The row of five stars in the HUD, lit by the service score, makes the scene feel hectic. You asked to remove it.

## What Changes

- The HUD no longer draws the star meter. The service score stays in the state and in recordings; it is only not shown.

## Capabilities

### Modified Capabilities
- `market-scene`: the requirement "The scene shows the cheer" is removed.

## Impact

- Code: `apps/viewer/src/draw.ts`, its tests and an unused palette colour. Recordings and the sim are unchanged.
- The twinkling stars over a popular stall and over a treated elf stay.

## Out of Scope

- Any other HUD change (the HUD redesign is separate).
