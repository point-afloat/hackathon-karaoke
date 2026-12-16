import type { ViewEvent, ViewRecording, ViewState } from "./recording.js";
import { shortId } from "./view.js";

// How the ticker names an elf: the player's name when the players list has one, else "Elf" and the short id.
export type NameOf = (workerId: string) => string | undefined;
export const elfName = (workerId: string, nameOf?: NameOf): string => nameOf?.(workerId) ?? `Elf ${shortId(workerId)}`;

// Cozy events in friendly sentences, by reason or kind.
const BOOST_TEXT: Record<string, (stall: string) => string> = {
  cat_in_window: (s) => `A cat sits in the window of stall ${s}. Everyone wants a look!`,
  street_musician: (s) => `A street musician plays by stall ${s}. The crowd gathers.`,
  featured_in_paper: (s) => `Stall ${s} made the town paper. Look at that queue!`,
  choir_nearby: (s) => `The choir's song carries to stall ${s}. Guests linger there.`,
};
const WEATHER_TEXT: Record<string, string> = {
  soft_snow: "Soft snow begins to fall. Guests stop to watch.",
  starry_sky: "The sky clears to a sea of stars. More guests wander in.",
  gingerbread_breeze: "A warm breeze smells of gingerbread. Noses lead guests in.",
};
const TREAT_TEXT: Record<string, (elf: string) => string> = {
  hot_cocoa: (e) => `${e} gets hot cocoa and zooms about.`,
  gingerbread: (e) => `${e} nibbles a gingerbread star and works twice as fast.`,
  knitted_scarf: (e) => `${e} gets a knitted scarf and feels unstoppable.`,
};

// One event in words, or nothing when there is nothing to say.
export function narrate(event: ViewEvent, nameOf?: NameOf): string | undefined {
  switch (event.type) {
    case "visitor_change": {
      const delta = event.delta ?? 0;
      if (delta > 0) return delta === 1 ? "A visitor arrives" : `A crowd of ${delta} visitors arrives`;
      if (delta < 0) return -delta === 1 ? "A visitor heads home" : `${-delta} visitors head home`;
      return undefined;
    }
    case "worker_join":
      return event.workerId ? `${elfName(event.workerId, nameOf)} joined the market` : undefined;
    case "worker_release":
      return event.workerId
        ? `${elfName(event.workerId, nameOf)} leaves after finishing their task`
        : undefined;
    case "task_create":
      return event.stallId ? `A refill job is posted for stall ${shortId(event.stallId)}` : undefined;
    case "stall_boost":
      return event.stallId && event.reason && BOOST_TEXT[event.reason]
        ? `${BOOST_TEXT[event.reason]!(shortId(event.stallId))}`
        : undefined;
    case "weather":
      return event.kind && WEATHER_TEXT[event.kind] ? WEATHER_TEXT[event.kind]! : undefined;
    case "choir":
      return "A choir comes in through the gate to sing by the tree";
    case "worker_treat":
      return event.workerId && event.reason && TREAT_TEXT[event.reason]
        ? TREAT_TEXT[event.reason]!(elfName(event.workerId, nameOf))
        : undefined;
    case "worker_level_up":
      return event.workerId && event.level !== undefined
        ? `${elfName(event.workerId, nameOf)} reached level ${event.level}!`
        : undefined;
    case "stripes_found":
      return event.workerId ? `${nameOf?.(event.workerId) ?? "Someone"} found Waldo!` : "Someone found Waldo!";
    case "hint_buy":
      return `${event.workerId ? elfName(event.workerId, nameOf) : "Someone"} asked the fortune teller for a hint`;
    case "item_buy":
      return event.itemId ? `${elfName(event.workerId ?? "", nameOf)} bought ${event.itemId.replace(/_/g, " ")}` : undefined;
    case "befana_arrive":
      return "La Befana comes in through the gate: everyone gets a surprise!";
    case "market_open":
      return "The market opens! Time to dress your elves";
    case "stall_add":
      // the opening rule says why: the first one is told with the opening itself, the others are the team's doing
      if (event.reason === "market_open") return "The first stall opens its shutters";
      if (event.reason === "activity") return "A busy team has done it again: another stall opens";
      return event.stock !== undefined && event.stock <= 20
        ? "A new stall opens, nearly out of stock"
        : "A new stall opens";
    default:
      return undefined;
  }
}

// The troubles of visitors in words: how it is posted, and what the elf did about it.
export const PROBLEM_TEXT: Record<string, { posted: string; solved: (elf: string) => string }> = {
  lost_mitten: { posted: "A visitor has lost a mitten", solved: (e) => `${e} finds the mitten under a barrel` },
  lost_child_hat: { posted: "A little one has lost their hat", solved: (e) => `${e} returns the hat, slightly chewed by a pigeon` },
  cold_hands: { posted: "A visitor's hands are freezing", solved: (e) => `${e} lends a pair of warm gloves` },
  wrong_stall: { posted: "A visitor is looking for the wrong stall", solved: (e) => `${e} points the way, with a map and a smile` },
  sticky_cinnamon: { posted: "A visitor is covered in cinnamon sugar", solved: (e) => `${e} brushes them off with a tea towel` },
  snowball_in_scarf: { posted: "A snowball has landed in a visitor's scarf", solved: (e) => `${e} fishes the snowball out` },
  tangled_lights: { posted: "A visitor is tangled in fairy lights", solved: (e) => `${e} untangles them, and they glow again` },
  lost_gift_list: { posted: "A visitor has lost their gift list", solved: (e) => `${e} helps them remember all twelve gifts` },
  no_change: { posted: "A visitor has only a very large coin", solved: (e) => `${e} finds change in the bottom of a biscuit tin` },
  frozen_nose: { posted: "A visitor's nose has gone quite red", solved: (e) => `${e} hands over a warm mug to hold` },
  stuck_in_garland: { posted: "A visitor is stuck in a garland", solved: (e) => `${e} frees them with great care` },
  wants_a_selfie: { posted: "A visitor wants a picture with an elf", solved: (e) => `${e} smiles for the picture` },
  dropped_chestnuts: { posted: "A visitor has dropped their chestnuts", solved: (e) => `${e} gathers them up` },
  lost_the_group: { posted: "A visitor has lost their group", solved: (e) => `${e} reunites them near the tree` },
};

// What changed between two states that is not an event of its own: a visitor needs help, an elf helps.
// ( Tasks the sim makes by itself leave no event, so they are read from the state.
export function helpLines(before: ViewState, after: ViewState, nameOf?: NameOf): string[] {
  const lines: string[] = [];
  // visitors in need: posted when the task turns up, solved when a task somebody was on is gone
  for (const t of after.SimTasks) {
    const text = t.type === "help_visitor" && t.problem ? PROBLEM_TEXT[t.problem] : undefined;
    if (text && !before.SimTasks.some((b) => b.id === t.id)) lines.push(text.posted);
  }
  for (const b of before.SimTasks) {
    const text = b.type === "help_visitor" && b.problem ? PROBLEM_TEXT[b.problem] : undefined;
    if (text && b.assignee && !after.SimTasks.some((t) => t.id === b.id)) lines.push(text.solved(elfName(b.assignee, nameOf)));
  }
  return lines;
}

// The last `n` messages up to and including the position, oldest first. Scanning
// back from the position keeps scrubbing stateless.
// The choir, and the boosts it gives the stalls, are told only while it is there: a choir event that the sim ignored (one was already singing) tells nothing, and the line goes
// when the choir has left, or the news would say "a choir comes in" for as long as nothing newer is said. A day recorded before the
// state kept the choir cannot tell, so it keeps every line as it was.
function choirStillHere(e: ViewEvent, eventState: ViewState, shownState: ViewState): boolean {
  if (e.type === "stall_boost" && e.reason === "choir_nearby") {
    // the boost a choir gives a stall belongs to the choir singing when it was given: told while that choir is still here
    return shownState.choir !== undefined && (eventState.choir === undefined || shownState.choir.id === eventState.choir.id);
  }
  if (e.type !== "choir" || eventState.choir === undefined) return true;
  return eventState.choir.id === e.id && shownState.choir?.id === e.id;
}

export function messagesUpTo(recording: ViewRecording, position: number, n: number, nameOf?: NameOf): string[] {
  const found: string[] = [];
  const upTo = Math.min(position, recording.frames.length);
  const shown = upTo >= 1 ? recording.frames[upTo - 1]!.state : recording.initialState;
  for (let p = upTo; p >= 1 && found.length < n; p--) {
    const frame = recording.frames[p - 1]!;
    const before = p === 1 ? recording.initialState : recording.frames[p - 2]!.state;
    const lines = [...frame.events.filter((e) => choirStillHere(e, frame.state, shown)).flatMap((e) => narrate(e, nameOf) ?? []), ...helpLines(before, frame.state, nameOf)];
    for (let i = lines.length - 1; i >= 0 && found.length < n; i--) found.push(lines[i]!);
  }
  return found.reverse();
}
