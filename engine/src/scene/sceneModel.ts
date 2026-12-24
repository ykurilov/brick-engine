import type * as THREE from 'three';
import { BlockBuilder, type Vec3 } from '../scenery/blockBuilder';
import { bush, flower, grassTuft, tree } from '../scenery/greenery';
import { PlantBuilder } from '../scenery/plantBuilder';
import type { PlantsInTheWay, TallPlant } from '../scenery/givingWay';
import { createSeededRandom } from '../scenery/seededRandom';
import { STUD_HEIGHT, soleRise } from '../scenery/studs';
import { mergePlants, type Plant } from './plants';
import { drawHills, drawProps, drawSlopes } from './drawnThings';
import { getLand, type Land } from './land';
import { NO_STUDS, PlasticMesh } from './plasticMesh';
import { lightSwitchOf } from './propSwitches';
import { platformUnder, surfaceOf, type Area } from './platforms';
import type { Garden, Platform, Saw, SceneDescription } from './sceneDescription';
import { buildStudLevels, type StudLevels } from './studDetail';

export const SAW_RADIUS = 0.98;
export const SPRING_RIM_RADIUS = 1.34;

/** Fixed parts of the scene this long along Z share one draw call. */
const CHUNK_LENGTH = 24;
const THINNEST_SOLID = 0.03;

/** Something motionless above the platforms: centre and half sizes. */
export interface Obstacle {
  position: Vec3;
  halfSize: Vec3;
}

/** The hero bumps into it. */
export interface Solid extends Obstacle {
  /** A plant or a thin post: the camera does not avoid it. */
  cameraPasses: boolean;
}

export interface Landform {
  corners: Float32Array;
  triangles: Uint32Array;
}

export interface SceneModel {
  /** Grass platforms: they have a material of their own. */
  lawns: THREE.BufferGeometry[];
  chunks: StudLevels[];
  /** Plants, sharing the leaves-in-the-wind material of the islands. */
  gardens: THREE.BufferGeometry[];
  /** Plants that can hide the hero, in the order of their slots. */
  tallPlants: TallPlant[];
  /** The same plants one by one, to be drawn apart from their garden. */
  tallPlantShapes: THREE.BufferGeometry[];
  plantsInTheWay: PlantsInTheWay;
  solids: Solid[];
  /** Hills and slopes as the hero meets them. */
  landforms: Landform[];
  /** Tree crowns: nothing bumps into them, but they can hide the hero. */
  crowns: Obstacle[];
}

const models = new WeakMap<SceneDescription, SceneModel>();

export function getSceneModel(scene: SceneDescription): SceneModel {
  let model = models.get(scene);
  if (!model) models.set(scene, (model = buildSceneModel(scene)));
  return model;
}

/** Everything that stands on the platforms and can hide the hero from a camera. */
export function obstaclesOf(scene: SceneDescription): Obstacle[] {
  const { solids, crowns } = getSceneModel(scene);
  return [...solids, ...crowns];
}

function buildSceneModel(scene: SceneDescription): SceneModel {
  const land = getLand(scene);
  const plants = plantGardens(scene.gardens ?? [], land);
  const props = scene.props ?? [];
  const solids = [
    ...plants.solids,
    ...props.flatMap((prop) =>
      (prop.solids ?? []).map((solid) => ({
        ...underSoles(scene, land.placeOf(prop), solid),
        cameraPasses: solid.cameraPasses ?? false,
      }))
    ),
  ];
  const bareZones: Area[] = [
    ...plants.bareZones,
    ...solids.map(({ position, halfSize }) => ({ x: position[0], z: position[2], halfX: halfSize[0], halfZ: halfSize[2] })),
    ...(scene.smoothAreas ?? []).map(({ x, z, width, depth }) => ({ x, z, halfX: width / 2, halfZ: depth / 2 })),
    ...zonesUnderDangers(scene),
    ...land.slopes.map(({ area }) => area),
  ];
  const plastic = new Chunks();
  const grass = new Chunks();

  for (const def of scene.platforms) {
    const { position, size } = def;
    const surface = surfaceOf(def);
    const covered = scene.platforms
      .filter((other) => other !== def && Math.abs(other.position[1] - other.size[1] / 2 - surface) < 0.05)
      .map((other) => ({
        x: other.position[0],
        z: other.position[2],
        halfX: other.size[0] / 2,
        halfZ: other.size[2] / 2,
      }));
    const relief = land.reliefs.find(({ platform }) => platform === def);
    (isGrass(scene, def) ? grass : plastic)
      .at(position[2])
      .push((mesh) => mesh.platform(position, size, def.color, [...bareZones, ...covered], relief));
  }
  for (const slope of land.slopes) {
    const surface = slope.def.surface ?? slope.platform.surface;
    (isGrass(scene, { surface }) ? grass : plastic).at(slope.area.z).push((mesh) => mesh.slope(slope));
  }
  drawProps(scene).forEach((prop, i) => {
    if (prop) plastic.at(props[i].position[2]).push((mesh) => mesh.add(prop.geometry, lightSwitchOf(scene, props[i])));
  });
  for (const part of dangerFittings(scene)) plastic.at(part.z).push((mesh) => mesh.add(part.geometry));

  return {
    chunks: plastic.all.map((chunk) => buildStudLevels(hasStuds(scene), (mesh) => chunk.forEach((draw) => draw(mesh)))),
    lawns: grass.all.map((chunk) => {
      const mesh = new PlasticMesh(NO_STUDS);
      chunk.forEach((draw) => draw(mesh));
      return mesh.build();
    }),
    gardens: plants.gardens.map(({ garden }) => garden),
    tallPlants: plants.tallPlants,
    tallPlantShapes: plants.gardens.flatMap(({ tall }) => tall),
    plantsInTheWay: scene.camera?.plantsInTheWay ?? 'fade',
    solids,
    landforms: [...drawHills(scene), ...drawSlopes(scene)].map(({ geometry }) => ({
      corners: geometry.getAttribute('position').array as Float32Array,
      triangles: Uint32Array.from(geometry.getIndex()!.array),
    })),
    crowns: plants.crowns,
  };
}

/** Shapes gathered by the place along Z where they stand. */
class Chunks {
  private readonly byPlace = new Map<number, ((mesh: PlasticMesh) => void)[]>();

  at(z: number) {
    const key = Math.floor(z / CHUNK_LENGTH);
    let chunk = this.byPlace.get(key);
    if (!chunk) this.byPlace.set(key, (chunk = []));
    return chunk;
  }

  get all() {
    return [...this.byPlace.values()];
  }
}

export const hasStuds = (scene: SceneDescription) => Boolean(scene.studs);

/** Studs are plastic: with them there is no grass. */
export const isGrass = (scene: SceneDescription, { surface }: Pick<Platform, 'surface'>) => surface === 'grass' && !hasStuds(scene);

/** Trays and rims under the dangers are this high: as the studs around them, or almost flat on smooth ground. */
export const fittingHeight = (scene: SceneDescription) => (hasStuds(scene) ? STUD_HEIGHT : 0.06);

/** Everybody is drawn above the physical surface by the height of the studs, so the solids give way by as much. */
function underSoles(scene: SceneDescription, at: Vec3, { position, size }: { position: Vec3; size: Vec3 }): Obstacle {
  const height = Math.max(Math.min(THINNEST_SOLID, size[1]), size[1] - soleRise(scene));
  return {
    position: [at[0] + position[0], at[1] + position[1] - (size[1] - height) / 2, at[2] + position[2]],
    halfSize: half([size[0], height, size[2]]),
  };
}

const half = (size: Vec3) => size.map((side) => side / 2) as Vec3;

/** Of the foot of a tree or a bush: roots go into the hillside rather than hang over it. */
const ROOTS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];

function plantGardens(gardens: Garden[], land: Land) {
  const random = createSeededRandom(12);
  const tallPlants: TallPlant[] = [];
  const solids: Solid[] = [];
  const crowns: Obstacle[] = [];
  const bareZones: Area[] = [];

  const stand = (x: number, y: number, z: number, halfWidth: number, height: number, bare: number) => {
    solids.push({ position: [x, y + height / 2, z], halfSize: [halfWidth, height / 2, halfWidth], cameraPasses: true });
    bareZones.push({ x, z, halfX: bare, halfZ: bare });
  };

  const planted = gardens.map(({ position: [ox, oy, oz], trees = [], bushes = [], flowers = [] }) => {
    const plants: Plant[] = [];
    const plant = (x: number, z: number, foot: number, grow: (b: PlantBuilder, root: Vec3) => void, tall?: Omit<TallPlant, 'root'>) => {
      const b = new PlantBuilder();
      const heights = ROOTS.map(([dx, dz]) => land.onGround([ox + x + dx * foot, oy, oz + z + dz * foot])[1]);
      const root: Vec3 = [ox + x, Math.min(...heights), oz + z];
      grow(b, root);
      plants.push({ geometry: b.build(), root, slot: tall ? tallPlants.push({ root, ...tall }) : 0 });
      return root[1];
    };
    for (const [x, z, scale] of trees) {
      const y = plant(x, z, 0.35 * scale, (b, root) => tree(b, root, scale, random, false), { radius: 1.6 * scale, height: 4.9 * scale });
      stand(ox + x, y, oz + z, 0.36 * scale, 2.2 * scale, 0.4 * scale);
      crowns.push({
        position: [ox + x, y + 3.3 * scale, oz + z],
        halfSize: [1.4 * scale, 1.3 * scale, 1.35 * scale],
      });
    }
    for (const [x, z] of bushes) {
      const y = plant(x, z, 0.4, (b, root) => bush(b, root, 0.85, random, false), { radius: 0.8, height: 0.9 });
      stand(ox + x, y, oz + z, 0.55, 0.8, 0.8);
    }
    for (const [x, z] of flowers) {
      plant(x, z, 0, (b, root) => {
        for (let i = 0; i < 4; i += 1) {
          const place: Vec3 = [root[0] + random.range(-0.55, 0.55), oy, root[2] + random.range(-0.45, 0.45)];
          flower(b, land.onGround(place), 1.35, random);
        }
        grassTuft(b, root, 1.2, random);
      });
    }
    return plants;
  });
  return { gardens: planted.filter((plants) => plants.length > 0).map(mergePlants), tallPlants, solids, crowns, bareZones };
}

/** Saw track clipped to the platform it is cut into. */
function sawTrack(scene: SceneDescription, saw: Saw) {
  const deck = platformUnder(scene, saw.position);
  const surface = deck ? surfaceOf(deck) : saw.position[1] - 0.6;
  const wanted = saw.amplitude + SAW_RADIUS * 0.8;
  const halfX = deck ? Math.min(wanted, deck.size[0] / 2 - 0.16) : wanted;
  return { x: saw.position[0], z: saw.position[2], halfX, halfZ: 0.3, surface };
}

function zonesUnderDangers(scene: SceneDescription): Area[] {
  const square = (position: Vec3, halfSide: number) => ({
    x: position[0],
    z: position[2],
    halfX: halfSide,
    halfZ: halfSide,
  });
  return [
    ...(scene.springs ?? []).map((spring) => square(spring.position, SPRING_RIM_RADIUS)),
    ...(scene.spinners ?? []).map((spinner) => square(spinner.position, 0.7)),
    ...(scene.lava ?? []).map((bar) => ({
      x: bar.position[0],
      z: bar.position[2],
      halfX: bar.size[0] / 2,
      halfZ: bar.size[2] / 2 + 0.1,
    })),
    ...(scene.saws ?? []).map((saw) => sawTrack(scene, saw)),
  ];
}

/** Unmoving parts of the dangers: trays, tracks and bearings. */
function dangerFittings(scene: SceneDescription) {
  const parts: { z: number; geometry: THREE.BufferGeometry }[] = [];
  const tile = fittingHeight(scene);
  const part = (z: number, draw: (b: BlockBuilder) => void) => {
    const builder = new BlockBuilder();
    draw(builder);
    parts.push({ z, geometry: builder.build() });
  };

  for (const bar of scene.lava ?? []) {
    const [x, y, z] = bar.position;
    const surface = y - bar.size[1] / 2;
    part(z, (b) => {
      const width = bar.size[0] - 0.14;
      for (const side of [-1, 1]) {
        b.box([x, surface + tile / 2, z + side * (bar.size[2] / 2 + 0.05)], [width, tile, 0.3], { color: '#3a2f4a', bevel: 0.04 });
      }
    });
  }
  for (const saw of scene.saws ?? []) {
    const track = sawTrack(scene, saw);
    part(track.z, (b) => {
      for (const side of [-1, 1]) {
        b.box([track.x, track.surface + tile / 2, track.z + side * 0.24], [track.halfX * 2, tile, 0.28], {
          color: '#ffc21a',
          bevel: 0.04,
        });
      }
      b.box([track.x, track.surface + 0.02, track.z], [track.halfX * 2 - 0.1, 0.05, 0.3], { color: '#2b2f3a', bevel: 0.01 });
    });
  }
  for (const spinner of scene.spinners ?? []) {
    const [x, y, z] = spinner.position;
    const deck = platformUnder(scene, spinner.position);
    const surface = deck ? surfaceOf(deck) : y - 0.55;
    part(z, (b) => {
      b.tube([x, surface + tile / 2 + 0.02, z], 1, tile + 0.04, { color: '#2f3547', segments: 28 });
      b.tube([x, (surface + y - 0.27) / 2, z], 0.78, y - 0.27 - surface, { color: '#ffc21a', topRadius: 0.66, segments: 28 });
    });
  }
  for (const spring of scene.springs ?? []) {
    const [x, y, z] = spring.position;
    part(z, (b) => {
      b.tube([x, y + tile / 2, z], SPRING_RIM_RADIUS, tile, { color: '#ffc21a', segments: 32, bevel: 0.04 });
      b.tube([x, y + tile / 2 + 0.02, z], 1.16, tile, { color: '#3a4152', segments: 32, bevel: 0.02 });
    });
  }
  return parts;
}
