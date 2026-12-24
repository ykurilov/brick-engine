import { LOOK_CHOICES, PETS, POSES, type CharacterLook, type PetId } from '../character/look';
import type { Vec3 } from '../scenery/blockBuilder';
import { WATER_LEVEL } from '../scenery/atmosphere';
import { TIMES_OF_DAY } from '../scenery/daylight';
import { CAMERA_DISTANCE_LIMITS, DEFAULT_CAMERA_DISTANCE, cameraOffset } from '../hero/followCamera';
import { MOVEMENT_LIMITS, movementOf } from '../hero/movement';
import { PLANT_SLOTS, PLANTS_IN_THE_WAY } from '../scenery/givingWay';
import { findCoincidingSurfaces } from './coincidingSurfaces';
import { findLandMistakes, findThingsOnUnevenGround } from './checkLand';
import { drawHills, drawPlatform, drawProps, drawSlopes } from './drawnThings';
import { getLand } from './land';
import { platformUnder, surfaceOf } from './platforms';
import { DEFAULT_FALL_HEIGHT, PLATFORM_SURFACES, type Placement, type Platform, type SceneDescription } from './sceneDescription';
import { SAW_RADIUS, SPRING_RIM_RADIUS } from './sceneModel';
import { findWhatCrampsCamera } from './startView';
import { STROLL_RADIUS_LIMITS, hasRoomToStroll } from './strolling/walkableGround';

const LOWEST_APPEARANCE = 0.7;
const HIGHEST_APPEARANCE = 8;
/** Things that lie or stand on a platform may miss its surface by this much. */
const TOLERANCE = 0.05;
const COLOUR = /^#[0-9a-f]{6}$/i;

export interface HeroSetup {
  startAt?: Placement;
  look?: CharacterLook;
  pet?: PetId;
}

/**
 * Finds mistakes that would give a strange picture or a hero falling through. Returns them in words, [] when all is well.
 * <World> does the same check before it draws anything.
 */
export function checkScene(scene: SceneDescription, { startAt = scene.spawn, look, pet }: HeroSetup = {}): string[] {
  const problems: string[] = [];
  const report = (problem: string) => problems.push(problem);

  const isPlace = (name: string, value: unknown): value is Vec3 => {
    const isFine = Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
    if (!isFine) report(`${name}: нужны три числа [x, y, z], а получено ${JSON.stringify(value) ?? 'ничего'}.`);
    return isFine;
  };
  const isSize = (name: string, value: unknown): value is Vec3 => {
    if (!isPlace(name, value)) return false;
    if (value.every((side) => side > 0)) return true;
    report(`${name}: все три размера должны быть больше нуля, а получено [${value.join(', ')}].`);
    return false;
  };
  const checkNumber = (name: string, value: unknown, isPositive = false) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) report(`${name}: нужно число, а получено ${value}.`);
    else if (isPositive && value <= 0) report(`${name}: должно быть больше нуля, а получено ${value}.`);
  };
  const checkWithin = (name: string, value: unknown, [least, most]: readonly [number, number]) => {
    if (value === undefined) return;
    checkNumber(name, value);
    if (Number.isFinite(value) && ((value as number) < least || (value as number) > most)) {
      report(`${name}: можно от ${least} до ${most}, а получено ${value}.`);
    }
  };
  const checkColour = (name: string, value: unknown) => {
    if (typeof value !== 'string' || !COLOUR.test(value)) {
      report(`${name}: цвет пишется как '#rrggbb', а получено ${JSON.stringify(value)}.`);
    }
  };
  const checkChoice = (name: string, value: unknown, choices: readonly string[]) => {
    if (!choices.includes(value as string)) {
      report(`${name}: нет варианта ${JSON.stringify(value)}. Есть: ${choices.join(', ')}.`);
    }
  };
  const checkLook = (name: string, value: CharacterLook) => {
    for (const [part, choices] of Object.entries(LOOK_CHOICES)) {
      checkChoice(`${name}, look.${part}`, value[part as keyof CharacterLook], choices);
    }
    for (const part of ['skinColor', 'torsoColor', 'legsColor', 'hairColor'] as const) {
      checkColour(`${name}, look.${part}`, value[part]);
    }
  };

  const { platforms = [], movingPlatforms = [], vanishingPlatforms = [] } = scene;
  if (platforms.length === 0) {
    return ['platforms: нужна хотя бы одна неподвижная платформа, на ней появляется герой.'];
  }

  const ids = new Map<string, string>();
  const checkId = (list: string, id: unknown) => {
    if (typeof id !== 'string' || id === '') return report(`${list}: у каждого элемента должен быть id — непустая строка.`);
    if (ids.has(id)) report(`id '${id}' встречается дважды: в ${ids.get(id)} и в ${list}. Каждый id в сцене свой.`);
    ids.set(id, list);
  };

  const lists: [string, Platform[]][] = [
    ['platforms', platforms],
    ['movingPlatforms', movingPlatforms],
    ['vanishingPlatforms', vanishingPlatforms],
  ];
  for (const [list, defs] of lists) {
    for (const def of defs) {
      const name = `${list}, '${def.id}'`;
      checkId(list, def.id);
      checkColour(`${name}, color`, def.color);
      if (def.surface !== undefined) checkChoice(`${name}, surface`, def.surface, PLATFORM_SURFACES);
      const hasPlace = isPlace(`${name}, position`, def.position);
      const hasSize = isSize(`${name}, size`, def.size);
      if (hasPlace && hasSize && def.position[1] - def.size[1] / 2 < WATER_LEVEL) {
        report(`${name}: низ платформы под водой. Вода на высоте ${WATER_LEVEL}, подними платформу.`);
      }
    }
  }
  for (const def of movingPlatforms) {
    const name = `movingPlatforms, '${def.id}'`;
    checkChoice(`${name}, axis`, def.axis, ['x', 'y', 'z']);
    checkNumber(`${name}, amplitude`, def.amplitude);
    checkNumber(`${name}, speed`, def.speed);
  }
  for (const def of vanishingPlatforms) {
    if (def.holdsFor !== undefined) checkNumber(`vanishingPlatforms, '${def.id}', holdsFor`, def.holdsFor, true);
    if (def.returnsAfter !== undefined) checkNumber(`vanishingPlatforms, '${def.id}', returnsAfter`, def.returnsAfter, true);
  }
  if (scene.timeOfDay !== undefined) checkChoice('timeOfDay', scene.timeOfDay, TIMES_OF_DAY);
  (scene.hills ?? []).forEach((hill, i) => {
    isPlace(`hills[${i}], position`, hill.position);
    isSize(`hills[${i}], size`, hill.size);
  });
  (scene.slopes ?? []).forEach((slope, i) => {
    const name = `slopes[${i}]`;
    isPlace(`${name}, from`, slope.from);
    isPlace(`${name}, to`, slope.to);
    checkNumber(`${name}, width`, slope.width, true);
    if (slope.color !== undefined) checkColour(`${name}, color`, slope.color);
    if (slope.surface !== undefined) checkChoice(`${name}, surface`, slope.surface, PLATFORM_SURFACES);
  });
  (scene.props ?? []).forEach((prop, i) => {
    const name = `props[${i}]`;
    isPlace(`${name}.position`, prop.position);
    if (prop.id !== undefined && (typeof prop.id !== 'string' || prop.id === '')) report(`${name}.id: нужна непустая строка.`);
    if (typeof prop.draw !== 'function') report(`${name}.draw: нужна функция, которая рисует предмет.`);
    prop.solids?.forEach((solid, n) => {
      isPlace(`${name}.solids[${n}].position`, solid.position);
      isSize(`${name}.solids[${n}].size`, solid.size);
    });
  });
  // Heights below are measured from the platforms, so those must be sound first
  if (problems.length > 0) return problems;

  const heightOver = (position: Vec3, reach: number) => {
    const platform = platformUnder(scene, position, reach);
    return platform ? position[1] - surfaceOf(platform) : null;
  };
  /** `bottom` is the lowest point of the thing. */
  const checkLies = (name: string, [x, y, z]: Vec3, bottom = y) => {
    const height = heightOver([x, bottom, z], 1);
    if (height === null) report(`${name}: под точкой x=${x}, z=${z} нет неподвижной платформы.`);
    else if (Math.abs(height) > TOLERANCE) {
      const by = Math.abs(height).toFixed(2);
      report(
        `${name}: ${height > 0 ? `висит на ${by} над платформой` : `утоплено в платформу на ${by}`}. Поверхность здесь на высоте ${(bottom - height).toFixed(2)}.${height > 0 && isOnHill([x, y, z]) ? ' Высоту холма прибавлять не нужно: движок поднимет сам.' : ''}`
      );
    }
  };
  const land = getLand(scene);
  const isOnHill = (position: Vec3) => land.onGround(position)[1] > position[1] + TOLERANCE;
  (scene.hills ?? []).forEach((hill, i) => checkLies(`hills[${i}]`, hill.position));
  (scene.slopes ?? []).forEach((slope, i) => checkLies(`slopes[${i}], from`, slope.from));
  if (problems.length === 0) problems.push(...findLandMistakes(scene));
  // Everything that follows stands on this ground
  if (problems.length > 0) return problems;

  /** For what cannot stand askew. */
  const checkLevel = (name: string, [x, y, z]: Vec3, halfX: number, halfZ = halfX) => {
    if (land.risesIn({ x, z, halfX, halfZ }, y)[1] > TOLERANCE) {
      report(`${name}: здесь холм или склон, а это работает только на ровном месте. Передвинь.`);
    }
  };
  const checkOver = (name: string, position: Vec3, highest: number) => {
    const height = heightOver(position, 0);
    if (height === null) report(`${name}: внизу под точкой нет неподвижной платформы.`);
    else if (height > highest) report(`${name}: ${height.toFixed(2)} над платформой, а должно быть не выше ${highest}.`);
  };

  const checkAppearance = (name: string, { position, heading }: Placement) => {
    checkNumber(`${name}.heading`, heading);
    if (!isPlace(`${name}.position`, position)) return;
    const height = heightOver(position, 0);
    if (height === null) report(`${name}: под героем нет неподвижной платформы, он упадёт в море.`);
    else if (height < LOWEST_APPEARANCE || height > HIGHEST_APPEARANCE) {
      report(
        `${name}: точка — середина тела героя, она должна быть от ${LOWEST_APPEARANCE} до ${HIGHEST_APPEARANCE} над поверхностью, а получилось ${height.toFixed(2)}.`
      );
    }
  };
  if (!scene.spawn) report('spawn: не указано, где появляется герой.');
  else checkAppearance('spawn', scene.spawn);
  if (startAt && startAt !== scene.spawn) checkAppearance('startAt', startAt);
  if (look) checkLook('герой', look);
  if (pet) checkChoice('питомец, pet', pet, PETS);

  for (const def of scene.springs ?? []) {
    checkId('springs', def.id);
    if (!isPlace(`springs, '${def.id}', position`, def.position)) continue;
    checkLies(`springs, '${def.id}'`, def.position);
    checkLevel(`springs, '${def.id}'`, def.position, SPRING_RIM_RADIUS);
  }
  for (const def of scene.lava ?? []) {
    const name = `lava, '${def.id}'`;
    checkId('lava', def.id);
    const hasPlace = isPlace(`${name}, position`, def.position);
    if (!isSize(`${name}, size`, def.size) || !hasPlace) continue;
    checkLies(name, def.position, def.position[1] - def.size[1] / 2);
    checkLevel(name, def.position, def.size[0] / 2, def.size[2] / 2);
  }
  for (const def of scene.saws ?? []) {
    const name = `saws, '${def.id}'`;
    checkId('saws', def.id);
    checkNumber(`${name}, amplitude`, def.amplitude);
    checkNumber(`${name}, speed`, def.speed);
    if (!isPlace(`${name}, position`, def.position)) continue;
    checkOver(name, def.position, 1);
    checkLevel(name, def.position, Math.abs(def.amplitude) + SAW_RADIUS, 0.4);
  }
  for (const def of scene.spinners ?? []) {
    const name = `spinners, '${def.id}'`;
    checkId('spinners', def.id);
    checkColour(`${name}, color`, def.color);
    checkNumber(`${name}, length`, def.length, true);
    checkNumber(`${name}, speed`, def.speed);
    if (!isPlace(`${name}, position`, def.position)) continue;
    checkOver(name, def.position, 1.2);
    checkLevel(name, def.position, def.length / 2);
  }

  let tallPlants = 0;
  (scene.gardens ?? []).forEach((garden, i) => {
    const name = `gardens[${i}]`;
    if (!isPlace(`${name}.position`, garden.position)) return;
    const [x, y, z] = garden.position;
    const { trees = [], bushes = [], flowers = [] } = garden;
    tallPlants += trees.length + bushes.length;
    for (const [list, spots] of Object.entries({ trees, bushes, flowers })) {
      spots.forEach((spot: number[], n) => {
        const numbers = list === 'trees' ? 3 : 2;
        if (spot.length !== numbers || !spot.every(Number.isFinite)) {
          report(`${name}.${list}[${n}]: нужно ${numbers === 3 ? 'три числа [x, z, масштаб]' : 'два числа [x, z]'}.`);
        } else checkLies(`${name}.${list}[${n}]`, [x + spot[0], y, z + spot[1]]);
      });
    }
  });
  if (tallPlants >= PLANT_SLOTS) {
    report(`gardens: деревьев и кустов вместе ${tallPlants}, а можно не больше ${PLANT_SLOTS - 1}. Цветы не в счёт.`);
  }

  (scene.smoothAreas ?? []).forEach((area, i) => {
    checkNumber(`smoothAreas[${i}].x`, area.x);
    checkNumber(`smoothAreas[${i}].z`, area.z);
    checkNumber(`smoothAreas[${i}].width`, area.width, true);
    checkNumber(`smoothAreas[${i}].depth`, area.depth, true);
  });

  for (const def of scene.characters ?? []) {
    const name = `characters, '${def.id}'`;
    checkId('characters', def.id);
    checkChoice(`${name}, pose`, def.pose, POSES);
    checkNumber(`${name}, heading`, def.heading);
    if (def.look) checkLook(name, def.look);
    else report(`${name}: нет внешности look.`);
    if (isPlace(`${name}, position`, def.position)) checkLies(name, def.position);
    if (def.stroll !== undefined) {
      const radius: unknown = def.stroll?.radius;
      if (radius === undefined) checkNumber(`${name}, stroll.radius`, radius);
      else checkWithin(`${name}, stroll.radius`, radius, STROLL_RADIUS_LIMITS);
    }
  }
  for (const def of scene.zones ?? []) {
    const name = `zones, '${def.id}'`;
    checkId('zones', def.id);
    isPlace(`${name}, position`, def.position);
    checkNumber(`${name}, radius`, def.radius, true);
    checkNumber(`${name}, halfHeight`, def.halfHeight, true);
  }

  const checkScenerySpot = (name: string, spot: unknown) => {
    if (isPlace(name, spot) && heightOver(spot, 1) === null) report(`${name}: здесь нет неподвижной платформы.`);
  };
  const { rockColumns = [], castle = false } = scene.scenery ?? {};
  rockColumns.forEach((spot, i) => checkScenerySpot(`scenery.rockColumns[${i}]`, spot));
  if (castle) checkScenerySpot('scenery.castle', castle);

  const fallHeight = scene.fallHeight ?? DEFAULT_FALL_HEIGHT;
  checkNumber('fallHeight', fallHeight);
  const travelDown = (def: Platform) => {
    const moving = movingPlatforms.find((other) => other === def);
    return moving?.axis === 'y' ? Math.abs(moving.amplitude) : 0;
  };
  for (const [list, defs] of lists) {
    for (const def of defs) {
      if (surfaceOf(def) - travelDown(def) <= fallHeight) {
        report(`${list}, '${def.id}': поверхность ниже fallHeight (${fallHeight}): герой на ней уже считается упавшим.`);
      }
    }
  }

  for (const [part, limits] of Object.entries(MOVEMENT_LIMITS)) {
    checkWithin(`movement.${part}`, scene.movement?.[part as keyof typeof MOVEMENT_LIMITS], limits);
  }
  const { walkSpeed, runSpeed } = movementOf(scene);
  if (runSpeed < walkSpeed) report(`movement: бег (${runSpeed}) медленнее шага (${walkSpeed}). Подними runSpeed или опусти walkSpeed.`);
  checkWithin('camera.distance', scene.camera?.distance, CAMERA_DISTANCE_LIMITS);
  const plantsInTheWay = scene.camera?.plantsInTheWay;
  if (plantsInTheWay !== undefined) checkChoice('camera.plantsInTheWay', plantsInTheWay, PLANTS_IN_THE_WAY);

  return problems.length > 0 ? problems : picturesOf(scene);
}

const picturesChecked = new WeakMap<SceneDescription, string[]>();

/** Mistakes seen only once everything is drawn and stands in its place. Remembered: <World> checks again at every change of the look. */
function picturesOf(scene: SceneDescription): string[] {
  const known = picturesChecked.get(scene);
  if (known) return known;
  const things = [
    ...drawProps(scene).filter((prop) => prop !== null),
    ...scene.platforms.map((def) => drawPlatform('platforms', def)),
    ...(scene.vanishingPlatforms ?? []).map((def) => drawPlatform('vanishingPlatforms', def)),
    ...drawSlopes(scene),
  ];
  const coinciding = findCoincidingSurfaces(things).map(({ things: [first, second], colors, at, isHorizontal }) => {
    const [x, y, z] = [at.x, at.y, at.z].map((value) => value.toFixed(2));
    const where = isHorizontal
      ? `две поверхности разного цвета (${colors.join(' и ')}) лежат на одной высоте ${y}`
      : `две стенки разного цвета (${colors.join(' и ')}) совпали у точки x ${x}, y ${y}, z ${z}`;
    return `${first === second ? first : `${first} и ${second}`}: ${where}, картинка будет рябить. Сдвинь одну из них хотя бы на 0.02.`;
  });
  const problems = [...findThingsOnUnevenGround(scene), ...coinciding];
  const distance = scene.camera?.distance ?? DEFAULT_CAMERA_DISTANCE;
  const spawn = { ...scene.spawn, position: getLand(scene).aboveGround(scene.spawn.position) };
  const inTheWay = findWhatCrampsCamera(spawn, [...things, ...drawHills(scene)], distance);
  if (inTheWay) {
    const { behind, above } = cameraOffset(distance);
    problems.push(
      `spawn: камере тесно за спиной героя, обзор на старте закрывает ${inTheWay}. Камера стоит в ${behind.toFixed(1)} позади героя и на ${above.toFixed(1)} выше него. Отодвинь героя, поверни его (heading) или убери предмет.`
    );
  }
  for (const def of scene.characters ?? []) {
    if (!def.stroll || hasRoomToStroll(scene, def)) continue;
    problems.push(
      `characters, '${def.id}', stroll: вокруг почти негде гулять, мешают предметы, опасности, холмы или край платформы. Переставь персонажа на открытое место, увеличь radius или убери stroll.`
    );
  }
  picturesChecked.set(scene, problems);
  return problems;
}
