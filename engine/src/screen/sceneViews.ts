import * as THREE from 'three';
import { drawProps } from '../scene/drawnThings';
import { getLand } from '../scene/land';
import type { Platform, SceneDescription } from '../scene/sceneDescription';
import { getSceneModel } from '../scene/sceneModel';
import type { Vec3 } from '../scenery/blockBuilder';
import { planWorld, readCourseShape } from '../scenery/worldLayout';

/** A place for the camera from which a part of the scene is seen. */
export interface SceneView {
  name: string;
  from: Vec3;
  at: Vec3;
  /** What is in the picture, as the description calls it. */
  shows: string[];
}

interface Thing {
  name: string;
  box: THREE.Box3;
  /** A platform belongs to every place it reaches, other things to one. */
  isSpread: boolean;
}

const FIELD_OF_VIEW = 50;
const LOOK_DOWN = THREE.MathUtils.degToRad(38);
/** Share of the half of the picture that the things may take. */
const FILL = 0.92;
const PLACE_SIZE = 18;
const MOST_PLACES = 12;
const DIRECTIONS = [45, 315, 135, 225, 0, 90, 180, 270].map(THREE.MathUtils.degToRad);
/** Games add things of their own over the described ones, e.g. the sails of a mill. */
const ROOM_ABOVE = 3;
const ISLAND_HEIGHTS = { castle: 30, mesa: 9, horizon: 9, islet: 5, pillar: 0 };

/** The whole scene from two opposite corners and every part of it from nearby. */
export function planViews(scene: SceneDescription, aspect: number): SceneView[] {
  const things = listThings(scene);
  const obstacles = [
    ...things.map(({ box }) => box),
    ...planWorld(readCourseShape(scene)).islands.map(
      ({ x, z, halfX, halfZ, top, kind }) =>
        new THREE.Box3(
          new THREE.Vector3(x - halfX, -100, z - halfZ),
          new THREE.Vector3(x + halfX, top + ISLAND_HEIGHTS[kind], z + halfZ)
        )
    ),
  ];
  const whole = things.reduce((all, { box }) => all.union(box), new THREE.Box3());
  const names = things.map(({ name }) => name);

  const views = [DIRECTIONS[0], DIRECTIONS[3]].map((direction, i): SceneView => {
    const { from, at } = standBack(whole, direction, aspect);
    return { name: `whole-${i + 1}`, from: from.toArray(), at: at.toArray(), shows: names };
  });
  splitIntoPlaces(things, whole).forEach((place, i) => {
    const box = place.reduce((all, thing) => all.union(thing.box), new THREE.Box3());
    const hiddenFrom = (from: THREE.Vector3) =>
      place.filter((thing) => !canSee(from, thing.box.getCenter(new THREE.Vector3()), obstacles, thing.box)).length;
    const { from, at } = DIRECTIONS.map((direction) => standBack(box, direction, aspect)).reduce((best, other) =>
      hiddenFrom(other.from) < hiddenFrom(best.from) ? other : best
    );
    const shows = [...new Set(place.map(({ name }) => name))];
    views.push({ name: `place-${i + 1}`, from: from.toArray(), at: at.toArray(), shows });
  });
  return views;
}

function listThings(scene: SceneDescription): Thing[] {
  const platforms = (list: string, defs: Platform[] = []): Thing[] =>
    defs.map((def) => {
      const [x, y, z] = def.position;
      const [width, height, depth] = def.size;
      // Tall supports go down to the sea; the top is what matters
      const slab = Math.min(height, 1.5);
      const box = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(x, y + (height - slab) / 2, z),
        new THREE.Vector3(width, slab, depth)
      );
      if ('axis' in def && 'amplitude' in def) {
        const travel = new THREE.Vector3();
        travel[def.axis as 'x' | 'y' | 'z'] = Math.abs(def.amplitude as number);
        box.expandByVector(travel);
      }
      return { name: `${list}, '${def.id}'`, box, isSpread: true };
    });
  const small = (name: string, [x, y, z]: Vec3, width: number, height: number): Thing => ({
    name,
    box: new THREE.Box3(
      new THREE.Vector3(x - width / 2, y, z - width / 2),
      new THREE.Vector3(x + width / 2, y + height, z + width / 2)
    ),
    isSpread: false,
  });
  const slopes = getLand(scene).slopes.map(({ area, def: { from, to } }, i): Thing => ({
    name: `slopes[${i}]`,
    box: new THREE.Box3(
      new THREE.Vector3(area.x - area.halfX, from[1], area.z - area.halfZ),
      new THREE.Vector3(area.x + area.halfX, to[1], area.z + area.halfZ)
    ),
    isSpread: false,
  }));
  return [
    ...platforms('platforms', scene.platforms),
    ...platforms('movingPlatforms', scene.movingPlatforms),
    ...platforms('vanishingPlatforms', scene.vanishingPlatforms),
    ...(scene.hills ?? []).map(({ position, size }, i) => small(`hills[${i}]`, position, Math.min(size[0], size[2]), size[1])),
    ...slopes,
    ...drawProps(scene).flatMap((prop, i): Thing[] => {
      if (!prop) return [];
      prop.geometry.computeBoundingBox();
      return [{ name: `props[${i}]`, box: prop.geometry.boundingBox!.clone(), isSpread: false }];
    }),
    ...getSceneModel(scene).tallPlants.map(({ root, radius, height }) => small('gardens', root, radius * 2, height)),
    ...(scene.characters ?? []).map(({ id, position }) => small(`characters, '${id}'`, getLand(scene).onGround(position), 1, 2)),
    ...(scene.springs ?? []).map(({ id, position }) => small(`springs, '${id}'`, position, 2, 0.5)),
    ...(scene.lava ?? []).map(({ id, position }) => small(`lava, '${id}'`, position, 1, 0.5)),
    ...(scene.saws ?? []).map(({ id, position }) => small(`saws, '${id}'`, position, 2, 0.5)),
    ...(scene.spinners ?? []).map(({ id, position }) => small(`spinners, '${id}'`, position, 2, 0.5)),
  ];
}

/** Cuts the plan of the scene into squares and leaves out the empty ones. */
function splitIntoPlaces(things: Thing[], whole: THREE.Box3): Thing[][] {
  const size = whole.getSize(new THREE.Vector3());
  for (let side = PLACE_SIZE; ; side *= 1.2) {
    const columns = Math.max(1, Math.ceil(size.x / side));
    const rows = Math.max(1, Math.ceil(size.z / side));
    const places: Thing[][] = [];
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const square = whole.clone();
        square.min.x = whole.min.x + (size.x * column) / columns;
        square.max.x = whole.min.x + (size.x * (column + 1)) / columns;
        square.min.z = whole.min.z + (size.z * row) / rows;
        square.max.z = whole.min.z + (size.z * (row + 1)) / rows;
        const place = things.flatMap((thing): Thing[] => {
          if (!thing.isSpread) return square.containsPoint(thing.box.getCenter(new THREE.Vector3())) ? [thing] : [];
          const part = thing.box.clone().intersect(square);
          return part.isEmpty() ? [] : [{ ...thing, box: part }];
        });
        if (place.length > 0) places.push(place);
      }
    }
    if (places.length <= MOST_PLACES) return places;
  }
}

/** The nearest place in this direction from which the whole box is in the picture. */
function standBack(box: THREE.Box3, direction: number, aspect: number) {
  const room = box.clone();
  room.max.y += ROOM_ABOVE;
  const at = room.getCenter(new THREE.Vector3());
  const back = new THREE.Vector3(
    Math.sin(direction) * Math.cos(LOOK_DOWN),
    Math.sin(LOOK_DOWN),
    Math.cos(direction) * Math.cos(LOOK_DOWN)
  );
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right);
  const halfHeight = Math.tan(THREE.MathUtils.degToRad(FIELD_OF_VIEW / 2)) * FILL;
  let distance = 0;
  for (let corner = 0; corner < 8; corner += 1) {
    const point = new THREE.Vector3(
      corner & 1 ? room.max.x : room.min.x,
      corner & 2 ? room.max.y : room.min.y,
      corner & 4 ? room.max.z : room.min.z
    ).sub(at);
    const needed = Math.max(Math.abs(point.dot(right)) / (halfHeight * aspect), Math.abs(point.dot(up)) / halfHeight);
    distance = Math.max(distance, needed + point.dot(back));
  }
  return { from: at.clone().addScaledVector(back, distance), at };
}

function canSee(from: THREE.Vector3, point: THREE.Vector3, obstacles: THREE.Box3[], itself: THREE.Box3): boolean {
  const ray = new THREE.Ray(from, point.clone().sub(from).normalize());
  const distance = from.distanceTo(point);
  const hit = new THREE.Vector3();
  return obstacles.every((box) => {
    if (box.containsPoint(from)) return false;
    // A thing stands on its platform and may touch its neighbours
    if (box.containsPoint(point) || box.equals(itself)) return true;
    return !ray.intersectBox(box, hit) || hit.distanceTo(from) > distance - 0.3;
  });
}
