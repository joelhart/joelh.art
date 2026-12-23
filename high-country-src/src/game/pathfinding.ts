export interface GridPoint {
  tx: number;
  ty: number;
}

const DIRS = [
  { dx: 1, dy: 0, cost: 1 },
  { dx: -1, dy: 0, cost: 1 },
  { dx: 0, dy: 1, cost: 1 },
  { dx: 0, dy: -1, cost: 1 },
  { dx: 1, dy: 1, cost: 1.414 },
  { dx: -1, dy: 1, cost: 1.414 },
  { dx: 1, dy: -1, cost: 1.414 },
  { dx: -1, dy: -1, cost: 1.414 },
];

function heuristic(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return (dx + dy) + (1.414 - 2) * Math.min(dx, dy);
}

function keyOf(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export interface PathOptions {
  /** Stop once within this Chebyshev/Euclidean tile distance (e.g. 1 for adjacent gathering). */
  stopAdjacent?: boolean;
  /** Maximum expanded nodes to keep mobile frame times snappy. */
  maxNodes?: number;
}

/**
 * Reliable grid-based A* pathfinder with corner-cut prevention and closest-reachable fallback.
 */
export function findPath(
  startTx: number,
  startTy: number,
  goalTx: number,
  goalTy: number,
  isWalkable: (tx: number, ty: number) => boolean,
  options: PathOptions = {}
): GridPoint[] {
  const stopAdjacent = options.stopAdjacent ?? false;
  const maxNodes = options.maxNodes ?? 750;

  if (stopAdjacent) {
    const dx = startTx - goalTx;
    const dy = startTy - goalTy;
    if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && (dx !== 0 || dy !== 0)) {
      if (dx === 0 || dy === 0 || isWalkable(goalTx + dx, goalTy) || isWalkable(goalTx, goalTy + dy)) {
        return [];
      }
    }
  } else if (startTx === goalTx && startTy === goalTy) {
    return [];
  }

  // Build valid goal set when stopping adjacent to an obstacle (tree, boulder, water edge)
  const isGoal = (tx: number, ty: number) => {
    if (stopAdjacent) {
      const dx = tx - goalTx;
      const dy = ty - goalTy;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (dx === 0 && dy === 0)) return false;
      if (dx !== 0 && dy !== 0) {
        return isWalkable(goalTx + dx, goalTy) || isWalkable(goalTx, goalTy + dy);
      }
      return true;
    }
    return tx === goalTx && ty === goalTy;
  };

  const open: Array<{ tx: number; ty: number; key: string; g: number; f: number }> = [];
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>();
  const closed = new Set<string>();
  const coords = new Map<string, GridPoint>();

  const startKey = keyOf(startTx, startTy);
  gScore.set(startKey, 0);
  coords.set(startKey, { tx: startTx, ty: startTy });
  open.push({ tx: startTx, ty: startTy, key: startKey, g: 0, f: heuristic(startTx, startTy, goalTx, goalTy) });

  let bestFallbackKey = startKey;
  let bestFallbackDist = heuristic(startTx, startTy, goalTx, goalTy);
  let expanded = 0;

  while (open.length > 0 && expanded < maxNodes) {
    // Pick lowest f-score node
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const current = open.splice(bestIdx, 1)[0];
    if (closed.has(current.key)) continue;
    closed.add(current.key);
    expanded++;

    if (isGoal(current.tx, current.ty)) {
      return reconstruct(cameFrom, coords, current.key, startKey);
    }

    const hCur = heuristic(current.tx, current.ty, goalTx, goalTy);
    if (hCur < bestFallbackDist) {
      bestFallbackDist = hCur;
      bestFallbackKey = current.key;
    }

    for (let i = 0; i < DIRS.length; i++) {
      const d = DIRS[i];
      const nx = current.tx + d.dx;
      const ny = current.ty + d.dy;
      const nKey = keyOf(nx, ny);
      if (closed.has(nKey)) continue;

      if (!isWalkable(nx, ny)) continue;

      // Prevent diagonal corner cutting through trees/rocks/water
      if (d.dx !== 0 && d.dy !== 0) {
        if (!isWalkable(current.tx + d.dx, current.ty) || !isWalkable(current.tx, current.ty + d.dy)) {
          continue;
        }
      }

      const tentativeG = current.g + d.cost;
      const prevG = gScore.get(nKey);
      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(nKey, current.key);
        gScore.set(nKey, tentativeG);
        coords.set(nKey, { tx: nx, ty: ny });
        open.push({
          tx: nx,
          ty: ny,
          key: nKey,
          g: tentativeG,
          f: tentativeG + heuristic(nx, ny, goalTx, goalTy),
        });
      }
    }
  }

  // Fallback to closest reachable tile only for free ground movement (never reach across rivers)
  if (bestFallbackKey !== startKey && !stopAdjacent) {
    return reconstruct(cameFrom, coords, bestFallbackKey, startKey);
  }
  return [];
}

function reconstruct(
  cameFrom: Map<string, string>,
  coords: Map<string, GridPoint>,
  endKey: string,
  startKey: string
): GridPoint[] {
  const path: GridPoint[] = [];
  let cur: string | undefined = endKey;
  while (cur && cur !== startKey) {
    const pt = coords.get(cur);
    if (pt) path.push(pt);
    cur = cameFrom.get(cur);
  }
  path.reverse();
  return path;
}
