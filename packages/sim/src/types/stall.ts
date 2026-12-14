import type { UUID } from "node:crypto";

type StockItems = "mulled wine" | "candles";
type Inventory = Partial<Record<StockItems, number>>;

export type Stall = {
  id: UUID;
  type: string;
  baseAttractiveness: number;
  //inventory: Inventory;
  stock: number;
  maxStock: number;
  modifiers: StallModifier[];
}

export type StallModifier = {
  factor: number;
  expiresAtTick: number;
  // Why the stall is popular (a stall boost's reason, such as "street_musician"), so a viewer can show it; missing for other modifiers and in older days.
  reason?: string;
}


