import { platformUnder, surfaceOf } from '../scene/platforms';
import type { MovingPlatform, Platform, SceneDescription } from '../scene/sceneDescription';
import { WATER_LEVEL } from './atmosphere';
import { createSeededRandom, type SeededRandom } from './seededRandom';

/** Area on the ground plan, axis-aligned. */
export interface Footprint {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
}

export interface CourseShape {
  /** Every place a platform can occupy, moving ones with their whole travel. */
  platforms: (Footprint & { top: number; bottom: number })[];
  /** Line through the course from its beginning to its end. */
  path: [number, number, number][];
  /** Platforms standing on rock columns; the castle is behind the last one. */
  anchors: (Footprint & { bottom: number })[];
  /** The castle stands behind this place, if there is one. */
  castle: [number, number, number] | null;
}

export interface Island extends Footprint {
  kind: 'mesa' | 'islet' | 'pillar' | 'horizon' | 'castle';
  /** Height of the grass. */
  top: number;
  seed: number;
  /** Unit direction from the island to the course. */
  toCourse: [number, number];
  waterfall: boolean;
}

export interface WorldLayout {
  islands: Island[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

const isMoving = (p: Platform): p is MovingPlatform => 'amplitude' in p;

/** Reads the scene, so a longer or winding one gets its own scenery without edits here. */
export function readCourseShape(scene: SceneDescription): CourseShape {
  const defs: Platform[] = [...scene.platforms, ...(scene.movingPlatforms ?? []), ...(scene.vanishingPlatforms ?? [])];
  const platforms = defs.map((def) => {
    const travel = isMoving(def) ? def.amplitude : 0;
    const along = (axis: string) => (isMoving(def) && def.axis === axis ? travel : 0);
    return {
      x: def.position[0],
      z: def.position[2],
      halfX: def.size[0] / 2 + along('x'),
      halfZ: def.size[2] / 2 + along('z'),
      top: def.position[1] + def.size[1] / 2 + along('y'),
      bottom: def.position[1] - def.size[1] / 2 - along('y'),
    };
  });
  const platformAt = (spot: [number, number, number]) =>
    platforms.find(
      (p) =>
        Math.abs(p.x - spot[0]) < p.halfX &&
        Math.abs(p.z - spot[2]) < p.halfZ &&
        Math.abs(p.top - spot[1]) < 1
    );
  const { rockColumns, castle } = completeScenery(scene);
  const start = rockColumns[0] ?? scene.spawn.position;
  const path = [...rockColumns, ...(scene.springs ?? []).map((spring) => spring.position), ...defs.map((def) => def.position)];
  const anchors = [...rockColumns, ...(castle ? [castle] : [])].flatMap((spot) => platformAt(spot) ?? []);
  return { platforms, path: longEnough(orderAlongCourse(path, start)), anchors, castle };
}

/** Columns under the first and the furthest platform, the castle behind the furthest one. */
function sceneryByDefault(scene: SceneDescription): { rockColumns: [number, number, number][]; castle: [number, number, number] } {
  const [x, , z] = scene.spawn.position;
  const first = platformUnder(scene, scene.spawn.position);
  const under: [number, number, number] = [x, first ? surfaceOf(first) : 0, z];
  const away = (p: Platform) => Math.hypot(p.position[0] - x, p.position[2] - z);
  const last = scene.platforms.reduce((furthest, p) => (away(p) > away(furthest) ? p : furthest), first ?? scene.platforms[0]);
  const furthest: [number, number, number] = [last.position[0], surfaceOf(last), last.position[2]];
  return last === first ? { rockColumns: [], castle: under } : { rockColumns: [under], castle: furthest };
}

function completeScenery(scene: SceneDescription): Pick<CourseShape, 'castle'> & { rockColumns: [number, number, number][] } {
  const { rockColumns, castle } = scene.scenery ?? {};
  if (rockColumns && castle) return { rockColumns, castle };
  const chosen = sceneryByDefault(scene);
  // The platform of the castle stands on a column too, with or without the castle
  if (castle === false) return { rockColumns: rockColumns ?? [...chosen.rockColumns, chosen.castle], castle: null };
  return { rockColumns: rockColumns ?? chosen.rockColumns, castle: castle ?? chosen.castle };
}

const SHORTEST_PATH = 60;

/** A small scene gets scenery on both sides too: the line through it goes on over the sea. */
function longEnough(path: [number, number, number][]): [number, number, number][] {
  const [first, last] = [path[0], path[path.length - 1]];
  const length = path.reduce((sum, point, i) => sum + (i ? distance2d(point, path[i - 1]) : 0), 0);
  if (length >= SHORTEST_PATH) return path;
  const reach = distance2d(first, last);
  const forward = reach < 0.01 ? [0, -1] : [(last[0] - first[0]) / reach, (last[2] - first[2]) / reach];
  const beyond = ([x, y, z]: [number, number, number], metres: number): [number, number, number] => [
    x + forward[0] * metres,
    y,
    z + forward[1] * metres,
  ];
  const missing = (SHORTEST_PATH - length) / 2;
  return [beyond(first, -missing), ...path, beyond(last, missing)];
}

/** Walks from the start always to the nearest unvisited platform: works for turns as well as for a straight line. */
function orderAlongCourse(
  points: [number, number, number][],
  start: [number, number, number]
): [number, number, number][] {
  const left = points.filter((p) => p !== start);
  const ordered = [start];
  while (left.length > 0) {
    const last = ordered[ordered.length - 1];
    let best = 0;
    for (let i = 1; i < left.length; i += 1) {
      if (distance2d(left[i], last) < distance2d(left[best], last)) best = i;
    }
    ordered.push(left.splice(best, 1)[0]);
  }
  return ordered;
}

const distance2d = (a: [number, number, number], b: [number, number, number]) =>
  Math.hypot(a[0] - b[0], a[2] - b[2]);

/** Gap between two areas; negative when they overlap. */
export function gapBetween(a: Footprint, b: Footprint): number {
  const dx = Math.abs(a.x - b.x) - a.halfX - b.halfX;
  const dz = Math.abs(a.z - b.z) - a.halfZ - b.halfZ;
  if (dx > 0 && dz > 0) return Math.hypot(dx, dz);
  return Math.max(dx, dz);
}

/** Evenly spaced points on the course line with its direction. */
export function samplePath(path: [number, number, number][], step: number) {
  const samples: { point: [number, number, number]; forward: [number, number] }[] = [];
  let untilNext = 0;
  for (let i = 1; i < path.length; i += 1) {
    const from = path[i - 1];
    const to = path[i];
    const length = distance2d(from, to);
    if (length < 0.01) continue;
    const forward: [number, number] = [(to[0] - from[0]) / length, (to[2] - from[2]) / length];
    while (untilNext <= length) {
      const t = untilNext / length;
      samples.push({
        point: [
          from[0] + (to[0] - from[0]) * t,
          from[1] + (to[1] - from[1]) * t,
          from[2] + (to[2] - from[2]) * t,
        ],
        forward: smoothForward(path, i, forward),
      });
      untilNext += step;
    }
    untilNext -= length;
  }
  return samples;
}

/** Platforms zigzag; sideways offsets of scenery must follow the general direction instead. */
function smoothForward(
  path: [number, number, number][],
  index: number,
  fallback: [number, number]
): [number, number] {
  const from = path[Math.max(0, index - 4)];
  const to = path[Math.min(path.length - 1, index + 4)];
  const length = distance2d(from, to);
  if (length < 1) return fallback;
  return [(to[0] - from[0]) / length, (to[2] - from[2]) / length];
}

const CASTLE_CLEARANCE = 4;
const MESA_STEP = 21;
/** The camera flies up to 15 units around the hero, so tall scenery keeps this far from the platforms. */
const MESA_CLEARANCE = 11;

export function planWorld(course: CourseShape, seed = 7): WorldLayout {
  const random = createSeededRandom(seed);
  const islands: Island[] = [];
  const nextSeed = () => random.int(1, 1e9);

  const fits = (candidate: Footprint, clearance: number, spacing: number) =>
    course.platforms.every((p) => gapBetween(candidate, p) >= clearance) &&
    islands.every((other) => gapBetween(candidate, other) >= spacing);

  // Rock columns are slightly narrower than the platform on top
  for (const anchor of course.anchors) {
    islands.push({
      kind: 'pillar',
      x: anchor.x,
      z: anchor.z,
      halfX: anchor.halfX - 0.55,
      halfZ: anchor.halfZ - 0.55,
      top: anchor.bottom + 0.05,
      seed: nextSeed(),
      toCourse: [0, 1],
      waterfall: false,
    });
  }

  const castle = planCastle(course, nextSeed());
  if (castle) islands.push(castle);

  const samples = samplePath(course.path, MESA_STEP);
  let side = -1;
  let sinceWaterfall = 1;
  samples.forEach(({ point, forward }, index) => {
    for (const current of [side, -side]) {
      const primary = current === side;
      // Open water between the cliffs matters as much as the cliffs
      if (!primary && index % 2 === 1) continue;
      const island = placeBeside(point, forward, current, {
        random,
        halfRange: primary ? [8, 12] : [7, 11],
        distance: primary ? [24, 31] : [42, 66],
        clearance: MESA_CLEARANCE,
        fits: (c) => fits(c, MESA_CLEARANCE, 3),
      });
      if (!island) continue;
      const lift = primary ? random.range(-6.5, -1.5) : random.range(-9, -3);
      const waterfall = primary && sinceWaterfall >= 1;
      sinceWaterfall = waterfall ? 0 : sinceWaterfall + (primary ? 1 : 0);
      islands.push({
        ...island,
        kind: 'mesa',
        top: Math.max(WATER_LEVEL + 5, point[1] + lift),
        seed: nextSeed(),
        waterfall,
      });
    }
    side = -side;
    // Low green islets fill the sea between the cliffs
    for (let n = 0; n < 2; n += 1) {
      const islet = placeBeside(point, forward, index % 2 === n ? 1 : -1, {
        random,
        halfRange: [2.6, 4.6],
        distance: [11, 46],
        clearance: 4.5,
        fits: (c) => fits(c, 4.5, 3.5),
      });
      if (islet) {
        islands.push({
          ...islet,
          kind: 'islet',
          top: WATER_LEVEL + random.range(1.6, 3),
          seed: nextSeed(),
          waterfall: false,
        });
      }
    }
  });

  const bounds = boundsOf([...course.platforms, ...islands]);
  islands.push(...planHorizon(bounds, random, nextSeed));
  return { islands, bounds };
}

function placeBeside(
  point: [number, number, number],
  forward: [number, number],
  side: number,
  options: {
    random: SeededRandom;
    halfRange: [number, number];
    distance: [number, number];
    clearance: number;
    fits: (candidate: Footprint) => boolean;
  }
): (Footprint & { toCourse: [number, number] }) | null {
  const { random } = options;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const away = random.range(...options.distance) + attempt * 1.5;
    const along = random.range(-6, 6);
    const candidate = {
      x: point[0] - forward[1] * away * side + forward[0] * along,
      z: point[2] + forward[0] * away * side + forward[1] * along,
      halfX: random.range(...options.halfRange),
      halfZ: random.range(...options.halfRange),
    };
    if (!options.fits(candidate)) continue;
    const dx = point[0] - candidate.x;
    const dz = point[2] - candidate.z;
    // Cliffs are axis-aligned, so a waterfall faces the nearest of the four sides
    const toCourse: [number, number] =
      Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
    return { ...candidate, toCourse };
  }
  return null;
}

/** Seen from the very beginning: a castle on a hill right behind the last platform. */
function planCastle(course: CourseShape, seed: number): Island | null {
  const lastPlatform = course.anchors[course.anchors.length - 1];
  const { path, castle } = course;
  if (!castle || !lastPlatform) return null;
  const before = path[Math.max(0, path.length - 8)];
  const dx = castle[0] - before[0];
  const dz = castle[2] - before[2];
  const [ahead, aside]: [number, number][] =
    Math.abs(dx) > Math.abs(dz) ? [[Math.sign(dx), 0], [0, 1]] : [[0, Math.sign(dz) || -1], [1, 0]];
  const half = 15;
  // A platform may already be there: then on another side, and in a crowd there is no castle at all
  for (const [x, z] of [ahead, aside, [-aside[0], -aside[1]], [-ahead[0], -ahead[1]]]) {
    const reach = (x ? lastPlatform.halfX : lastPlatform.halfZ) + 7 + half;
    const place = { x: lastPlatform.x + x * reach, z: lastPlatform.z + z * reach, halfX: half, halfZ: half };
    if (course.platforms.some((platform) => gapBetween(place, platform) < CASTLE_CLEARANCE)) continue;
    return { ...place, kind: 'castle', top: castle[1] - 1.5, seed, toCourse: [-x, -z], waterfall: true };
  }
  return null;
}

/** Hazy table mountains all around: the sea never ends in an empty line. */
function planHorizon(
  bounds: WorldLayout['bounds'],
  random: SeededRandom,
  nextSeed: () => number
): Island[] {
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  const reachX = (bounds.maxX - bounds.minX) / 2;
  const reachZ = (bounds.maxZ - bounds.minZ) / 2;
  const count = 16 + Math.round(reachZ / 25);
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + random.range(-0.3, 0.3)) / count) * Math.PI * 2;
    const extra = random.range(75, 165);
    const size = random.range(9, 22);
    return {
      kind: 'horizon' as const,
      x: centerX + Math.cos(angle) * (reachX + extra),
      z: centerZ + Math.sin(angle) * (reachZ + extra),
      halfX: size,
      halfZ: size * random.range(0.6, 1),
      top: WATER_LEVEL + size * random.range(0.7, 1.7),
      seed: nextSeed(),
      toCourse: [0, 1] as [number, number],
      waterfall: false,
    };
  });
}

function boundsOf(areas: Footprint[]): WorldLayout['bounds'] {
  return {
    minX: Math.min(...areas.map((a) => a.x - a.halfX)),
    maxX: Math.max(...areas.map((a) => a.x + a.halfX)),
    minZ: Math.min(...areas.map((a) => a.z - a.halfZ)),
    maxZ: Math.max(...areas.map((a) => a.z + a.halfZ)),
  };
}
