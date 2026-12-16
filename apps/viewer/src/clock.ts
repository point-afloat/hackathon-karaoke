// The market's time: when the day starts and how long a tick is. The server sends it.
// `tree` is how the Christmas tree's time line runs (see treeLights.ts); older servers do not send it.
export type Clock = { startAt: string; tickMs: number; tree?: { start: string; end: string; slotMinutes: number; tz: string; players: number } };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const pad = (n: number): string => String(n).padStart(2, "0");

// "Tue 16.12.2026 10:01:30" for the given tick. `utc` is for tests; the page uses
// the viewer's local time.
export function formatClock(clock: Clock, tick: number, utc = false): string {
  const d = new Date(Date.parse(clock.startAt) + tick * clock.tickMs);
  const get = (u: () => number, l: () => number) => (utc ? u() : l());
  const day = DAYS[get(() => d.getUTCDay(), () => d.getDay())]!;
  const date = `${pad(get(() => d.getUTCDate(), () => d.getDate()))}.${pad(get(() => d.getUTCMonth(), () => d.getMonth()) + 1)}.${get(() => d.getUTCFullYear(), () => d.getFullYear())}`;
  const time = `${pad(get(() => d.getUTCHours(), () => d.getHours()))}:${pad(get(() => d.getUTCMinutes(), () => d.getMinutes()))}:${pad(get(() => d.getUTCSeconds(), () => d.getSeconds()))}`;
  return `${day} ${date} ${time}`;
}
