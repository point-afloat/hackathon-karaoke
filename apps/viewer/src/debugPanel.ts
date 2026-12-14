// The test controls: what each button press asks the server to do. Pure, so it can
// be tested without a page.
export type DebugAction =
  | { action: "add_worker" }
  | { action: "remove_worker"; workerId: string }
  | { action: "visitors"; delta: number }
  | { action: "create_task"; stallId: string }
  | { action: "add_stall"; stock?: number }
  | { action: "boost_stall"; stallId: string }
  | { action: "musician"; stallId: string }
  | { action: "weather" }
  | { action: "choir" }
  | { action: "open_market" }
  | { action: "open_first_stall" }
  | { action: "befana" }
  | { action: "stripes" }
  | { action: "treat_worker"; workerId: string };

export type Press =
  | { kind: "add_worker" }
  | { kind: "remove_worker"; workerId: string | undefined }
  | { kind: "visitors"; delta: number }
  | { kind: "create_task"; stallId: string | undefined }
  | { kind: "add_stall"; stock?: number }
  | { kind: "boost_stall"; stallId: string | undefined }
  | { kind: "musician"; stallId: string | undefined }
  | { kind: "weather" }
  | { kind: "choir" }
  | { kind: "open_market" }
  | { kind: "open_first_stall" }
  | { kind: "befana" }
  | { kind: "stripes" }
  | { kind: "treat_worker"; workerId: string | undefined };

// The action for a press, or nothing when it needs a choice that has not been made.
export function actionFor(press: Press): DebugAction | undefined {
  switch (press.kind) {
    case "add_worker":
      return { action: "add_worker" };
    case "remove_worker":
      return press.workerId ? { action: "remove_worker", workerId: press.workerId } : undefined;
    case "visitors":
      return { action: "visitors", delta: press.delta };
    case "create_task":
      return press.stallId ? { action: "create_task", stallId: press.stallId } : undefined;
    case "boost_stall":
      return press.stallId ? { action: "boost_stall", stallId: press.stallId } : undefined;
    case "musician":
      return press.stallId ? { action: "musician", stallId: press.stallId } : undefined;
    case "weather":
      return { action: "weather" };
    case "choir":
      return { action: "choir" };
    case "open_market":
      return { action: "open_market" };
    case "open_first_stall":
      return { action: "open_first_stall" };
    case "befana":
      return { action: "befana" };
    case "stripes":
      return { action: "stripes" };
    case "treat_worker":
      return press.workerId ? { action: "treat_worker", workerId: press.workerId } : undefined;
    case "add_stall":
      return press.stock === undefined ? { action: "add_stall" } : { action: "add_stall", stock: press.stock };
  }
}

// What to tell the user about the server's answer.
export function describeAnswer(status: number, body: { error?: string } | undefined): string {
  if (status === 202) return "Sent. It happens on the next tick.";
  return `Refused (${status}): ${body?.error ?? "no reason given"}`;
}

export async function sendDebugAction(action: DebugAction): Promise<string> {
  try {
    const response = await fetch("/api/debug", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(action),
    });
    const body = (await response.json().catch(() => undefined)) as { error?: string } | undefined;
    return describeAnswer(response.status, body);
  } catch (error) {
    return `Could not reach the server: ${String(error)}`;
  }
}
