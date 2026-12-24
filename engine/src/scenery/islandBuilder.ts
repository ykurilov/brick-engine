import type { BlockBuilder, Vec3 } from './blockBuilder';
import { WATER_LEVEL } from './atmosphere';
import { crag, grassFringe, stone } from './crag';
import { bush, flower, grassTuft, tree } from './greenery';
import { createSeededRandom, type SeededRandom } from './seededRandom';
import type { Footprint, Island } from './worldLayout';

const GRASS = ['#68b234', '#72ba3a', '#5da62e'] as const;
const DIRT = ['#a8744a', '#9a6640', '#b48056'] as const;
const ROCK = ['#8d8d92', '#7d7e85', '#9b9a9c'] as const;
const SAND = '#f0d293';

/** A sheet of falling water: from the brink straight down to the sea. */
export interface WaterfallSpot {
  x: number;
  z: number;
  /** Where the stream starts on the grass, measured back from the brink. */
  streamLength: number;
  top: number;
  width: number;
  /** Direction the water leaves the cliff. */
  out: [number, number];
}

export interface BuiltIsland {
  /** Solid parts at sea level, for the shallows and the foam around them. */
  shores: Footprint[];
  waterfalls: WaterfallSpot[];
}

interface Terrace extends Footprint {
  top: number;
}

export function buildIsland(b: BlockBuilder, island: Island): BuiltIsland {
  const random = createSeededRandom(island.seed);
  switch (island.kind) {
    case 'pillar':
      return buildPillar(b, island, random);
    case 'horizon':
      return buildHorizonMesa(b, island, random);
    case 'islet':
      return buildIslet(b, island, random);
    case 'castle':
      return buildCastleHill(b, island, random);
    default:
      return buildMesa(b, island, random);
  }
}

function buildMesa(b: BlockBuilder, island: Island, random: SeededRandom): BuiltIsland {
  const { x, z, halfX, halfZ, top, toCourse } = island;
  const main: Terrace = { x, z, halfX: halfX * 0.72, halfZ: halfZ * 0.72, top };
  const terraces: Terrace[] = [main];
  const steps = random.int(3, 4);
  for (let i = 0; i < steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2 + random.range(-0.4, 0.4);
    const size = random.range(0.34, 0.5);
    const terrace = {
      x: x + Math.cos(angle) * halfX * (1 - size),
      z: z + Math.sin(angle) * halfZ * (1 - size),
      halfX: halfX * size,
      halfZ: halfZ * size,
      top: Math.max(WATER_LEVEL + 1.6, top - 1.6 - i * 2.1 - random.range(0, 1.4)),
    };
    // Lower steps on the waterfall side would hide the water
    const facing = (terrace.x - x) * toCourse[0] + (terrace.z - z) * toCourse[1];
    if (island.waterfall && facing > 0.5) continue;
    terraces.push(terrace);
  }
  terraces.forEach((terrace) => cliff(b, terrace, random));
  const waterfalls = island.waterfall ? [waterfallOn(main, toCourse, random)] : [];

  const trees = random.int(2, 3);
  for (let i = 0; i < trees; i += 1) {
    const spot = freeSpot(main, waterfalls, random, 1.9);
    if (spot) tree(b.plants, [spot[0], main.top, spot[1]], random.range(0.95, 1.4), random);
  }
  terraces.slice(1).forEach((terrace) => {
    if (random.chance(0.6)) {
      tree(b.plants, [terrace.x, terrace.top, terrace.z], random.range(0.7, 1), random);
    } else {
      bush(b.plants, [terrace.x, terrace.top, terrace.z], random.range(0.8, 1.2), random);
    }
  });
  terraces.forEach((terrace) => meadow(b, terrace, waterfalls, random));
  const shores = terraces.map((t) => ({ x: t.x, z: t.z, halfX: t.halfX + 0.5, halfZ: t.halfZ + 0.5 }));
  shores.push(...beach(b, island, random));
  return { shores, waterfalls };
}

function buildIslet(b: BlockBuilder, island: Island, random: SeededRandom): BuiltIsland {
  const { x, z, halfX, halfZ, top } = island;
  const main: Terrace = { x, z, halfX: halfX * 0.62, halfZ: halfZ * 0.62, top };
  const low: Terrace = {
    x: x + halfX * random.range(-0.4, 0.4),
    z: z + halfZ * 0.42 * random.pick([-1, 1]),
    halfX: halfX * 0.46,
    halfZ: halfZ * 0.4,
    top: top - 0.8,
  };
  const sand: Footprint = { x, z, halfX: halfX * 0.98, halfZ: halfZ * 0.98 };
  sandbank(b, sand, 0.42);
  sandbank(b, { x: low.x, z: low.z, halfX: low.halfX + 1.2, halfZ: low.halfZ + 1.1 }, 0.3);
  cliff(b, main, random);
  cliff(b, low, random);
  // Islets sit close to the course: their trees stay below the height where the hero respawns
  const headroom = -9.6 - top;
  if (headroom > 1.6) tree(b.plants, [main.x, top, main.z], Math.min(0.62, headroom / 5.2), random);
  bush(b.plants, [low.x, low.top, low.z], 0.6, random);
  meadow(b, main, [], random);
  boulder(b, [x - halfX * 0.8, WATER_LEVEL + 0.4, z + halfZ * 0.7], random.range(0.7, 1.1), random);
  return { shores: [sand, { ...low, halfX: low.halfX + 1.2, halfZ: low.halfZ + 1.1 }], waterfalls: [] };
}

/** The rock under a checkpoint. It never gets wider than the platform, so a falling hero passes beside it. */
function buildPillar(b: BlockBuilder, island: Island, random: SeededRandom): BuiltIsland {
  const { x, z, halfX, halfZ, top } = island;
  const bottom = WATER_LEVEL - 1.2;
  const middle = bottom + (top - bottom) * 0.55;
  const earth = { x, z, halfX, halfZ, rock: ROCK, earth: DIRT, reach: -0.15 };
  crag(b, { ...earth, bottom: middle, rockTop: middle, top: top - 0.1 }, random);
  crag(b, { ...earth, halfX: halfX - 0.55, halfZ: halfZ - 0.55, bottom, rockTop: middle, top: middle }, random);
  const shore = { x, z, halfX: halfX - 0.6, halfZ: halfZ - 0.6 };
  sandbank(b, { x, z, halfX: halfX + 1.3, halfZ: halfZ + 1.1 }, 0.3);
  for (let i = 0; i < 5; i += 1) {
    const angle = random.range(0, Math.PI * 2);
    boulder(
      b,
      [x + Math.cos(angle) * (halfX + 0.4), WATER_LEVEL + 0.4, z + Math.sin(angle) * (halfZ + 0.4)],
      random.range(0.7, 1.4),
      random
    );
  }
  return { shores: [{ ...shore, halfX: halfX + 1.3, halfZ: halfZ + 1.1 }], waterfalls: [] };
}

function buildHorizonMesa(b: BlockBuilder, island: Island, random: SeededRandom): BuiltIsland {
  const { x, z, halfX, halfZ, top } = island;
  const parts: Terrace[] = [
    { x, z, halfX: halfX * 0.6, halfZ, top },
    { x: x + halfX * 0.6, z: z + halfZ * 0.2, halfX: halfX * 0.45, halfZ: halfZ * 0.7, top: top - halfX * 0.35 },
    { x: x - halfX * 0.65, z, halfX: halfX * 0.4, halfZ: halfZ * 0.6, top: top - halfX * 0.6 },
  ];
  for (const part of parts) {
    if (part.top < WATER_LEVEL + 1.5) continue;
    const { top: _, ...sides } = part;
    crag(b, { ...sides, bottom: WATER_LEVEL - 2, rockTop: WATER_LEVEL + (part.top - WATER_LEVEL) * 0.35, top: part.top, rock: ROCK, earth: DIRT, reach: 0, grain: 4.5 }, random);
    const grass = random.pick(GRASS);
    b.box([part.x, part.top + 0.6, part.z], [part.halfX * 2 + 1.4, 2.6, part.halfZ * 2 + 1.4], {
      color: grass,
      material: 'turf',
      bevel: 0.9,
      shade: [0.8, 1],
    });
    grassFringe(b, [part.x, part.top, part.z], part.halfX + 0.75, part.halfZ + 0.75, grass, 4, random);
    if (random.chance(0.7)) {
      tree(b.plants, [part.x + random.range(-0.4, 0.4) * part.halfX, part.top + 1.8, part.z], random.range(1.8, 2.8), random);
    }
  }
  return { shores: [], waterfalls: [] };
}

function buildCastleHill(b: BlockBuilder, island: Island, random: SeededRandom): BuiltIsland {
  const { x, z, halfX, halfZ, top, toCourse } = island;
  const right: [number, number] = [-toCourse[1], toCourse[0]];
  const offset = (sideways: number, front: number): [number, number] => [
    x + right[0] * sideways + toCourse[0] * front,
    z + right[1] * sideways + toCourse[1] * front,
  ];
  const along = (sideways: number, front: number) => ({
    halfX: Math.abs(right[0]) * sideways + Math.abs(toCourse[0]) * front,
    halfZ: Math.abs(right[1]) * sideways + Math.abs(toCourse[1]) * front,
  });
  const terrace = (sideways: number, front: number, wide: number, deep: number, drop: number): Terrace => {
    const [tx, tz] = offset(sideways, front);
    return { x: tx, z: tz, ...along(wide, deep), top: top - drop };
  };
  const main = terrace(0, -1, halfX * 0.92, halfZ * 0.86, 0);
  const terraces = [
    main,
    terrace(-halfX * 0.98, 4, 5.2, 6.5, 3.4),
    terrace(halfX * 1.02, 3, 5, 7, 4.6),
    terrace(-halfX * 1.25, -5, 4.2, 5, 7.2),
    terrace(halfX * 1.3, -6, 4, 5, 8.2),
  ];
  terraces.forEach((t) => cliff(b, t, random));

  const waterfalls: WaterfallSpot[] = [-1, 1].map((s) => {
    const [wx, wz] = offset(s * halfX * 0.62, halfZ * 0.86 - 1);
    return { x: wx, z: wz, streamLength: 5, top, width: 2.8, out: toCourse };
  });

  const [cx, cz] = offset(0, -3);
  b.setFrame(cx, top, cz, Math.atan2(toCourse[0], toCourse[1]));
  castle(b);
  b.setFrame(0, 0, 0);

  for (const [s, f] of [[-12, 6.5], [12.2, 6], [-12.6, -8], [12.5, -8.5]] as const) {
    const [tx, tz] = offset(s, f);
    tree(b.plants, [tx, top, tz], random.range(1, 1.35), random);
  }
  terraces.slice(1).forEach((t) => {
    tree(b.plants, [t.x + random.range(-1, 1), t.top, t.z + random.range(-2, 2)], random.range(0.9, 1.3), random);
    meadow(b, t, [], random);
  });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i += 1) {
      const [bx, bz] = offset(s * (3.4 + i * 1.5), halfZ * 0.86 - 2);
      bush(b.plants, [bx, top, bz], random.range(0.7, 1), random);
    }
  }
  const shores = terraces.map((t) => ({ x: t.x, z: t.z, halfX: t.halfX + 0.5, halfZ: t.halfZ + 0.5 }));
  return { shores, waterfalls };
}

/** Local space: the gate looks towards +Z, the ground is y = 0. */
function castle(b: BlockBuilder) {
  const STONE = '#b9bcc6';
  const STONE_DARK = '#9a9eab';
  const wall = (center: Vec3, size: Vec3) => {
    b.box(center, size, { material: 'stone', color: STONE, bevel: 0.14, shade: [0.82, 1.02] });
    const topY = center[1] + size[1] / 2;
    const alongX = size[0] > size[2];
    const length = alongX ? size[0] : size[2];
    const count = Math.max(2, Math.round(length / 1.7));
    for (let i = 0; i < count; i += 1) {
      const shift = ((i + 0.5) / count - 0.5) * length;
      b.box(
        [center[0] + (alongX ? shift : 0), topY + 0.42, center[2] + (alongX ? 0 : shift)],
        alongX ? [0.95, 0.95, size[2] + 0.24] : [size[0] + 0.24, 0.95, 0.95],
        { material: 'stone', color: STONE, bevel: 0.1, shade: [0.95, 1.06] }
      );
    }
  };
  const tower = (x: number, z: number, radius: number, height: number, roof?: string) => {
    b.tube([x, height / 2, z], radius * 1.06, height, {
      material: 'stone', color: STONE,
      topRadius: radius * 0.95,
      segments: 18,
      shade: [0.8, 1.02],
    });
    b.tube([x, height + 0.4, z], radius * 1.0, 1.1, {
      material: 'stone', color: STONE_DARK,
      topRadius: radius * 1.24,
      segments: 18,
      shade: [0.85, 1.05],
    });
    if (roof) {
      b.tube([x, height + 2.9, z], radius * 1.32, 4, { material: 'tiles', color: roof, topRadius: 0.08, segments: 18, shade: [0.85, 1.1] });
    } else {
      for (let i = 0; i < 9; i += 1) {
        const angle = (i / 9) * Math.PI * 2;
        b.box(
          [x + Math.sin(angle) * radius * 1.08, height + 1.35, z + Math.cos(angle) * radius * 1.08],
          [radius * 0.46, 0.95, 0.42],
          { material: 'stone', color: STONE, bevel: 0.08, yaw: angle }
        );
      }
    }
    for (const [angle, y] of [[0, 0.72], [0.9, 0.48], [-0.9, 0.55]] as const) {
      b.box(
        [x + Math.sin(angle) * radius * 0.96, height * y, z + Math.cos(angle) * radius * 0.96],
        [radius * 0.32, 1.25, 0.3],
        { color: '#3a3f55', bevel: 0.12, yaw: angle, glow: '#ffa22e' }
      );
    }
  };

  wall([0, 3.6, 3], [15, 7.2, 1.8]);
  wall([-7.4, 3.2, -2.5], [1.7, 6.4, 11]);
  wall([7.4, 3.2, -2.5], [1.7, 6.4, 11]);
  wall([0, 3.2, -7.8], [15, 6.4, 1.7]);
  // Keep in the yard, taller than the walls
  b.box([0, 5.6, -3.2], [7, 11.2, 5.4], { material: 'stone', color: STONE, bevel: 0.2, shade: [0.8, 1.02] });
  wall([0, 11.3, -0.6], [7.4, 0.9, 0.7]);
  tower(-7.4, 3, 2.1, 11.5);
  tower(7.4, 3, 2.1, 13.4);
  tower(-7.4, -7.8, 1.7, 9.4, '#e5484d');
  tower(7.4, -7.8, 1.7, 10.2, '#e5484d');
  tower(0, -4.4, 1.9, 15.6, '#e5484d');

  // Gate house
  b.box([0, 4, 3.8], [5.6, 8, 1.6], { material: 'stone', color: STONE_DARK, bevel: 0.16, shade: [0.85, 1.04] });
  b.tube([0, 1.75, 4.45], 1.62, 3.5, { material: 'planks', color: '#7a4a28', segments: 20, bevel: 1.2, shade: [0.75, 1] });
  for (const s of [-1, 1]) {
    b.box([s * 1.95, 1.8, 4.7], [0.6, 3.6, 0.6], { material: 'stone', color: STONE, bevel: 0.1 });
    b.box([s * 4.6, 5.2, 3.98], [1.3, 2.9, 0.12], { color: '#e5484d', bevel: 0.05 });
    b.box([s * 4.6, 5.2, 4.06], [0.5, 0.5, 0.08], { color: '#ffd23e', bevel: 0.03, yaw: 0 });
  }
  b.box([0, 3.75, 4.75], [4.5, 0.6, 0.7], { material: 'stone', color: STONE, bevel: 0.12 });
  for (const [x, y, z] of CASTLE_FLAGPOLES) {
    b.tube([x, y + 1.1, z], 0.09, 4, { material: 'wood', color: '#8a5a34', segments: 8 });
    b.box([x, y + 3.15, z], [0.26, 0.26, 0.26], { color: '#ffd23e', bevel: 0.08 });
  }
}

/** Places on the castle where flags fly, in the same local space as `castle`. */
export const CASTLE_FLAGPOLES: Vec3[] = [
  [-7.4, 13, 3],
  [7.4, 14.9, 3],
  [0, 20.3, -4.4],
];

/** Rock below, earth in the middle, on top a cap of grass that hangs over the edge. */
function cliff(b: BlockBuilder, t: Terrace, random: SeededRandom) {
  const bottom = WATER_LEVEL - 1.2;
  const height = t.top - 0.9 - bottom;
  const rockTop = bottom + height * random.range(0.34, 0.48);
  crag(b, { x: t.x, z: t.z, halfX: t.halfX, halfZ: t.halfZ, bottom, rockTop, top: t.top - 0.6, rock: ROCK, earth: DIRT }, random);
  const grass = random.pick(GRASS);
  b.box([t.x, t.top - 0.55, t.z], [t.halfX * 2 + 0.75, 1.1, t.halfZ * 2 + 0.75], {
    color: grass,
    material: 'turf',
    bevel: 0.36,
    shade: [0.78, 1],
  });
  grassFringe(b, [t.x, t.top - 0.6, t.z], t.halfX + 0.39, t.halfZ + 0.39, grass, 1, random);
}

function waterfallOn(t: Terrace, out: [number, number], random: SeededRandom): WaterfallSpot {
  const reach = out[0] !== 0 ? t.halfX : t.halfZ;
  const across = (out[0] !== 0 ? t.halfZ : t.halfX) * random.range(-0.25, 0.25);
  return {
    x: t.x + out[0] * reach + Math.abs(out[1]) * across,
    z: t.z + out[1] * reach + Math.abs(out[0]) * across,
    streamLength: reach * 1.5,
    top: t.top,
    width: random.range(2.6, 3.6),
    out,
  };
}

function isInStream(x: number, z: number, falls: WaterfallSpot[], margin: number) {
  return falls.some((f) => {
    const along = (x - f.x) * f.out[0] + (z - f.z) * f.out[1];
    const across = Math.abs((x - f.x) * f.out[1] - (z - f.z) * f.out[0]);
    return across < f.width / 2 + margin && along > -f.streamLength - margin;
  });
}

function freeSpot(t: Terrace, falls: WaterfallSpot[], random: SeededRandom, margin: number): [number, number] | null {
  for (let i = 0; i < 12; i += 1) {
    const x = t.x + random.range(-1, 1) * Math.max(0, t.halfX - 1.3);
    const z = t.z + random.range(-1, 1) * Math.max(0, t.halfZ - 1.3);
    if (!isInStream(x, z, falls, margin)) return [x, z];
  }
  return null;
}

function meadow(b: BlockBuilder, t: Terrace, falls: WaterfallSpot[], random: SeededRandom) {
  const count = Math.round(t.halfX * t.halfZ * 0.32) + 2;
  for (let i = 0; i < count; i += 1) {
    const spot = freeSpot(t, falls, random, 0.5);
    if (!spot) continue;
    const [x, z] = spot;
    if (random.chance(0.4)) flower(b.plants, [x, t.top, z], random.range(0.8, 1.3), random);
    else if (random.chance(0.75)) grassTuft(b.plants, [x, t.top, z], random.range(0.8, 1.5), random);
    else boulder(b, [x, t.top + 0.1, z], random.range(0.4, 0.8), random);
  }
}

function sandbank(b: BlockBuilder, area: Footprint, rise: number) {
  b.box(
    [area.x, WATER_LEVEL + rise / 2 - 0.4, area.z],
    [area.halfX * 2, rise + 0.8, area.halfZ * 2],
    { color: SAND, bevel: 0.36, shade: [0.86, 1] }
  );
}

function beach(b: BlockBuilder, island: Island, random: SeededRandom): Footprint[] {
  const shores: Footprint[] = [];
  for (let i = 0; i < 2; i += 1) {
    const side = random.pick([-1, 1]);
    const onX = random.chance(0.5);
    const area = {
      x: island.x + (onX ? side * island.halfX * 0.85 : random.range(-0.3, 0.3) * island.halfX),
      z: island.z + (onX ? random.range(-0.3, 0.3) * island.halfZ : side * island.halfZ * 0.85),
      halfX: random.range(2.2, 3.6),
      halfZ: random.range(2.2, 3.6),
    };
    sandbank(b, area, 0.34 + i * 0.09);
    boulder(b, [area.x + 1.2, WATER_LEVEL + 0.7, area.z - 0.8], random.range(0.6, 1), random);
    bush(b.plants, [area.x - 0.8, WATER_LEVEL + 0.4, area.z + 0.6], random.range(0.5, 0.75), random);
    shores.push(area);
  }
  return shores;
}

export function boulder(b: BlockBuilder, center: Vec3, size: number, random: SeededRandom) {
  stone(b, center, [size * 1.5, size * 1.1, size * 1.3], random.pick(ROCK), random);
}
