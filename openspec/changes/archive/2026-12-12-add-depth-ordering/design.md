# Design

**Depth is the feet.** `stallDepth(slot)` is the stall rectangle's bottom (`y + h`), `TENT_DEPTH` the tent's. Both go into the existing list of items sorted by `y` in `drawScene`, before the figures so that equal values keep the structure behind. The sort is stable.

**Overlays stay overlays.** Low-stock signs and sparkles are drawn after the sorted items, as before the change they were drawn after all stalls.
