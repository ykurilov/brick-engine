import * as THREE from 'three';
import { drawProps } from './drawnThings';
import { getLand } from './land';
import type { SceneDescription } from './sceneDescription';
import { getSceneModel, type Obstacle } from './sceneModel';

const HERO_RADIUS = 0.3;
/** The body of the hero over its soles: lower things it steps over. */
const BODY = [0.3, 1.7] as const;
/** The middle of the hero is looked for inside of the picture this high over its soles. */
const PROBES = [0.4, 0.8, 1.2] as const;
/** Deeper than this the hero is seen inside of a thing rather than touching it. */
const DEPTH = 0.1;
const CELL = 0.15;
const MOST_CELLS = 40000;

type Segment = [x1: number, z1: number, x2: number, z2: number];
type Spot = [x: number, soles: number, z: number];

/**
 * Props drawn wider than their `solids`: over the ground or a platform, as high as the hero, there is a picture the
 * hero can stand inside of. A shape with `soft` or `sway` and a prop with empty `solids` are soft on purpose.
 */
export function findHollowProps(scene: SceneDescription): string[] {
  return drawProps(scene).flatMap((prop, i) => {
    if (!prop || scene.props![i].solids?.length === 0) return [];
    const spot = findHollow(scene, hardTriangles(prop.geometry));
    if (!spot) return [];
    const [x, y, z] = spot.map((value) => value.toFixed(1));
    return `${prop.name}: герой входит внутрь нарисованного, например в точке x ${x}, y ${y}, z ${z}`;
  });
}

/** Corners of the triangles that are not soft on purpose, nine numbers each. */
function hardTriangles(geometry: THREE.BufferGeometry): number[] {
  const position = geometry.getAttribute('position');
  const sway = geometry.getAttribute('sway');
  const soft = geometry.userData.soft as boolean[] | undefined;
  const index = geometry.getIndex()!;
  const corners: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i);
    if (soft?.[first] || sway.getX(first) > 0) continue;
    for (const k of [0, 1, 2]) {
      const v = index.getX(i + k);
      corners.push(position.getX(v), position.getY(v), position.getZ(v));
    }
  }
  return corners;
}

function findHollow(scene: SceneDescription, triangles: number[]): Spot | null {
  if (triangles.length === 0) return null;
  const { min, max } = new THREE.Box3().setFromArray(triangles);
  const cell = Math.max(CELL, Math.sqrt(((max.x - min.x) * (max.z - min.z)) / MOST_CELLS));
  const standsAt = placesToStand(scene);
  const isInside = insideOf(triangles);
  for (let x = min.x + cell / 2; x < max.x; x += cell) {
    for (let z = min.z + cell / 2; z < max.z; z += cell) {
      const soles = standsAt(x, z).find((level) => PROBES.some((height) => isInside(x, level + height, z)));
      if (soles !== undefined) return [x, soles, z];
    }
  }
  return null;
}

/** Heights of the ground and platforms in a place where solids leave room for the hero. */
function placesToStand(scene: SceneDescription) {
  const land = getLand(scene);
  const platforms = scene.platforms.map(({ position, size }): Obstacle => ({ position, halfSize: [size[0] / 2, size[1] / 2, size[2] / 2] }));
  const bodies = [...platforms, ...getSceneModel(scene).solids];
  const topOf = ({ position, halfSize }: Obstacle) => position[1] + halfSize[1];
  const distanceTo = ({ position, halfSize }: Obstacle, x: number, z: number) =>
    Math.hypot(Math.max(Math.abs(x - position[0]) - halfSize[0], 0), Math.max(Math.abs(z - position[2]) - halfSize[2], 0));

  return (x: number, z: number): number[] => {
    const near = bodies.filter((body) => distanceTo(body, x, z) < HERO_RADIUS);
    return platforms
      .filter((platform) => distanceTo(platform, x, z) === 0)
      .map((platform) => land.groundAt([x, topOf(platform), z]) ?? topOf(platform))
      .filter((soles) => near.every((body) => topOf(body) <= soles + BODY[0] || body.position[1] - body.halfSize[1] >= soles + BODY[1]));
  };
}

/** Tells whether a point is in the thick of the picture. Every height is sliced once. */
function insideOf(triangles: number[]) {
  const slices = new Map<number, Segment[]>();
  const sliceAt = (height: number) => {
    const y = Math.round(height * 20) / 20 + 0.0037;
    let slice = slices.get(y);
    if (!slice) slices.set(y, (slice = sliceTriangles(triangles, y)));
    return slice;
  };
  return (x: number, y: number, z: number) => {
    const slice = sliceAt(y);
    return [[0, 0], [DEPTH, 0], [-DEPTH, 0], [0, DEPTH], [0, -DEPTH]].every(([dx, dz]) => isEnclosed(slice, x + dx, z + dz));
  };
}

function sliceTriangles(triangles: number[], y: number): Segment[] {
  const segments: Segment[] = [];
  for (let i = 0; i < triangles.length; i += 9) {
    // From the edge that comes down through the height to the one that goes up: the sides keep their direction
    let [down, up]: ([number, number] | null)[] = [null, null];
    for (const k of [0, 3, 6]) {
      const [a, b] = [i + k, i + ((k + 3) % 9)];
      const [ay, by] = [triangles[a + 1], triangles[b + 1]];
      if (ay > y === by > y) continue;
      const share = (y - ay) / (by - ay);
      const point: [number, number] = [
        triangles[a] + (triangles[b] - triangles[a]) * share,
        triangles[a + 2] + (triangles[b + 2] - triangles[a + 2]) * share,
      ];
      if (ay > y) down = point;
      else up = point;
    }
    if (down && up) segments.push([...down, ...up]);
  }
  return segments;
}

/** Walls on all four sides that look outwards. An open sheet has them on one side only. */
function isEnclosed(slice: Segment[], x: number, z: number) {
  let [right, left, front, back] = [0, 0, 0, 0];
  for (const [x1, z1, x2, z2] of slice) {
    if (z1 > z !== z2 > z) {
      const at = x1 + ((z - z1) / (z2 - z1)) * (x2 - x1);
      const side = z2 > z1 ? 1 : -1;
      if (at > x) right += side;
      else left += side;
    }
    if (x1 > x !== x2 > x) {
      const at = z1 + ((x - x1) / (x2 - x1)) * (z2 - z1);
      const side = x2 > x1 ? 1 : -1;
      if (at > z) front += side;
      else back += side;
    }
  }
  return right !== 0 && left !== 0 && front !== 0 && back !== 0;
}
