import { randomUUID, type UUID } from "node:crypto";
import type { SimInput } from "../../../packages/sim/src/input/SimInput";

export const MAX_VISITOR_DELTA = 100;
export const MAX_STALL_STOCK = 100; // the maximum stock of a stall

export type ParsedDebugAction =
  | { ok: true; input: SimInput; workerId?: UUID }
  | { ok: false; error: string };

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value: unknown): value is UUID => typeof value === "string" && UUID_SHAPE.test(value);

// Turns the body of a debug call into the input it stands for. `add_worker` gets a
// fresh random worker id, which is also returned so the caller can tell the sender.
export function parseDebugAction(body: unknown, newId: () => UUID = randomUUID): ParsedDebugAction {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "body must be a JSON object" };
  }
  const { action, workerId, delta, stallId, stock } = body as Record<string, unknown>;

  switch (action) {
    case "add_worker": {
      const id = newId();
      return { ok: true, input: { type: "worker_join", workerId: id }, workerId: id };
    }
    case "remove_worker":
      if (!isUuid(workerId)) return { ok: false, error: "workerId must be a UUID" };
      return { ok: true, input: { type: "worker_release", workerId } };
    case "visitors":
      if (typeof delta !== "number" || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > MAX_VISITOR_DELTA) {
        return { ok: false, error: `delta must be a whole number other than 0, at most ${MAX_VISITOR_DELTA} either way` };
      }
      return { ok: true, input: { type: "visitor_change", delta } };
    case "create_task":
      if (!isUuid(stallId)) return { ok: false, error: "stallId must be a UUID" };
      return { ok: true, input: { type: "create_task", stallId } };
    case "boost_stall":
      if (!isUuid(stallId)) return { ok: false, error: "stallId must be a UUID" };
      return { ok: true, input: { type: "boost_stall", stallId } };
    case "musician":
      if (!isUuid(stallId)) return { ok: false, error: "stallId must be a UUID" };
      return { ok: true, input: { type: "boost_stall", stallId, reason: "street_musician" } };
    case "weather":
      return { ok: true, input: { type: "weather" } };
    case "stripes":
      return { ok: true, input: { type: "find_stripes", workerId: newId() } };
    case "befana":
      return { ok: true, input: { type: "call_befana" } };
    case "open_market":
      return { ok: true, input: { type: "open_market" } };
    case "open_first_stall":
      return { ok: true, input: { type: "open_first_stall" } };
    case "choir":
      return { ok: true, input: { type: "choir" } };
    case "treat_worker":
      if (!isUuid(workerId)) return { ok: false, error: "workerId must be a UUID" };
      return { ok: true, input: { type: "treat_worker", workerId } };
    case "add_stall":
      if (stock === undefined) return { ok: true, input: { type: "add_stall" } };
      if (typeof stock !== "number" || !Number.isInteger(stock) || stock < 0 || stock > MAX_STALL_STOCK) {
        return { ok: false, error: `stock must be a whole number from 0 to ${MAX_STALL_STOCK}` };
      }
      return { ok: true, input: { type: "add_stall", stock } };
    default:
      return { ok: false, error: "unknown action" };
  }
}
