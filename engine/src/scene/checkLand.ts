import { footprintOf, getLand, type Relief, type SlopeShape } from './land';
import { platformUnder, surfaceOf, type Area } from './platforms';
import type { Hill, Platform, SceneDescription } from './sceneDescription';

/** The hero runs up easily and the camera keeps up with it. */
export const STEEPEST_DEGREES = 30;
const SURFACE_TOLERANCE = 0.05;
/** The ground under one thing may be levelled by this much, no more. */
const MOST_LEVELLED = 0.8;
const PROBE = 0.25;

const degrees = (steepness: number) => Math.round((Math.atan(steepness) * 180) / Math.PI);
const isTooSteep = (steepness: number) => Math.atan(steepness) * (180 / Math.PI) > STEEPEST_DEGREES + 0.5;
const tooSteep = (steepness: number, advice: string) =>
  `слишком круто, ${degrees(steepness)}°: герой не забежит. Можно до ${STEEPEST_DEGREES}°, ${advice}.`;

const isInside = (inner: Area, { position, size }: Platform) =>
  Math.abs(inner.x - position[0]) + inner.halfX <= size[0] / 2 + 0.01 &&
  Math.abs(inner.z - position[2]) + inner.halfZ <= size[2] / 2 + 0.01;

/** Mistakes in the shape of the hills and slopes. They must lie on the surfaces of motionless platforms. */
export function findLandMistakes(scene: SceneDescription): string[] {
  const land = getLand(scene);
  return [
    ...(scene.hills ?? []).flatMap((hill, i) => {
      const platform = platformUnder(scene, hill.position);
      if (!platform || isInside(areaOf(hill), platform)) return [];
      return [`hills[${i}]: вылезает за край платформы '${platform.id}'. Холм целиком лежит на одной платформе: сдвинь его или сделай меньше.`];
    }),
    ...land.reliefs.flatMap((relief) => [...findSteepHill(scene, relief), ...findBuriedPlatforms(scene, relief)]),
    ...land.slopes.flatMap((slope, i) => findSlopeMistake(scene, slope).map((mistake) => `slopes[${i}]${mistake}`)),
  ];
}

const areaOf = ({ position, size }: Hill): Area => ({ x: position[0], z: position[2], halfX: size[0] / 2, halfZ: size[2] / 2 });

function forEachPoint({ x, z, halfX, halfZ }: Area, visit: (x: number, z: number) => void) {
  for (let px = x - halfX; px <= x + halfX; px += PROBE) for (let pz = z - halfZ; pz <= z + halfZ; pz += PROBE) visit(px, pz);
}

function steepnessOf(riseAt: Relief['riseAt'], x: number, z: number) {
  const reach = 0.1;
  return Math.hypot(riseAt(x + reach, z) - riseAt(x - reach, z), riseAt(x, z + reach) - riseAt(x, z - reach)) / (reach * 2);
}

function findSteepHill(scene: SceneDescription, { area, wildRiseAt }: Relief): string[] {
  let steepest = { steepness: 0, x: 0, z: 0 };
  forEachPoint(area, (x, z) => {
    const steepness = steepnessOf(wildRiseAt, x, z);
    if (steepness > steepest.steepness) steepest = { steepness, x, z };
  });
  if (!isTooSteep(steepest.steepness)) return [];
  // The one whose middle is the nearest for its size makes most of the height there
  const hills = scene.hills!;
  const nearness = ({ position, size }: Hill) =>
    Math.hypot((steepest.x - position[0]) / size[0], (steepest.z - position[2]) / size[2]);
  const guilty = hills.reduce((best, hill, i) => (nearness(hill) < nearness(hills[best]) ? i : best), 0);
  return [`hills[${guilty}]: ${tooSteep(steepest.steepness, 'сделай холм ниже или шире, а соседние холмы раздвинь')}`];
}

function findBuriedPlatforms(scene: SceneDescription, { platform, area, riseAt }: Relief): string[] {
  const surface = surfaceOf(platform);
  const others: [string, Platform, isFixed: boolean][] = [
    ...scene.platforms.map((def): [string, Platform, boolean] => ['platforms', def, true]),
    ...(scene.vanishingPlatforms ?? []).map((def): [string, Platform, boolean] => ['vanishingPlatforms', def, false]),
    ...(scene.movingPlatforms ?? []).map((def): [string, Platform, boolean] => {
      const travel = [0, 1, 2].map((axis) => (def.axis === 'xyz'[axis] ? Math.abs(def.amplitude) * 2 : 0));
      return ['movingPlatforms', { ...def, size: [def.size[0] + travel[0], def.size[1] + travel[1], def.size[2] + travel[2]] }, false];
    }),
  ];
  return others.flatMap(([list, other, isFixed]) => {
    const top = surfaceOf(other);
    if (other === platform || top < surface + SURFACE_TOLERANCE) return [];
    const bottom = top - other.size[1];
    let isBuried = false;
    forEachPoint(area, (x, z) => {
      if (Math.abs(x - other.position[0]) > other.size[0] / 2 || Math.abs(z - other.position[2]) > other.size[2] / 2) return;
      const rise = riseAt(x, z);
      if (rise > 0.02 && surface + rise > (isFixed ? top - SURFACE_TOLERANCE : bottom)) isBuried = true;
    });
    return isBuried ? [`hills: холм задевает платформу ${list}, '${other.id}'. Отодвинь его или сделай ниже.`] : [];
  });
}

function findSlopeMistake(scene: SceneDescription, { def: { from, to }, platform, axis, direction, length, area, steepness, riseAlong }: SlopeShape) {
  if (to[1] - from[1] < 0.1) return [': from — середина нижнего края, to — верхнего, а получилось не вверх. Поменяй их местами.'];
  if (Math.abs(to[0] - from[0]) > 0.05 && Math.abs(to[2] - from[2]) > 0.05) {
    return [': склон идёт только вдоль X или Z. Сделай у from и to одинаковый x или одинаковый z.'];
  }
  const step = (metres: number) => (axis === 'x' ? [to[0] + metres * direction, to[2]] : [to[0], to[2] + metres * direction]);
  const mistakes: string[] = [];

  const surface = surfaceOf(platform);
  const blocker = scene.platforms.find((other) => {
    if (other === platform || surfaceOf(other) < surface + SURFACE_TOLERANCE) return false;
    const [bottom, top] = [other.position[1] - other.size[1] / 2, surfaceOf(other)];
    let isInTheWay = false;
    forEachPoint({ ...area, halfX: area.halfX - 0.02, halfZ: area.halfZ - 0.02 }, (x, z) => {
      if (Math.abs(x - other.position[0]) >= other.size[0] / 2 || Math.abs(z - other.position[2]) >= other.size[2] / 2) return;
      const left = length - Math.abs(axis === 'x' ? x - from[0] : z - from[2]);
      const ground = surface + riseAlong(length - left);
      // The hero walks here with its head
      if (left > 0.1 && top > ground + SURFACE_TOLERANCE && bottom < ground + 2) isInTheWay = true;
    });
    return isInTheWay;
  });
  if (blocker) mistakes.push(`: упирается в платформу '${blocker.id}' раньше, чем поднимется на неё. Закончи склон (to) у её края.`);
  else {
    const [x, z] = step(0.15);
    const beyond = platformUnder(scene, [x, to[1], z]);
    if (!beyond || Math.abs(surfaceOf(beyond) - to[1]) > SURFACE_TOLERANCE) {
      mistakes.push(`, to: за верхним краем нет платформы на высоте ${to[1]}. Склон кончается у края верхней платформы, на её поверхности.`);
    }
  }
  if (!isInside(area, platform)) {
    mistakes.push(`: вылезает за край платформы '${platform.id}'. Склон целиком лежит на нижней платформе: сдвинь его, сузь или увеличь платформу.`);
  }
  if (isTooSteep(steepness)) mistakes.push(`: ${tooSteep(steepness, 'начни склон (from) дальше от верхнего края')}`);
  return mistakes;
}

/** Things whose ground the engine cannot make level. */
export function findThingsOnUnevenGround(scene: SceneDescription): string[] {
  const land = getLand(scene);
  if (land.isFlat) return [];
  return (scene.props ?? []).flatMap((prop, i) => {
    const platform = platformUnder(scene, prop.position);
    const footprint = platform && footprintOf(prop, surfaceOf(platform));
    if (!footprint) return [];
    const relief = land.reliefs.find((other) => other.platform === platform);
    let [least, most] = [Infinity, 0];
    forEachPoint(footprint, (x, z) => {
      const rise = relief?.wildRiseAt(x, z) ?? 0;
      least = Math.min(least, rise);
      most = Math.max(most, rise);
    });
    const [low, high] = land.risesIn(footprint, prop.position[1]);
    if (most - least <= MOST_LEVELLED && high - low <= SURFACE_TOLERANCE) return [];
    return [
      `props[${i}]: земля под предметом слишком неровная, он повиснет или утонет. Поставь его на вершину холма или на ровное место, а длинный предмет раздели на части.`,
    ];
  });
}
