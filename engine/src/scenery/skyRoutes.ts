import { drawProps } from '../scene/drawnThings';
import type { SceneDescription } from '../scene/sceneDescription';
import { WATER_LEVEL } from './atmosphere';
import { createSeededRandom } from './seededRandom';
import { gapBetween, samplePath, type CourseShape, type Footprint, type Island } from './worldLayout';

type Point = [number, number, number];

/** Places of the scene itself: platforms with their whole travel and everything drawn on or beside them. */
export function occupiedAreas(scene: SceneDescription, course: CourseShape): Footprint[] {
  const props = drawProps(scene).flatMap((prop) => {
    if (!prop) return [];
    prop.geometry.computeBoundingBox();
    const { min, max } = prop.geometry.boundingBox!;
    return [{ x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, halfX: (max.x - min.x) / 2, halfZ: (max.z - min.z) / 2 }];
  });
  return [...course.platforms, ...props];
}

const CLEARANCE = 2;

/**
 * An area over the scene moves along the line to the nearer side where it is free, past the given islands too.
 * An area that is clear of the scene already stays exactly where it is.
 */
function asideFrom<T extends { x: number; z: number }>(
  occupied: Footprint[],
  islands: Footprint[],
  spot: T,
  [halfX, halfZ]: [number, number],
  [lineX, lineZ]: [number, number]
): T {
  const isClearOf = (areas: Footprint[], { x, z }: T) =>
    areas.every((area) => gapBetween({ x, z, halfX, halfZ }, area) > CLEARANCE);
  if (isClearOf(occupied, spot)) return spot;
  const obstacles = [...occupied, ...islands];
  for (let by = 2; ; by += 2) {
    for (const shift of [by, -by]) {
      const moved = { ...spot, x: spot.x + lineX * shift, z: spot.z + lineZ * shift };
      if (isClearOf(obstacles, moved)) return moved;
    }
  }
}

export interface Balloon {
  x: number;
  y: number;
  z: number;
  phase: number;
  scale: number;
}

export interface Flock {
  x: number;
  y: number;
  z: number;
  radius: number;
  pace: number;
  phase: number;
}

export const BIRDS_PER_FLOCK = 5;

export const balloonAt = (b: Balloon, t: number): Point => [
  b.x + Math.sin(t * 0.07 + b.phase) * 4,
  b.y + Math.sin(t * 0.32 + b.phase) * 1.1,
  b.z + Math.cos(t * 0.05 + b.phase) * 3,
];

export function birdAt(f: Flock, n: number, t: number): { angle: number; position: Point } {
  const row = Math.ceil(n / 2);
  const side = n % 2 ? 1 : -1;
  const angle = t * f.pace + f.phase - Math.sign(f.pace) * row * (1.5 / f.radius);
  const radius = f.radius + side * row * 1.2;
  return {
    angle,
    position: [f.x + Math.cos(angle) * radius, f.y + Math.sin(t * 0.6 + n + f.phase) * 0.5, f.z + Math.sin(angle) * radius],
  };
}

export function planSkyLife(course: CourseShape, islands: Island[], occupied: Footprint[]) {
  const random = createSeededRandom(88);
  const samples = samplePath(course.path, 34);
  const tall = islands.filter(({ kind }) => kind === 'castle' || kind === 'horizon');
  const sideways = (index: number): [number, number] => [-samples[index].forward[1], samples[index].forward[0]];
  const beside = (index: number, away: number) => {
    const { point, forward } = samples[Math.min(index, samples.length - 1)];
    return [point[0] - forward[1] * away, point[1], point[2] + forward[0] * away] as const;
  };
  const balloons = samples.flatMap((_, i) => {
    if (i === 0 && samples.length > 1) return [];
    const [x, y, z] = beside(i, (i % 2 ? 1 : -1) * random.range(30, 44));
    const balloon = { x, y: y + random.range(9, 17), z, phase: random.range(0, 6), scale: random.range(1, 1.35) };
    // The tilting balloon itself and the sway of balloonAt()
    const radius = 2.9 * balloon.scale;
    return [asideFrom(occupied, tall, balloon, [radius + 4, radius + 3], sideways(i))];
  });
  const boats = samples.flatMap((_, i) => {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const [x, , z] = beside(i, (i % 2 ? -1 : 1) * random.range(16, 34));
      const orbit = 3.2;
      const area = { x, z, halfX: orbit + 2.4, halfZ: orbit + 2.4 };
      if (islands.every((o) => o.kind === 'horizon' || gapBetween(area, o) > 1.5) && course.platforms.every((p) => gapBetween(area, p) > 3)) {
        const boat = { x, z, orbit, phase: random.range(0, 6) };
        return [asideFrom(occupied, islands, boat, [area.halfX, area.halfZ], sideways(i))];
      }
    }
    return [];
  });
  const flocks = samples.map((_, i) => {
    const [x, y, z] = beside(i, (i % 2 ? 1 : -1) * random.range(32, 44));
    const flock = { x, y: y + random.range(12, 20), z, radius: random.range(9, 15), pace: random.range(0.16, 0.24) * (i % 2 ? 1 : -1), phase: random.range(0, 6) };
    // The outer row of birdAt() with its wings
    const reach = flock.radius + 3.4;
    return asideFrom(occupied, tall, flock, [reach, reach], sideways(i));
  });
  return { balloons, boats, flocks };
}

export interface Cloud {
  x: number;
  y: number;
  z: number;
  scale: [number, number, number];
  yaw: number;
  drift: number;
  pace: number;
  phase: number;
}

export const cloudAt = (c: Cloud, t: number): Point => {
  const swing = t * c.pace + c.phase;
  return [c.x + Math.sin(swing) * c.drift, c.y + Math.sin(swing * 2.3) * 0.35, c.z];
};

export function planClouds(course: CourseShape, occupied: Footprint[]): Cloud[] {
  const random = createSeededRandom(404);
  const clouds: Cloud[] = [];
  const add = (x: number, y: number, z: number, size: number, drift: number, line: [number, number]) => {
    const cloud: Cloud = {
      x,
      y,
      z,
      scale: [size, size * random.range(0.72, 0.9), size * random.range(0.75, 1)],
      yaw: random.range(-0.5, 0.5),
      drift,
      pace: random.range(0.035, 0.06),
      phase: random.range(0, Math.PI * 2),
    };
    clouds.push(asideFrom(occupied, [], cloud, [size * 1.2 + drift, size * 1.2], line));
  };

  samplePath(course.path, 13).forEach(({ point, forward }, index) => {
    const sideways: [number, number] = [-forward[1], forward[0]];
    for (const side of [-1, 1]) {
      const at = (away: number, along: number): [number, number] => [
        point[0] - forward[1] * away * side + forward[0] * along,
        point[2] + forward[0] * away * side + forward[1] * along,
      ];
      // Low clouds lie between the sea and the course, well below the camera and off the falling hero
      if ((index + (side > 0 ? 1 : 0)) % 2 === 0) {
        const size = random.range(2.6, 4.6);
        const [x, z] = at(random.range(12, 30), random.range(-5, 5));
        const area = { x, z, halfX: size + 3, halfZ: size + 3 };
        if (course.platforms.every((p) => gapBetween(area, p) > 3)) {
          add(x, random.range(WATER_LEVEL + 4.5, WATER_LEVEL + 7.5), z, size, 1.6, sideways);
        }
      }
      if (index % 2 === 0) {
        const [x, z] = at(random.range(38, 95), random.range(-9, 9));
        add(x, point[1] + random.range(15, 34), z, random.range(5.5, 10), 6, sideways);
      }
    }
  });

  const xs = course.path.map((p) => p[0]);
  const zs = course.path.map((p) => p[2]);
  const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
  const reach = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2;
  const far = 22;
  for (let i = 0; i < far; i += 1) {
    const angle = ((i + random.range(-0.3, 0.3)) / far) * Math.PI * 2;
    const distance = reach + random.range(110, 210);
    add(
      middle(xs) + Math.cos(angle) * distance,
      random.range(16, 62),
      middle(zs) + Math.sin(angle) * distance,
      random.range(14, 26),
      9,
      [Math.cos(angle), Math.sin(angle)]
    );
  }
  return clouds;
}
