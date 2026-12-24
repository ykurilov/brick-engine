import type { Vec3 } from '../scenery/blockBuilder';
import type { Prop } from '../scene/sceneDescription';
import { PAINT, spread } from './parts';
import { tone, within, Workshop, type Turn } from './workshop';

export interface BridgeOptions {
  turn?: Turn;
  planks?: string;
  rails?: string;
  /** Along Z, 4 to 24. Both ends lie 0.7 on the banks. */
  length?: number;
  /** 2 to 6. */
  width?: number;
}

/** An arched wooden bridge along Z. `position` is its middle at the height of the banks. */
export function bridge(position: Vec3, options: BridgeOptions = {}): Prop {
  const { turn, planks = '#c98a4b', rails = '#8a4b2a' } = options;
  const length = within(options.length ?? 8, 4, 24);
  const width = within(options.width ?? 3, 2, 6);
  const w = new Workshop(turn);
  const rise = Math.min(1.5, length * 0.12);
  const top = (z: number) => 0.2 + rise * Math.cos((z / length) * Math.PI) ** 1.2;
  const count = Math.round(length / 0.5);
  const plank = length / count;

  for (let i = 0; i < count; i += 1) {
    const z = (i + 0.5) * plank - length / 2;
    const y = top(z);
    const thick = Math.min(0.34, y);
    w.box([0, y - thick / 2, z], [width, thick, plank - 0.008], tone(planks, [1, 0.92, 1.05][i % 3]), { material: 'wood', bevel: 0.04, solid: true });
  }
  const spans = Math.max(2, Math.round(length / 1.6));
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - 0.06);
    for (let i = 0; i <= spans; i += 1) {
      const z = (i / spans - 0.5) * (length - 0.4);
      const foot = Math.max(0, top(z) - 0.5);
      const head = top(z) + (i === 0 || i === spans ? 1.15 : 1);
      w.box([x, (foot + head) / 2, z], [0.22, head - foot, 0.22], rails, { material: 'wood', bevel: 0.04, solid: 'thin' });
      w.box([x, head + 0.04, z], [0.3, 0.12, 0.3], tone(rails, 1.2), { material: 'wood', bevel: 0.04 });
      if (i === spans) continue;
      const next = ((i + 1) / spans - 0.5) * (length - 0.4);
      const run = next - z;
      const climb = top(next) - top(z);
      const middle = (top(z) + top(next)) / 2;
      const tilt: Vec3 = [-Math.atan2(climb, run), 0, 0];
      const long = Math.hypot(run, climb);
      w.slanted([x, middle + 0.9, (z + next) / 2], [0.15, 0.14, long], tilt, tone(rails, 1.12), { material: 'wood', solid: 'thin' });
      w.slanted([x, middle + 0.5, (z + next) / 2], [0.09, 0.11, long], tilt, rails, { material: 'wood', solid: 'thin' });
      // The beam under the edge of the planks
      const [from, to] = [top(z) - 0.42, top(next) - 0.42];
      if (Math.min(from, to) < 0.2) continue;
      w.slanted([side * (width / 2 - 0.3), (from + to) / 2, (z + next) / 2], [0.24, 0.3, Math.hypot(run, to - from) + 0.08], [-Math.atan2(to - from, run), 0, 0], tone(rails, 0.85), { material: 'wood' });
    }
  }
  return w.prop(position);
}

export interface RowboatOptions {
  turn?: Turn;
  hull?: string;
  /** The stripe along the edge. */
  stripe?: string;
}

/** An open boat with two oars, its bow towards the front. On the sea put it at y = -13.2. */
export function rowboat(position: Vec3, { turn, hull = '#3f9fd8', stripe = PAINT.white }: RowboatOptions = {}): Prop {
  const w = new Workshop(turn);
  const [wide, back] = [0.92, -1.75];
  const dark = tone(hull, 0.72);
  w.box([0, 0.13, -0.35], [1.3, 0.26, 2.7], dark, { material: 'wood', bevel: 0.05, solid: true });
  w.box([0, 0.27, -0.35], [1.44, 0.06, 2.7], PAINT.wood, { material: 'wood', bevel: 0.02 });
  w.hull(
    [-1, 1].flatMap((side): Vec3[] => [
      [side * 0.65, 0.01, 0.9],
      [side * 0.8, 0.29, 0.9],
      [side * 0.45, 0.01, 1.5],
      [side * 0.56, 0.29, 1.62],
      [side * 0.02, 0.01, 1.8],
      [side * 0.02, 0.29, 2.06],
    ]),
    dark,
    undefined,
    'wood'
  );
  w.solid([0, 0.15, 1.15], [0.86, 0.28, 0.6]);
  w.solid([0, 0.15, 1.55], [0.3, 0.28, 0.3]);

  /** A board of the side from one point of the plan to another. */
  const board = (from: [number, number], to: [number, number], y: number, height: number, thick: number, color: string) => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    w.box([(from[0] + to[0]) / 2, y, (from[1] + to[1]) / 2], [thick, height, Math.hypot(dx, dz) + 0.05], color, { material: 'wood', yaw: Math.atan2(dx, dz), bevel: 0.03 });
  };
  for (const side of [-1, 1]) {
    w.box([side * (wide - 0.13), 0.38, -0.4], [0.14, 0.5, 2.7], tone(hull, 0.9), { material: 'wood', bevel: 0.04 });
    w.box([side * wide, 0.64, -0.4], [0.14, 0.32, 2.72], hull, { material: 'wood', bevel: 0.04 });
    w.box([side * wide, 0.83, -0.4], [0.24, 0.1, 2.74], stripe, { material: 'wood', bevel: 0.03 });
    w.solid([side * (wide - 0.05), 0.5, -0.4], [0.2, 0.76, 2.7]);
    const shoulder: [number, number] = [side * wide, 0.93];
    const cheek: [number, number] = [side * 0.62, 1.68];
    const stem: [number, number] = [0, 2.16];
    for (const [from, to] of [[shoulder, cheek], [cheek, stem]]) {
      const low = ([x, z]: [number, number]): [number, number] => [x * 0.86, 0.9 + (z - 0.9) * 0.9];
      board(low(from), low(to), 0.38, 0.49, 0.14, tone(hull, 0.9));
      board(from, to, 0.645, 0.32, 0.14, hull);
      board(from, to, 0.834, 0.1, 0.24, stripe);
      for (const part of [0.25, 0.75]) {
        const at = (axis: 0 | 1) => from[axis] + (to[axis] - from[axis]) * part;
        w.solid([at(0) * 0.96, 0.5, at(1) * 0.98], [0.2, 0.74, 0.3]);
      }
    }
    w.rod([side * 0.98, 0.93, -0.2], 0.05, 3, PAINT.wood, [Math.PI / 2 + 0.07, 0, 0], 8, 'wood');
    w.slanted([side * 0.98, 0.81, -1.75], [0.24, 0.06, 0.62], [0.07, 0, 0], PAINT.wood, { material: 'wood' });
    w.box([side * 0.98, 0.93, 0.1], [0.2, 0.14, 0.1], PAINT.iron, { bevel: 0.03 });
  }
  w.box([0, 0.5, back], [1.7, 0.72, 0.16], tone(hull, 0.95), { material: 'wood', bevel: 0.04, solid: true });
  w.box([0, 0.87, back], [1.96, 0.1, 0.26], stripe, { material: 'wood', bevel: 0.03 });
  w.box([0, 0.6, 2.16], [0.2, 1, 0.22], stripe, { material: 'wood', bevel: 0.05, solid: 'thin' });
  for (const z of [-1.05, 0.25]) w.box([0, 0.58, z], [1.74, 0.11, 0.46], PAINT.wood, { material: 'wood', bevel: 0.03, solid: true });
  return w.prop(position);
}

export interface SailboatOptions {
  turn?: Turn;
  hull?: string;
  sail?: string;
  /** Stripes of the sail, the flag and the edge of the hull. */
  accent?: string;
}

/** A boat with a cabin and two sails, its bow towards the front. On the sea put it at y = -13.6. */
export function sailboat(position: Vec3, options: SailboatOptions = {}): Prop {
  const { turn, hull = '#fbf6ea', sail = '#ffffff', accent = '#e5484d' } = options;
  const w = new Workshop(turn);
  /** The outline of the hull: `wide` at the shoulders, the bow at `bow`. */
  const outline = (y: number, wide: number, back: number, bow: number): Vec3[] => [
    [-wide * 0.86, y, back],
    [wide * 0.86, y, back],
    [-wide, y, back + 1.4],
    [wide, y, back + 1.4],
    [-wide * 0.94, y, bow - 2.2],
    [wide * 0.94, y, bow - 2.2],
    [-wide * 0.6, y, bow - 1],
    [wide * 0.6, y, bow - 1],
    [0, y, bow],
  ];
  const slab = (y0: number, wide0: number, bow0: number, y1: number, wide1: number, bow1: number, color: string) =>
    w.hull([...outline(y0, wide0, -2.9 - (y0 > 0.4 ? 0.1 : 0), bow0), ...outline(y1, wide1, -3, bow1)], color, undefined, 'wood');
  slab(0, 0.7, 2.4, 0.5, 1.12, 2.95, tone(accent, 0.8));
  slab(0.5, 1.13, 2.96, 1.05, 1.36, 3.35, hull);
  slab(1.05, 1.42, 3.45, 1.2, 1.42, 3.45, accent);
  slab(1.2, 1.24, 3.1, 1.25, 1.24, 3.1, PAINT.wood);
  for (const [y, height, wide, from, to] of [[0.25, 0.5, 0.72, -2.8, 0.3], [0.78, 0.56, 1.13, -2.9, 0.9], [1.15, 0.2, 1.24, -2.95, 1.2]]) {
    w.solid([0, y, (from + to) / 2], [wide * 2, height + 0.12, to - from]);
  }
  for (const [half, z] of [[1.05, 1.5], [0.82, 1.95], [0.3, 2.4]]) w.solid([0, 0.88, z], [half * 1.8, 0.74, 0.5]);

  w.box([0, 1.55, -1.3], [1.5, 0.74, 1.7], PAINT.white, { material: 'planks', bevel: 0.06, solid: true, shade: [0.88, 1] });
  w.box([0, 1.97, -1.3], [1.74, 0.13, 1.95], accent, { bevel: 0.05, solid: true });
  for (const side of [-1, 1]) {
    for (const z of [-1.75, -1.3, -0.85]) w.box([side * 0.76, 1.6, z], [0.1, 0.3, 0.28], PAINT.glass, { bevel: 0.03 });
  }
  w.box([0, 1.52, -2.16], [0.6, 0.6, 0.1], PAINT.darkWood, { material: 'planks', bevel: 0.02 });

  const mast = 0.35;
  w.tube([0, 4.1, mast], 0.1, 5.8, PAINT.wood, { material: 'wood', segments: 8 });
  w.solid([0, 4.1, mast], [0.16, 5.8, 0.16], 'thin');
  w.box([0, 2.35, -1.15], [0.12, 0.12, 2.9], PAINT.wood, { material: 'wood', bevel: 0.03, solid: 'thin' });
  // The main sail bellies a little, in three bands
  const levels = [2.5, 3.6, 4.6, 6.7];
  const reach = (y: number) => mast - 0.14 - 2.6 * (1 - (y - 2.5) / 4.35);
  levels.slice(0, 3).forEach((y, i) => {
    const next = levels[i + 1];
    const band = [y, next].flatMap((height): Vec3[] => [
      [-0.05, height, mast - 0.12],
      [0.05, height, mast - 0.12],
      [0.05, height, reach(height)],
      [-0.05, height, reach(height)],
      [0.2, height, (mast + reach(height)) / 2],
    ]);
    w.hull(band, i === 1 ? accent : sail, [0.93, 1.03]);
    const middle = (y + next) / 2;
    const end = reach(next);
    w.solid([0.05, middle, (mast - 0.14 + end) / 2], [0.1, next - y, mast - 0.14 - end], 'thin');
  });
  w.hull(
    [[0.04, 1.75, 2.95], [-0.04, 1.75, 2.95], [0.04, 2.1, 0.6], [-0.04, 2.1, 0.6], [0.16, 2.6, 1.3], [0.04, 5.9, 0.5], [-0.04, 5.9, 0.5]],
    tone(sail, 0.95)
  );
  w.slanted([0, 3.93, 1.72], [0.04, 0.04, 5.56], [1.076, 0, 0], PAINT.iron, { bevel: 0.01 });
  w.box([0, 1.36, 2.92], [0.16, 0.36, 0.16], PAINT.iron, { bevel: 0.03 });
  spread(3, 0.9).forEach((z, i) => w.box([0.05 * i, 6.85, mast - 0.42 - z * 0.9 + 0], [0.06, 0.36 - i * 0.05, 0.32], accent, { bevel: 0.02 }));
  w.box([0, 7.06, mast], [0.2, 0.2, 0.2], PAINT.gold, { bevel: 0.07 });
  // The rudder and the lifebuoy
  w.box([0, 0.75, -3.12], [0.12, 1.1, 0.34], PAINT.darkWood, { material: 'planks', bevel: 0.03 });
  return w.prop(position);
}

export interface PalmOptions {
  turn?: Turn;
  trunk?: string;
  leaves?: string;
  /** 3 to 7. */
  height?: number;
}

export function palm(position: Vec3, options: PalmOptions = {}): Prop {
  const { turn, trunk = '#a8743f', leaves = '#4faf3c' } = options;
  const height = within(options.height ?? 4.6, 3, 7);
  const w = new Workshop(turn);
  const rings = Math.round(height / 0.46);
  const lean = (share: number) => 0.9 * share * share;
  for (let i = 0; i < rings; i += 1) {
    const share = i / (rings - 1);
    const ring = height / rings;
    const at: Vec3 = [lean(share), (i + 0.5) * ring + 0.04, 0];
    const radius = 0.32 - share * 0.13;
    // Bent pieces go on from one another; a slightly wider top makes the ring of an old leaf
    const circle = (part: number, wide: number) =>
      Array.from({ length: 12 }, (_, k): Vec3 => {
        const angle = (k / 12) * Math.PI * 2;
        return [lean(part) + Math.cos(angle) * radius * wide, part * height + 0.02, Math.sin(angle) * radius * wide];
      });
    w.hull([...circle(i / rings, 0.95), ...circle((i + 1) / rings + 0.004, 1.05)], tone(trunk, i % 2 ? 0.95 : 1.03));
    w.solid(at, [radius * 1.4, ring + 0.1, radius * 1.4], 'thin');
  }
  const crown = lean(1);
  w.box([crown, height + 0.05, 0], [0.5, 0.36, 0.5], tone(leaves, 0.8), { bevel: 0.12 });
  for (let i = 0; i < 9; i += 1) {
    frond(w, [crown, height + 0.12, 0], (i / 9) * Math.PI * 2 + 0.2, i % 2 ? 0.28 : 0, tone(leaves, i % 2 ? 0.94 : 1.08));
  }
  for (const [x, z] of [[0.26, 0.2], [-0.22, 0.24], [0, -0.32]]) {
    w.tube([crown + x, height - 0.18, z], 0.17, 0.32, PAINT.darkWood, { segments: 8, bevel: 0.1 });
  }
  return w.prop(position);
}

/** A feathery palm leaf: an arched rib with narrow leaflets hanging on both sides. */
function frond(w: Workshop, [x, y, z]: Vec3, angle: number, lift: number, paint: string) {
  const [out, aside] = [[Math.cos(angle), -Math.sin(angle)], [Math.sin(angle), Math.cos(angle)]];
  // Along the leaf, to its side, up from its root
  const at = (along: number, side: number, up: number): Vec3 => [x + out[0] * along + aside[0] * side, y + up, z + out[1] * along + aside[1] * side];
  const reach = 2.35 - lift * 0.5;
  const arch = (share: number) => (0.95 + lift) * share - 1.75 * share * share;
  const pieces = 5;
  for (let i = 0; i < pieces; i += 1) {
    const ends = [i / pieces - 0.02, (i + 1) / pieces + 0.02].map((share) => {
      const half = 0.055 * (1.1 - share * 0.85);
      return [at(share * reach, -half, arch(share)), at(share * reach, half, arch(share)), at(share * reach, 0, arch(share) + half * 1.3)];
    });
    w.hull(ends.flat(), tone(paint, 0.82));
  }
  const pairs = 9;
  for (let i = 0; i < pairs; i += 1) {
    const share = 0.13 + (i / (pairs - 1)) * 0.83;
    const long = 0.2 + 0.52 * Math.sin(Math.PI * Math.min(1, 0.2 + share * 0.78));
    const [from, to] = [share - 0.05, share + 0.05];
    for (const side of [-1, 1]) {
      const [tipOut, tipAside] = [share * reach + long * 0.62, side * long * 0.78];
      const tipUp = arch(share) - long * (0.3 + share * 0.45);
      w.hull(
        [
          at(from * reach, 0, arch(from)),
          at(to * reach, 0, arch(to)),
          at(tipOut, tipAside, tipUp),
          at(share * reach + long * 0.36, tipAside * 0.5, (arch(share) + tipUp) / 2 + 0.07),
        ],
        tone(paint, i % 2 ? 1 : 1.07)
      );
    }
  }
}
