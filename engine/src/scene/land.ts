import type { Vec3 } from '../scenery/blockBuilder';
import { platformUnder, surfaceOf, type Area } from './platforms';
import type { Hill, Platform, Prop, SceneDescription, Slope } from './sceneDescription';

/** A levelled place goes over into the hillside in this many metres. */
const PAD_MARGIN = 2.2;
/** Levelled a little wider than the thing itself. */
const PAD_ROOM = 0.35;
/** Bodies of a thing that begin higher do not touch the ground. */
const TOUCHES_GROUND_BELOW = 0.3;
/** By the edge of its platform the ground always comes down to it. */
const EDGE_MARGIN = 1.2;
/** The slope begins this much above the lower platform and ends this much below the higher one: surfaces in one plane flicker. */
const SLOPE_LIP = 0.012;
const HERO_CENTRE_ABOVE_GROUND = 0.95;

/** What the hills make of the top of one platform. */
export interface Relief {
  platform: Platform;
  /** There is nothing but the flat top outside of it. */
  area: Area;
  /** Height above the surface of the platform. */
  riseAt(x: number, z: number): number;
  /** The same before the places under things were levelled. */
  wildRiseAt(x: number, z: number): number;
}

/** A slope with everything found out about it. `along` runs from 0 at the lower edge to `length`. */
export interface SlopeShape {
  def: Slope;
  /** It lies on this one. */
  platform: Platform;
  axis: 'x' | 'z';
  direction: 1 | -1;
  length: number;
  area: Area;
  /** Metres up for a metre ahead in the middle, where it is the steepest. */
  steepness: number;
  riseAlong(along: number): number;
}

/** The ground of the motionless platforms with their hills and slopes. Points are [x, y, z]; the platform is the highest one under the point. */
export interface Land {
  isFlat: boolean;
  reliefs: Relief[];
  slopes: SlopeShape[];
  /** Height of the ground under a point, null where there is none. */
  groundAt(point: Vec3): number | null;
  /** A place given on the surface of a platform, raised onto the hill or slope that is there. */
  onGround(point: Vec3): Vec3;
  /** The centre of a body, raised only when a hill would swallow it. */
  aboveGround(centre: Vec3): Vec3;
  /** Where the thing really stands. */
  placeOf(prop: Prop): Vec3;
  /** The least and the most the ground rises above the platform in an area around a point. */
  risesIn(area: Area, y: number): [least: number, most: number];
}

const lands = new WeakMap<SceneDescription, Land>();

export function getLand(scene: SceneDescription): Land {
  let land = lands.get(scene);
  if (!land) lands.set(scene, (land = shapeLand(scene)));
  return land;
}

/** A point given on the surface of a platform, raised onto the hill or slope that is there: for things of the game itself. */
export const onGround = (scene: SceneDescription, point: Vec3): Vec3 => getLand(scene).onGround(point);

function shapeLand(scene: SceneDescription): Land {
  const { hills = [], slopes: slopeDefs = [], props = [] } = scene;
  const reliefs = scene.platforms.flatMap((platform) => {
    const own = hills.filter(({ position }) => platformUnder(scene, position) === platform);
    if (own.length === 0) return [];
    const footprints = props
      .filter(({ position }) => platformUnder(scene, position) === platform)
      .flatMap((prop) => footprintOf(prop, surfaceOf(platform)) ?? []);
    return [shapeRelief(platform, own, footprints)];
  });
  const slopes = slopeDefs.flatMap((def) => {
    const platform = platformUnder(scene, def.from);
    return platform ? [shapeSlope(def, platform)] : [];
  });

  const riseOver = (platform: Platform, x: number, z: number) => {
    let rise = 0;
    for (const relief of reliefs) if (relief.platform === platform) rise = relief.riseAt(x, z);
    for (const slope of slopes) if (slope.platform === platform) rise = Math.max(rise, riseOnSlope(slope, x, z));
    return rise;
  };
  const riseUnder = (point: Vec3) => {
    if (land.isFlat) return 0;
    const platform = platformUnder(scene, point);
    return platform ? riseOver(platform, point[0], point[2]) : 0;
  };

  const land: Land = {
    isFlat: reliefs.length === 0 && slopes.length === 0,
    reliefs,
    slopes,
    groundAt(point) {
      const platform = platformUnder(scene, point);
      return platform ? surfaceOf(platform) + (land.isFlat ? 0 : riseOver(platform, point[0], point[2])) : null;
    },
    onGround: (point) => [point[0], point[1] + riseUnder(point), point[2]],
    aboveGround(centre) {
      if (riseUnder(centre) === 0) return centre;
      return [centre[0], Math.max(centre[1], land.groundAt(centre)! + HERO_CENTRE_ABOVE_GROUND), centre[2]];
    },
    placeOf(prop) {
      const [x, y, z] = prop.position;
      if (land.isFlat) return prop.position;
      const platform = platformUnder(scene, prop.position);
      const footprint = platform && footprintOf(prop, surfaceOf(platform));
      return [x, y + riseUnder(footprint ? [footprint.x, y, footprint.z] : prop.position), z];
    },
    risesIn: ({ x, z, halfX, halfZ }, y) => {
      if (land.isFlat) return [0, 0];
      const columns = Math.max(2, Math.ceil(halfX / 0.2));
      const rows = Math.max(2, Math.ceil(halfZ / 0.2));
      let [least, most] = [Infinity, 0];
      for (let column = 0; column <= columns; column += 1) {
        for (let row = 0; row <= rows; row += 1) {
          const rise = riseUnder([x + halfX * ((column / columns) * 2 - 1), y, z + halfZ * ((row / rows) * 2 - 1)]);
          least = Math.min(least, rise);
          most = Math.max(most, rise);
        }
      }
      return [least, most];
    },
  };
  return land;
}

/** The ground a thing stands on with its bodies; null when it touches none. */
export function footprintOf({ position, solids = [] }: Prop, surface: number): Area | null {
  const low = solids.filter((solid) => position[1] + solid.position[1] - solid.size[1] / 2 < surface + TOUCHES_GROUND_BELOW);
  if (low.length === 0) return null;
  return around(
    low.map((solid) => ({
      x: position[0] + solid.position[0],
      z: position[2] + solid.position[2],
      halfX: solid.size[0] / 2,
      halfZ: solid.size[2] / 2,
    }))
  );
}

function shapeRelief(platform: Platform, hills: Hill[], footprints: Area[]): Relief {
  const hillAreas = hills.map(({ position, size }) => ({ x: position[0], z: position[2], halfX: size[0] / 2, halfZ: size[2] / 2 }));
  const wildRiseAt = (x: number, z: number) => {
    let cubes = 0;
    let only = 0;
    for (const hill of hills) {
      const rise = riseOfHill(hill, x, z);
      if (rise === 0) continue;
      only = cubes === 0 ? rise : 0;
      cubes += rise ** 3;
    }
    // Hills that overlap melt together: higher than each of them, lower than one on top of the other
    return only || Math.cbrt(cubes);
  };

  const pads = footprints
    .map((footprint) => ({ place: widened(footprint, PAD_ROOM), level: wildRiseAt(footprint.x, footprint.z) }))
    .filter(({ place }) => hillAreas.some((hill) => overlaps(widened(place, PAD_MARGIN), hill)));
  const top: Area = { x: platform.position[0], z: platform.position[2], halfX: platform.size[0] / 2, halfZ: platform.size[2] / 2 };

  const riseAt = (x: number, z: number) => {
    const wild = wildRiseAt(x, z);
    let weights = 0;
    let levels = 0;
    for (const { place, level } of pads) {
      const distance = Math.hypot(Math.max(0, Math.abs(x - place.x) - place.halfX), Math.max(0, Math.abs(z - place.z) - place.halfZ));
      if (distance >= PAD_MARGIN) continue;
      const share = Math.min(1 - 1e-6, 1 - smooth(distance / PAD_MARGIN));
      weights += share / (1 - share);
      levels += (level * share) / (1 - share);
    }
    if (weights === 0) return wild;
    const toEdge = Math.min(top.halfX - Math.abs(x - top.x), top.halfZ - Math.abs(z - top.z));
    return wild + ((wild + levels) / (1 + weights) - wild) * smooth(toEdge / EDGE_MARGIN);
  };
  return { platform, area: within(around([...hillAreas, ...pads.map(({ place }) => widened(place, PAD_MARGIN))]), top), riseAt, wildRiseAt };
}

/** Round at the top and flowing out of the platform without an edge. */
function riseOfHill({ position, size }: Hill, x: number, z: number) {
  const fromMiddle = Math.hypot((x - position[0]) / (size[0] / 2), (z - position[2]) / (size[2] / 2));
  return size[1] * (1 - smooth(fromMiddle));
}

function shapeSlope(def: Slope, platform: Platform): SlopeShape {
  const { from, to, width } = def;
  const axis = Math.abs(to[0] - from[0]) > Math.abs(to[2] - from[2]) ? 'x' : 'z';
  const way = axis === 'x' ? to[0] - from[0] : to[2] - from[2];
  const length = Math.abs(way);
  const height = to[1] - surfaceOf(platform) - SLOPE_LIP * 2;
  const bend = Math.min(1.2, length / 4);
  const steepness = height / (length - bend);
  const riseAlong = (along: number) => {
    const left = length - along;
    if (along <= 0) return SLOPE_LIP;
    if (left <= 0) return SLOPE_LIP + height;
    if (along < bend) return SLOPE_LIP + (steepness * along ** 2) / (2 * bend);
    if (left < bend) return SLOPE_LIP + height - (steepness * left ** 2) / (2 * bend);
    return SLOPE_LIP + steepness * (along - bend / 2);
  };
  const [halfLength, halfWidth] = [length / 2, width / 2];
  return {
    def,
    platform,
    axis,
    direction: way < 0 ? -1 : 1,
    length,
    area: {
      x: axis === 'x' ? from[0] + way / 2 : from[0],
      z: axis === 'z' ? from[2] + way / 2 : from[2],
      halfX: axis === 'x' ? halfLength : halfWidth,
      halfZ: axis === 'z' ? halfLength : halfWidth,
    },
    steepness,
    riseAlong,
  };
}

function riseOnSlope({ def: { from }, area, axis, direction, riseAlong }: SlopeShape, x: number, z: number) {
  if (Math.abs(x - area.x) > area.halfX || Math.abs(z - area.z) > area.halfZ) return 0;
  return riseAlong((axis === 'x' ? x - from[0] : z - from[2]) * direction);
}

function smooth(share: number) {
  const t = Math.min(1, Math.max(0, share));
  return t * t * (3 - 2 * t);
}

const widened = ({ x, z, halfX, halfZ }: Area, by: number): Area => ({ x, z, halfX: halfX + by, halfZ: halfZ + by });

const overlaps = (a: Area, b: Area) => Math.abs(a.x - b.x) < a.halfX + b.halfX && Math.abs(a.z - b.z) < a.halfZ + b.halfZ;

const fromSides = (x0: number, x1: number, z0: number, z1: number): Area => ({
  x: (x0 + x1) / 2,
  z: (z0 + z1) / 2,
  halfX: (x1 - x0) / 2,
  halfZ: (z1 - z0) / 2,
});

const around = (areas: Area[]) =>
  fromSides(
    Math.min(...areas.map(({ x, halfX }) => x - halfX)),
    Math.max(...areas.map(({ x, halfX }) => x + halfX)),
    Math.min(...areas.map(({ z, halfZ }) => z - halfZ)),
    Math.max(...areas.map(({ z, halfZ }) => z + halfZ))
  );

const within = (area: Area, limits: Area) =>
  fromSides(
    Math.max(area.x - area.halfX, limits.x - limits.halfX),
    Math.min(area.x + area.halfX, limits.x + limits.halfX),
    Math.max(area.z - area.halfZ, limits.z - limits.halfZ),
    Math.min(area.z + area.halfZ, limits.z + limits.halfZ)
  );
