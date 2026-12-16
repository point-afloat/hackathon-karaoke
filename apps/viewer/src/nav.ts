// Finding a way around things. The plaza is cut into small square cells, each open or closed
// (a stall, the tent, the tree), and a path is searched over the open ones (A*, eight
// directions, no cutting corners), then straightened to the few points a walker has to go through.

export type Point = { x: number; y: number };

export type NavGrid = { cols: number; rows: number; cell: number; open: Uint8Array };

// A cell is open when `walkable` says so at its centre.
export function buildGrid(width: number, height: number, cell: number, walkable: (x: number, y: number) => boolean): NavGrid {
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const open = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) open[r * cols + c] = walkable((c + 0.5) * cell, (r + 0.5) * cell) ? 1 : 0;
  return { cols, rows, cell, open };
}

const cellOf = (grid: NavGrid, p: Point): { c: number; r: number } => ({
  c: Math.min(grid.cols - 1, Math.max(0, Math.floor(p.x / grid.cell))),
  r: Math.min(grid.rows - 1, Math.max(0, Math.floor(p.y / grid.cell))),
});
const centre = (grid: NavGrid, c: number, r: number): Point => ({ x: (c + 0.5) * grid.cell, y: (r + 0.5) * grid.cell });
const isOpen = (grid: NavGrid, c: number, r: number): boolean => c >= 0 && r >= 0 && c < grid.cols && r < grid.rows && grid.open[r * grid.cols + c] === 1;

export const isOpenAt = (grid: NavGrid, p: Point): boolean => {
  const { c, r } = cellOf(grid, p);
  return isOpen(grid, c, r);
};

// The open cell nearest to a point (the point's own cell if it is open); undefined if the whole grid is shut.
function nearestOpen(grid: NavGrid, p: Point): { c: number; r: number } | undefined {
  const start = cellOf(grid, p);
  if (isOpen(grid, start.c, start.r)) return start;
  let best: { c: number; r: number } | undefined;
  let bestDistance = Infinity;
  for (let radius = 1; radius < Math.max(grid.cols, grid.rows); radius++) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== radius) continue;
        const c = start.c + dc;
        const r = start.r + dr;
        if (!isOpen(grid, c, r)) continue;
        const d = Math.hypot(dc, dr);
        if (d < bestDistance) {
          best = { c, r };
          bestDistance = d;
        }
      }
    }
    if (best && bestDistance <= radius) return best; // nothing in a bigger ring can be nearer
  }
  return best;
}

// True when the straight line between two points stays on open cells.
export function lineClear(grid: NavGrid, a: Point, b: Point): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (grid.cell / 2)));
  for (let i = 0; i <= steps; i++) {
    if (!isOpenAt(grid, { x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps })) return false;
  }
  return true;
}

// The points to walk through to get from one place to another, not counting the start; the last is
// the goal (or, when the goal itself is shut, the nearest open spot to it). Empty when there is no way.
export function findPath(grid: NavGrid, from: Point, to: Point): Point[] {
  const s = nearestOpen(grid, from);
  const g = nearestOpen(grid, to);
  if (!s || !g) return [];
  // a goal in the thin shut margin round an obstacle is still walked to (the last hop); a goal deeper in is not
  const snapped = centre(grid, g.c, g.r);
  const goalPoint = Math.hypot(to.x - snapped.x, to.y - snapped.y) <= grid.cell * 1.5 ? to : snapped;
  if (lineClear(grid, from, goalPoint)) return [goalPoint];

  const { cols } = grid;
  const total = cols * grid.rows;
  const cost = new Float64Array(total).fill(Infinity);
  const parent = new Int32Array(total).fill(-1);
  const done = new Uint8Array(total);
  const startIndex = s.r * cols + s.c;
  const goalIndex = g.r * cols + g.c;
  const heuristic = (c: number, r: number): number => {
    const dx = Math.abs(c - g.c);
    const dy = Math.abs(r - g.r);
    return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
  };

  // a binary heap of [priority, index]
  const heap: Array<[number, number]> = [];
  const push = (item: [number, number]): void => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]![0] <= heap[i]![0]) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!];
      i = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l;
        if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i]!, heap[m]!];
        i = m;
      }
    }
    return top;
  };

  cost[startIndex] = 0;
  push([heuristic(s.c, s.r), startIndex]);
  while (heap.length > 0) {
    const [, current] = pop();
    if (done[current]) continue;
    done[current] = 1;
    if (current === goalIndex) break;
    const cc = current % cols;
    const cr = (current - cc) / cols;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dc === 0 && dr === 0) continue;
        const nc = cc + dc;
        const nr = cr + dr;
        if (!isOpen(grid, nc, nr)) continue;
        if (dc !== 0 && dr !== 0 && (!isOpen(grid, cc + dc, cr) || !isOpen(grid, cc, cr + dr))) continue; // no cutting corners
        const next = nr * cols + nc;
        const c = cost[current]! + (dc !== 0 && dr !== 0 ? Math.SQRT2 : 1);
        if (c < cost[next]!) {
          cost[next] = c;
          parent[next] = current;
          push([c + heuristic(nc, nr), next]);
        }
      }
    }
  }
  if (!done[goalIndex]) return [];

  const cells: Point[] = [];
  for (let i = goalIndex; i !== -1 && i !== startIndex; i = parent[i]!) cells.push(centre(grid, i % cols, Math.floor(i / cols)));
  cells.reverse();
  if (cells.length === 0) return [goalPoint];

  // straighten: from where we stand, go as far as a straight line allows
  const way: Point[] = [];
  let at = isOpenAt(grid, from) ? from : centre(grid, s.c, s.r);
  let i = 0;
  while (i < cells.length) {
    let far = i;
    for (let j = cells.length - 1; j > i; j--) {
      if (lineClear(grid, at, cells[j]!)) {
        far = j;
        break;
      }
    }
    at = cells[far]!;
    way.push(at);
    i = far + 1;
  }
  const last = way[way.length - 1]!;
  if (last.x !== goalPoint.x || last.y !== goalPoint.y) way.push(goalPoint); // the last hop into the margin
  return way;
}
