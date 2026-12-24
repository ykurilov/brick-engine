import type * as THREE from 'three';
import type { SceneDescription } from '../scene/sceneDescription';
import { BlockBuilder } from './blockBuilder';
import { buildIsland, type WaterfallSpot } from './islandBuilder';
import { PlantBuilder } from './plantBuilder';
import { occupiedAreas } from './skyRoutes';
import { gapBetween, planWorld, readCourseShape, type CourseShape, type Footprint, type Island } from './worldLayout';

/** Islands along this much of the course share one geometry and leave the frame together. */
const CHUNK_LENGTH = 48;
const HORIZON_SECTORS = 6;
/** Leaves cost a draw call of their own, so they are gathered from longer stretches. */
const PLANTS_LENGTH = CHUNK_LENGTH * 2;
/** A rounded edge this wide, per unit of distance, takes only a couple of pixels on screen. */
const UNSEEN_BEVEL = 0.005;

export interface BuiltWorld {
  course: CourseShape;
  islands: Island[];
  /** Where nothing of the sky may come. */
  occupied: Footprint[];
  terrain: THREE.BufferGeometry[];
  /** Trees, bushes and flowers of the islands, for `getPlantMaterial`. */
  plants: THREE.BufferGeometry[];
  shores: Footprint[];
  waterfalls: WaterfallSpot[];
}

const worlds = new WeakMap<SceneDescription, BuiltWorld>();

export function getWorld(scene: SceneDescription): BuiltWorld {
  let world = worlds.get(scene);
  if (!world) worlds.set(scene, (world = buildWorld(scene)));
  return world;
}

function buildWorld(scene: SceneDescription): BuiltWorld {
  const course = readCourseShape(scene);
  const { islands, bounds } = planWorld(course);
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  const chunks = new Map<string, BlockBuilder>();
  const plants = new Map<string, PlantBuilder>();
  const shores: Footprint[] = [];
  const waterfalls: WaterfallSpot[] = [];

  const chunkOf = (island: Island) => {
    if (island.kind !== 'horizon') return `near-${Math.floor(distanceAlongCourse(island, course) / CHUNK_LENGTH)}`;
    const angle = Math.atan2(island.z - centerZ, island.x - centerX) / (Math.PI * 2) + 0.5;
    return `far-${Math.floor(angle * HORIZON_SECTORS) % HORIZON_SECTORS}`;
  };

  for (const island of islands) {
    const key = chunkOf(island);
    let builder = chunks.get(key);
    if (!builder) chunks.set(key, (builder = new BlockBuilder()));
    const distance = Math.min(...course.platforms.map((p) => gapBetween(island, p)));
    builder.finestBevel = distance * UNSEEN_BEVEL;
    const grove = island.kind === 'horizon' ? 'far' : `near-${Math.floor(distanceAlongCourse(island, course) / PLANTS_LENGTH)}`;
    if (!plants.has(grove)) plants.set(grove, new PlantBuilder());
    builder.plants = plants.get(grove)!;
    builder.plants.distance = distance;
    const built = buildIsland(builder, island);
    shores.push(...built.shores);
    waterfalls.push(...built.waterfalls);
  }
  return {
    course,
    islands,
    occupied: occupiedAreas(scene, course),
    terrain: [...chunks.values()].filter((b) => !b.isEmpty).map((b) => b.build()),
    plants: [...plants.values()].filter((b) => !b.isEmpty).map((b) => b.build()),
    shores,
    waterfalls,
  };
}

function distanceAlongCourse(spot: Footprint, course: CourseShape): number {
  let walked = 0;
  let best = 0;
  let nearest = Infinity;
  course.path.forEach((point, i) => {
    const previous = course.path[Math.max(0, i - 1)];
    walked += Math.hypot(point[0] - previous[0], point[2] - previous[2]);
    const distance = Math.hypot(point[0] - spot.x, point[2] - spot.z);
    if (distance < nearest) {
      nearest = distance;
      best = walked;
    }
  });
  return best;
}
