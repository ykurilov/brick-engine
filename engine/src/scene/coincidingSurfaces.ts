import * as THREE from 'three';
import type { DrawnThing } from './drawnThings';

/** A video card cannot tell from afar which of two surfaces this close is in front, so both show through in turn. */
const TOO_CLOSE = 0.003;
/** Square metres. Smaller patches of flicker nobody notices. */
const SMALLEST_OVERLAP = 0.02;
const SMALLEST_TRIANGLE = 0.002;
const SAME_COLOUR = 0.02;

type Point = [number, number];

interface Triangle {
  thing: number;
  corners: THREE.Vector3[];
  normal: THREE.Vector3;
  /** Distance of its plane from the origin. */
  offset: number;
  box: THREE.Box3;
  color: THREE.Color;
}

export interface Coincidence {
  things: [string, string];
  colors: [string, string];
  at: THREE.Vector3;
  isHorizontal: boolean;
}

/** Finds surfaces of different colours that lie in one plane, look the same way and overlap. One for a pair of things. */
export function findCoincidingSurfaces(things: DrawnThing[]): Coincidence[] {
  const planes = new Map<string, Triangle[]>();
  things.forEach(({ geometry }, thing) => {
    for (const triangle of trianglesOf(geometry, thing)) {
      const { x, y, z } = triangle.normal;
      const direction = [x, y, z].map((value) => Math.round(value * 100)).join();
      const same = planes.get(direction);
      if (same) same.push(triangle);
      else planes.set(direction, [triangle]);
    }
  });

  const found = new Map<string, Coincidence & { area: number; largest: number }>();
  for (const triangles of planes.values()) {
    triangles.sort((a, b) => a.offset - b.offset);
    triangles.forEach((a, i) => {
      for (let k = i + 1; k < triangles.length && triangles[k].offset - a.offset < TOO_CLOSE; k += 1) {
        const b = triangles[k];
        if (!a.box.intersectsBox(b.box) || isSameColour(a.color, b.color)) continue;
        const area = overlapOf(a, b);
        if (area === 0) continue;
        const [first, second] = a.thing <= b.thing ? [a, b] : [b, a];
        const colors: [string, string] = [`#${first.color.getHexString()}`, `#${second.color.getHexString()}`];
        const key = [first.thing, second.thing, ...(first.thing === second.thing ? [...colors].sort() : colors)].join();
        const known = found.get(key);
        if (known && area <= known.largest) {
          known.area += area;
          continue;
        }
        found.set(key, {
          things: [things[first.thing].name, things[second.thing].name],
          colors,
          at: a.box.clone().intersect(b.box).getCenter(new THREE.Vector3()),
          isHorizontal: a.normal.y > 0.9,
          area: (known?.area ?? 0) + area,
          largest: area,
        });
      }
    });
  }
  return [...found.values()].filter(({ area }) => area >= SMALLEST_OVERLAP);
}

/** Leaves out what looks down: it lies on something, and the camera is never below. */
function trianglesOf(geometry: THREE.BufferGeometry, thing: number): Triangle[] {
  const position = geometry.getAttribute('position');
  const colour = geometry.getAttribute('color');
  const index = geometry.getIndex()!;
  const triangles: Triangle[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const corners = ids.map((id) => new THREE.Vector3().fromBufferAttribute(position, id));
    const normal = corners[1].clone().sub(corners[0]).cross(corners[2].clone().sub(corners[0]));
    const area = normal.length() / 2;
    if (area < SMALLEST_TRIANGLE) continue;
    normal.normalize();
    if (normal.y < -0.9) continue;
    // Shading only darkens, so the brightest corner is the closest to the colour in the description
    const color = ids
      .map((id) => new THREE.Color().fromBufferAttribute(colour as THREE.BufferAttribute, id))
      .reduce((best, other) => (other.r + other.g + other.b > best.r + best.g + best.b ? other : best));
    triangles.push({
      thing,
      corners,
      normal,
      offset: normal.dot(corners[0]),
      box: new THREE.Box3().setFromPoints(corners).expandByScalar(TOO_CLOSE),
      color,
    });
  }
  return triangles;
}

const isSameColour = (a: THREE.Color, b: THREE.Color) =>
  Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < SAME_COLOUR;

/** Square metres shared by two triangles of one plane. */
function overlapOf(a: Triangle, b: Triangle): number {
  const across = (['x', 'y', 'z'] as const).reduce((best, axis) =>
    Math.abs(a.normal[axis]) > Math.abs(a.normal[best]) ? axis : best
  );
  const flat = ({ corners }: Triangle): Point[] => {
    const points = corners.map((c): Point => (across === 'x' ? [c.y, c.z] : across === 'y' ? [c.x, c.z] : [c.x, c.y]));
    return areaOf(points) < 0 ? points.reverse() : points;
  };
  const edges = flat(b);
  let shared = flat(a);
  edges.forEach((from, i) => {
    shared = keepLeftOf(shared, from, edges[(i + 1) % edges.length]);
  });
  return areaOf(shared) / Math.abs(a.normal[across]);
}

function areaOf(points: Point[]): number {
  return points.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length];
    return sum + (x * nextY - nextX * y) / 2;
  }, 0);
}

function keepLeftOf(points: Point[], from: Point, to: Point): Point[] {
  const side = ([x, y]: Point) => (to[0] - from[0]) * (y - from[1]) - (to[1] - from[1]) * (x - from[0]);
  return points.flatMap((point, i) => {
    const next = points[(i + 1) % points.length];
    const [here, there] = [side(point), side(next)];
    const kept: Point[] = here >= 0 ? [point] : [];
    if (here * there < 0) {
      const share = here / (here - there);
      kept.push([point[0] + (next[0] - point[0]) * share, point[1] + (next[1] - point[1]) * share]);
    }
    return kept;
  });
}
