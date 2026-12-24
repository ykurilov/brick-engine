import { CELL, type WalkableGround } from './walkableGround';

/** Points of a way are this far from each other at most. */
export const WAY_STEP = 0.2;
const LOOK_STEP = CELL / 2;
const ROUNDINGS = 24;

/** A smooth way over the plan. */
export interface Way {
  x: number[];
  z: number[];
  /** Metres from the beginning to every point. */
  along: number[];
  length: number;
}

/**
 * The shortest way from a point to a square, with its corners rounded. `taken` marks the squares where somebody is or
 * is going to be. Null when there is no way.
 */
export function findWay(ground: WalkableGround, x: number, z: number, goal: number, taken: Uint8Array): Way | null {
  const start = squareNear(ground, x, z);
  if (start === goal || taken[goal]) return null;
  const isOpen = (cell: number) => cell >= 0 && ground.reachable[cell] === 1 && (taken[cell] === 0 || cell === start);
  const squares = shortestWay(ground, start, goal, isOpen);
  if (!squares) return null;
  const corners = [{ x, z }, ...pullTight(ground, squares, isOpen).map((cell) => ({ x: ground.xOf(cell), z: ground.zOf(cell) }))];
  return roundCorners(ground, corners, isOpen);
}

/** Somebody who has not come out yet starts from the entrance. */
function squareNear(ground: WalkableGround, x: number, z: number): number {
  let nearest = ground.entrance;
  let distance = Infinity;
  ground.forEachWithin(x, z, CELL * 1.5, (cell) => {
    const away = Math.hypot(ground.xOf(cell) - x, ground.zOf(cell) - z);
    if (!ground.reachable[cell] || away >= distance) return;
    nearest = cell;
    distance = away;
  });
  return nearest;
}

function shortestWay({ side }: WalkableGround, start: number, goal: number, isOpen: (cell: number) => boolean): number[] | null {
  const cameFrom = new Int32Array(side ** 2).fill(-1);
  cameFrom[start] = start;
  const queue = [start];
  for (let i = 0; i < queue.length && cameFrom[goal] < 0; i += 1) {
    const cell = queue[i];
    const visit = (next: number) => {
      if (cameFrom[next] >= 0 || !isOpen(next)) return;
      cameFrom[next] = cell;
      queue.push(next);
    };
    for (const step of [1, -1, side, -side]) visit(cell + step);
    for (const row of [side, -side]) {
      if (!isOpen(cell + row)) continue;
      for (const column of [1, -1]) if (isOpen(cell + column)) visit(cell + row + column);
    }
  }
  if (cameFrom[goal] < 0) return null;
  const way = [goal];
  while (way[way.length - 1] !== start) way.push(cameFrom[way[way.length - 1]]);
  return way.reverse();
}

/** Leaves only the squares where the way has to turn. */
function pullTight(ground: WalkableGround, squares: number[], isOpen: (cell: number) => boolean): number[] {
  const isStraight = (from: number, to: number) => {
    const [x, z] = [ground.xOf(from), ground.zOf(from)];
    const [dx, dz] = [ground.xOf(to) - x, ground.zOf(to) - z];
    const steps = Math.ceil(Math.hypot(dx, dz) / LOOK_STEP);
    for (let i = 1; i < steps; i += 1) {
      if (!isOpen(ground.cellAt(x + (dx * i) / steps, z + (dz * i) / steps))) return false;
    }
    return true;
  };
  const corners = [squares[0]];
  for (let i = 2; i < squares.length; i += 1) {
    if (!isStraight(corners[corners.length - 1], squares[i])) corners.push(squares[i - 1]);
  }
  corners.push(squares[squares.length - 1]);
  return corners;
}

function roundCorners(ground: WalkableGround, corners: { x: number; z: number }[], isOpen: (cell: number) => boolean): Way {
  const x = [corners[0].x];
  const z = [corners[0].z];
  corners.slice(1).forEach((to, i) => {
    const from = corners[i];
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / WAY_STEP);
    for (let step = 1; step <= steps; step += 1) {
      x.push(from.x + ((to.x - from.x) * step) / steps);
      z.push(from.z + ((to.z - from.z) * step) / steps);
    }
  });
  for (let round = 0; round < ROUNDINGS; round += 1) {
    for (let i = 1; i < x.length - 1; i += 1) {
      const betweenX = x[i] / 2 + (x[i - 1] + x[i + 1]) / 4;
      const betweenZ = z[i] / 2 + (z[i - 1] + z[i + 1]) / 4;
      if (!isOpen(ground.cellAt(betweenX, betweenZ))) continue;
      x[i] = betweenX;
      z[i] = betweenZ;
    }
  }
  const along = [0];
  for (let i = 1; i < x.length; i += 1) along.push(along[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]));
  return { x, z, along, length: along[along.length - 1] };
}
