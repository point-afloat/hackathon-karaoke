# Proposal

## Why

Stalls and the tent were drawn first, and only then the figures, trees and animals sorted by their feet. So an elf or visitor standing behind a stall was drawn over it, as if in front.

## What Changes

- The tent and every stall join the list of things sorted by their feet (the bottom edge of the stall or tent). A figure whose feet are above that line is drawn behind it, one below it in front. Ties keep stalls and the tent first.
- The low-stock signs and sparkles of stalls stay on top of everything, so a stall in front never covers them.

## Capabilities

### Modified Capabilities
- `market-scene`: things in the plaza are drawn back to front including stalls and the tent.

## Impact

- Code: `apps/viewer` (`draw.ts`, `layout.ts`). Nothing in the sim, the server or the recording.
- Recording and replay: not affected; this only changes drawing.

## Out of Scope

- Letting visitors walk behind stalls: their keep-out rectangles are unchanged.
- Depth for the HUD, the tent interior or the background picture.
