# Design

## Decisions

**1. A slow step, not a smaller target.** The target stays 5 to 60; only the speed changes (`STEP_EVERY_TICKS = 120`, `MAX_STEP = 1`). The step takes the tick as input, so it stays pure and reproducible.

**2. Fractional stock.** `SALE_PER_VISITOR = 0.01`: a stall loses `visitors x share x 0.01` per tick. The viewer only compares stock to the maximum, so decimals are harmless; the monitor prints the stock rounded as before.

**3. The events matter more than they look.** Weather alone, at its old rate, added about 150 visitors an hour and defeated any slow drift. All chances are constants in one place each.

## Risks / Trade-offs

- With rare events, an hour can pass with few visible changes. The constants can be raised again.
