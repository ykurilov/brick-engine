import type { Vec3 } from '../scenery/blockBuilder';
import type { Prop } from '../scene/sceneDescription';
import { gableRoof, PAINT, spread } from './parts';
import { tone, within, Workshop, type Turn } from './workshop';

const SPHERE_SIDES = 8;
const QUARTER = Math.PI / 2;

/** Eight stones in a ring, with solids that follow them. */
function ringOfStones(w: Workshop, radius: number, thick: number, y: number, height: number, color: string) {
  const long = 2 * (radius + thick / 2) * Math.tan(Math.PI / 8);
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const paint = tone(color, i % 2 ? 0.94 : 1.03);
    if (i % 2 === 0) {
      const across = i % 4 === 0;
      w.box([cos * radius, y, sin * radius], across ? [thick, height, long] : [long, height, thick], paint, { material: 'stone', bevel: 0.07, solid: true });
      continue;
    }
    // A hair lower than its neighbours, so their tops do not fight for the corner
    w.box([cos * radius, y - 0.01, sin * radius], [thick, height - 0.02, long], paint, { material: 'stone', yaw: -angle, bevel: 0.07 });
    for (const along of [-0.3, 0, 0.3]) {
      w.solid([cos * radius - sin * along * long, y, sin * radius + cos * along * long], [thick * 0.8, height - 0.02, thick * 0.8]);
    }
  }
}

export interface FountainOptions {
  stone?: string;
  water?: string;
}

export function fountain(position: Vec3, { stone = '#e6ddcf', water = PAINT.water }: FountainOptions = {}): Prop {
  const w = new Workshop();
  const eight = { segments: 8, yaw: Math.PI / 8 };
  w.box([0, 0.1, 0], [5.4, 0.2, 5.4], tone(stone, 0.84), { material: 'stone', solid: true, bevel: 0.07 });
  ringOfStones(w, 2.1, 0.46, 0.5, 0.72, stone);
  w.tube([0, 0.38, 0], 2.05, 0.4, water, { ...eight, bevel: 0.01, soft: true });
  w.tube([0, 0.95, 0], 0.62, 1.1, stone, { material: 'stone', ...eight, topRadius: 0.34, solid: true, shade: [0.85, 1] });
  w.tube([0, 1.62, 0], 0.4, 0.36, stone, { material: 'stone', segments: 16, topRadius: 1.2, shade: [0.8, 1] });
  w.tube([0, 1.88, 0], 1.24, 0.2, stone, { material: 'stone', segments: 16, solid: true });
  w.tube([0, 1.95, 0], 1.08, 0.12, water, { segments: 16, bevel: 0.01 });
  w.tube([0, 2.3, 0], 0.26, 0.7, stone, { material: 'stone', ...eight, topRadius: 0.18, solid: true });
  w.tube([0, 2.68, 0], 0.2, 0.2, stone, { material: 'stone', segments: 12, topRadius: 0.56 });
  w.tube([0, 2.82, 0], 0.58, 0.12, stone, { material: 'stone', segments: 12 });
  w.tube([0, 2.86, 0], 0.48, 0.1, water, { segments: 12, bevel: 0.01 });
  w.tube([0, 3.05, 0], 0.16, 0.5, PAINT.foam, { segments: 8, topRadius: 0.1 });
  w.box([0, 3.34, 0], [0.34, 0.26, 0.34], PAINT.foam, { bevel: 0.1 });
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4 + Math.PI / 8;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    // Water leaves each bowl in an arc of three straight pieces
    w.box([cos * 1.3, 1.92, sin * 1.3], [0.2, 0.1, 0.24], PAINT.foam, { yaw: -angle, bevel: 0.04 });
    w.box([cos * 1.38, 1.24, sin * 1.38], [0.1, 1.4, 0.24], tone(water, 1.25), { yaw: -angle, bevel: 0.03, shade: [1.05, 0.95], soft: true });
    w.box([cos * 1.4, 0.62, sin * 1.4], [0.27, 0.16, 0.34], PAINT.foam, { yaw: -angle + 0.3, bevel: 0.06 });
    if (i % 2) w.box([cos * 0.62, 2.42, sin * 0.62], [0.09, 0.86, 0.18], tone(water, 1.25), { yaw: -angle, bevel: 0.03 });
  }
  return w.prop(position);
}

export interface WellOptions {
  turn?: Turn;
  stone?: string;
  roof?: string;
}

export function well(position: Vec3, { turn, stone = PAINT.stone, roof = '#e0563f' }: WellOptions = {}): Prop {
  const w = new Workshop(turn);
  w.box([0, 0.08, 0], [2.8, 0.16, 2.8], tone(stone, 0.8), { material: 'stone', solid: true });
  ringOfStones(w, 0.95, 0.36, 0.36, 0.5, tone(stone, 0.92));
  ringOfStones(w, 0.98, 0.42, 0.78, 0.36, stone);
  w.tube([0, 0.4, 0], 0.9, 0.56, '#2f7fae', { segments: 8, yaw: Math.PI / 8 });
  w.solid([0, 0.45, 0], [1.6, 0.66, 1.6]);
  for (const side of [-1, 1]) w.box([side * 1.02, 1.62, 0], [0.18, 2.2, 0.22], PAINT.wood, { material: 'wood', solid: 'thin' });
  w.rod([0, 1.95, 0], 0.13, 1.9, PAINT.darkWood, undefined, 10, 'wood');
  w.rod([0, 1.95, 0], 0.19, 0.5, PAINT.hay);
  w.rod([1.24, 1.95, 0], 0.05, 0.4, PAINT.iron);
  w.box([1.42, 1.8, 0], [0.08, 0.4, 0.08], PAINT.iron, { bevel: 0.02 });
  w.rod([1.54, 1.62, 0], 0.05, 0.26, PAINT.darkWood, undefined, 10, 'wood');
  w.tube([0, 1.6, 0.16], 0.03, 0.7, PAINT.hay, { segments: 6 });
  w.tube([0, 1.18, 0.16], 0.2, 0.36, PAINT.wood, { material: 'wood', segments: 10, topRadius: 0.26 });
  w.solid([0, 1.2, 0.16], [0.36, 0.44, 0.36], 'thin');
  w.tube([0, 1.3, 0.16], 0.29, 0.08, PAINT.iron, { segments: 10, bevel: 0.02 });
  gableRoof(w, { length: 2.7, span: 2.3, y: 2.62, steps: [0.3, 0.3, 0.3], course: 0.24, color: roof, gable: PAINT.wood, overhang: 0.2 });
  return w.prop(position);
}

export interface LampOptions {
  turn?: Turn;
  post?: string;
  light?: string;
  /** 2.5 to 6. */
  height?: number;
  /** Two lanterns on a crossbar instead of one on top. */
  double?: boolean;
}

export function lamp(position: Vec3, options: LampOptions = {}): Prop {
  const { turn, post = '#2f4858', light = PAINT.light, double = false } = options;
  const height = within(options.height ?? 3.6, 2.5, 6);
  const glow = light === PAINT.light ? PAINT.lampLight : light;
  const w = new Workshop(turn);
  w.box([0, 0.12, 0], [0.8, 0.24, 0.8], tone(post, 0.85), { solid: 'thin', bevel: 0.06 });
  w.tube([0, 0.45, 0], 0.26, 0.5, post, { segments: 8, topRadius: 0.16 });
  const top = height - 0.95;
  w.tube([0, top / 2 + 0.1, 0], 0.1, top, post, { segments: 8 });
  w.solid([0, top / 2, 0], [0.18, top, 0.18], 'thin');
  w.tube([0, top * 0.6, 0], 0.15, 0.12, PAINT.gold, { segments: 8 });

  const lantern = (x: number, y: number) => {
    w.box([x, y + 0.06, 0], [0.46, 0.12, 0.46], post, { bevel: 0.03 });
    w.box([x, y + 0.42, 0], [0.42, 0.62, 0.42], light, { bevel: 0.04, shade: [0.98, 1.2], glow, lightReach: height * 2.5 });
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) w.box([x + dx * 0.21, y + 0.42, dz * 0.21], [0.07, 0.62, 0.07], post, { bevel: 0.02 });
    w.box([x, y + 0.77, 0], [0.68, 0.1, 0.68], post, { bevel: 0.03 });
    w.tube([x, y + 0.93, 0], 0.4, 0.24, post, { segments: 4, yaw: Math.PI / 4, topRadius: 0.1 });
    w.box([x, y + 1.08, 0], [0.14, 0.14, 0.14], PAINT.gold, { bevel: 0.05 });
    w.solid([x, y + 0.45, 0], [0.5, 0.9, 0.5], 'thin');
  };
  if (double) {
    w.box([0, top + 0.05, 0], [1.7, 0.12, 0.12], post, { bevel: 0.03 });
    w.box([0, top + 0.3, 0], [0.2, 0.5, 0.2], post, { bevel: 0.05 });
    w.box([0, top + 0.6, 0], [0.22, 0.22, 0.22], PAINT.gold, { bevel: 0.08 });
    for (const side of [-1, 1]) lantern(side * 0.72, top + 0.04);
  } else lantern(0, top + 0.04);
  return w.prop(position);
}

export interface BenchOptions {
  turn?: Turn;
  wood?: string;
  metal?: string;
  /** 1.5 to 5. */
  length?: number;
}

export function bench(position: Vec3, options: BenchOptions = {}): Prop {
  const { turn, wood = '#c9803f', metal = PAINT.iron } = options;
  const length = within(options.length ?? 2.4, 1.5, 5);
  const w = new Workshop(turn);
  for (const z of [-0.24, 0.02, 0.28]) w.box([0, 0.62, z], [length, 0.12, 0.22], tone(wood, z === 0.02 ? 1.05 : 1), { material: 'wood', bevel: 0.03 });
  w.solid([0, 0.62, 0.02], [length, 0.12, 0.74], 'thin');
  for (const y of [0.92, 1.2]) w.box([0, y, -0.42], [length, 0.22, 0.1], tone(wood, y > 1 ? 1.05 : 1), { material: 'wood', bevel: 0.03, solid: 'thin' });
  for (const side of [-1, 1]) {
    const x = side * (length / 2 - 0.22);
    w.box([x, 0.5, 0.02], [0.14, 0.12, 0.86], metal, { bevel: 0.03, solid: 'thin' });
    for (const z of [-0.3, 0.32]) w.box([x, 0.24, z], [0.15, 0.48, 0.15], metal, { bevel: 0.03, solid: 'thin' });
    w.box([x, 0.92, -0.33], [0.12, 0.84, 0.1], metal, { bevel: 0.03 });
    w.box([x, 0.98, 0.02], [0.13, 0.09, 0.74], metal, { bevel: 0.03 });
    w.box([x, 0.8, 0.33], [0.11, 0.32, 0.1], metal, { bevel: 0.03 });
  }
  return w.prop(position);
}

export interface FenceOptions {
  turn?: Turn;
  color?: string;
  /** Along X, 1.5 to 30. */
  length?: number;
}

/** A picket fence; pieces set end to end share their last post. */
export function fence(position: Vec3, options: FenceOptions = {}): Prop {
  const { turn, color = PAINT.white } = options;
  const length = within(options.length ?? 4, 1.5, 30);
  const w = new Workshop(turn);
  const spans = Math.max(1, Math.round(length / 2));
  for (let i = 0; i <= spans; i += 1) {
    const x = (i / spans - 0.5) * length;
    w.box([x, 0.6, 0], [0.26, 1.2, 0.26], color, { material: 'wood', solid: 'thin', shade: [0.85, 1] });
    w.tube([x, 1.29, 0], 0.22, 0.18, tone(color, 0.9), { material: 'wood', segments: 4, yaw: Math.PI / 4, topRadius: 0.04 });
  }
  for (const y of [0.36, 0.82]) w.box([0, y, -0.03], [length, 0.13, 0.08], tone(color, 0.88), { material: 'wood', bevel: 0.02, solid: 'thin' });
  const inSpan = Math.max(2, Math.round((length / spans - 0.3) / 0.34));
  for (let i = 0; i < spans; i += 1) {
    const middle = ((i + 0.5) / spans - 0.5) * length;
    for (const dx of spread(inSpan, length / spans - 0.26)) {
      const x = middle + dx;
      w.box([x, 0.56, 0.05], [0.2, 0.82, 0.07], color, { material: 'wood', bevel: 0.02, shade: [0.88, 1], solid: 'thin' });
      w.hull([-1, 1].flatMap((s): Vec3[] => [[x - 0.1, 0.95, 0.05 + s * 0.035], [x + 0.1, 0.95, 0.05 + s * 0.035], [x, 1.12, 0.05 + s * 0.035]]), color, undefined, 'wood');
    }
  }
  return w.prop(position);
}

export interface SignpostOptions {
  turn?: Turn;
  post?: string;
  /** One board for each colour, from the top down, up to 4. They point to the right and to the left in turn. */
  boards?: string[];
}

export function signpost(position: Vec3, options: SignpostOptions = {}): Prop {
  const { turn, post = PAINT.darkWood, boards = ['#ffd23e', '#3fa7f0', '#ef6a5a'] } = options;
  const shown = boards.slice(0, 4);
  const w = new Workshop(turn);
  const height = 1.75 + shown.length * 0.5;
  w.box([0, 0.12, 0], [0.7, 0.24, 0.7], PAINT.stone, { material: 'stone', solid: 'thin', bevel: 0.08 });
  w.box([0, height / 2, 0], [0.22, height, 0.22], post, { material: 'wood', solid: 'thin', shade: [0.8, 1.05] });
  w.tube([0, height + 0.1, 0], 0.2, 0.2, tone(post, 0.85), { material: 'wood', segments: 4, yaw: Math.PI / 4, topRadius: 0.05 });
  shown.forEach((color, i) => {
    const y = height - 0.36 - i * 0.5;
    const way = i % 2 ? -1 : 1;
    const middle = way * 0.24;
    w.box([middle, y, 0], [1.3, 0.4, 0.34], color, { material: 'wood', bevel: 0.04, solid: 'thin' });
    const root = middle + way * 0.63;
    w.hull([-0.16, 0.16].flatMap((z): Vec3[] => [[root, y - 0.32, z], [root, y + 0.32, z], [root + way * 0.42, y, z]]), color, undefined, 'wood');
    for (const face of [-1, 1]) {
      w.box([middle + way * 0.04, y + 0.06, face * 0.17], [0.8, 0.07, 0.04], PAINT.white, { bevel: 0.01 });
      w.box([middle - way * 0.1, y - 0.07, face * 0.17], [0.52, 0.07, 0.04], PAINT.white, { bevel: 0.01 });
    }
  });
  return w.prop(position);
}

export interface MarketStallOptions {
  turn?: Turn;
  /** Every other stripe of the canopy. */
  color?: string;
  wood?: string;
  /** Three heaps on the counter. */
  goods?: [string, string, string];
}

export function marketStall(position: Vec3, options: MarketStallOptions = {}): Prop {
  const { turn, color = '#e5484d', wood = PAINT.wood, goods = ['#ef5a3c', '#8ccf3f', '#ffb52e'] } = options;
  const w = new Workshop(turn);
  const width = 3.6;
  w.box([0, 0.5, 0.55], [width - 0.3, 1, 0.9], wood, { material: 'planks', solid: true, shade: [0.8, 1] });
  for (const x of spread(6, width - 0.3)) w.box([x, 0.52, 1.02], [0.44, 0.86, 0.1], tone(wood, 1.12), { material: 'planks', bevel: 0.03 });
  w.box([0, 1.06, 0.55], [width, 0.14, 1.16], tone(wood, 0.8), { material: 'planks', solid: true });
  for (const x of [-1, 1]) {
    w.box([x * (width / 2 - 0.12), 1.3, 1], [0.16, 2.6, 0.16], PAINT.darkWood, { material: 'wood', solid: 'thin' });
    w.box([x * (width / 2 - 0.12), 1.52, -0.9], [0.16, 3.04, 0.16], PAINT.darkWood, { material: 'wood', solid: 'thin' });
  }
  w.box([0, 0.55, -0.9], [width - 0.3, 0.12, 0.1], PAINT.darkWood, { material: 'wood', solid: 'thin' });

  const stripes = 7;
  const stripe = (width + 0.5) / stripes;
  const slope = 0.24;
  spread(stripes, width + 0.5).forEach((x, i) => {
    const paint = i % 2 ? PAINT.white : color;
    w.slanted([x, 2.86, 0], [stripe - 0.004, 0.12, 2.9], [slope, 0, 0], paint, { bevel: 0.015 });
    w.box([x, 2.4, 1.38], [stripe - 0.004, 0.36, 0.1], paint, { bevel: 0.05 });
    w.box([x, 3.08, -1.38], [stripe - 0.004, 0.36, 0.1], paint, { bevel: 0.05 });
  });
  for (let i = 0; i < 6; i += 1) {
    const z = (i - 2.5) * 0.47;
    w.solid([0, 2.88 - z * Math.tan(slope), z], [width + 0.45, 0.2, 0.47], 'thin');
  }

  goods.forEach((paint, i) => {
    const x = (i - 1) * 1.1;
    w.box([x, 1.24, 0.62], [0.96, 0.24, 0.8], tone(wood, 1.2), { material: 'planks', bevel: 0.04 });
    for (let n = 0; n < 13; n += 1) {
      const low = n < 9;
      const [column, row] = low ? [(n % 3) - 1, Math.floor(n / 3) - 1] : [((n - 9) % 2) - 0.5, Math.floor((n - 9) / 2) - 0.5];
      w.tube([x + column * 0.27, (low ? 1.42 : 1.6) + (n % 2) * 0.012, 0.62 + row * 0.23], 0.13, 0.22, tone(paint, n % 2 ? 0.92 : 1.05), {
        segments: SPHERE_SIDES,
        bevel: 0.07,
      });
    }
  });
  return w.prop(position);
}

export interface CratesOptions {
  turn?: Turn;
  wood?: string;
  /** 1 to 6: three below, then on top of them. */
  count?: number;
}

const CRATE = 1.1;
const CRATE_SPOTS: Vec3[] = [[-0.62, 0, -0.1], [0.6, 0, -0.18], [0.14, 0, 1.06], [-0.06, 1, -0.16], [0.18, 1, 0.98], [0.02, 2, 0.02]];

/** Wooden crates; the hero can climb them. */
export function crates(position: Vec3, options: CratesOptions = {}): Prop {
  const { turn, wood = '#d79a55' } = options;
  const count = Math.round(within(options.count ?? 4, 1, 6));
  const w = new Workshop(turn);
  const spots = count === 1 ? ([[0, 0, 0]] as Vec3[]) : count === 2 ? [CRATE_SPOTS[0], CRATE_SPOTS[1]] : CRATE_SPOTS.slice(0, count);
  spots.forEach(([x, level, z], i) => {
    const y = level * CRATE + CRATE / 2;
    const plank = tone(wood, 1 - (i % 3) * 0.06);
    const frame = tone(plank, 0.74);
    const inner = CRATE * 0.9;
    const edge = (CRATE - 0.17) / 2;
    w.box([x, y, z], [inner, inner, inner], plank, { material: 'planks', bevel: 0.02, shade: [0.84, 1.02] });
    w.solid([x, y, z], [CRATE, CRATE, CRATE]);
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        w.box([x + a * edge, y, z + b * edge], [0.17, CRATE, 0.17], frame, { material: 'wood', bevel: 0.03 });
        w.box([x, y + a * (edge - 0.004), z + b * (edge - 0.004)], [CRATE - 0.3, 0.17, 0.17], frame, { material: 'wood', bevel: 0.03 });
        w.box([x + a * (edge - 0.004), y + b * (edge - 0.004), z], [0.17, 0.17, CRATE - 0.3], frame, { material: 'wood', bevel: 0.03 });
      }
    }
    for (let side = 0; side < 4; side += 1) {
      const angle = side * QUARTER;
      const [sin, cos] = [Math.round(Math.sin(angle)), Math.round(Math.cos(angle))];
      w.slanted([x + sin * 0.49, y, z + cos * 0.49], side % 2 ? [0.07, 0.14, 1.12] : [1.12, 0.14, 0.07], side % 2 ? [0.76, 0, 0] : [0, 0, 0.76], frame, {
        material: 'wood',
        bevel: 0.015,
      });
    }
  });
  return w.prop(position);
}

export interface BarrelsOptions {
  turn?: Turn;
  wood?: string;
  hoops?: string;
  /** 1 to 4; the fourth lies on top of the others. */
  count?: number;
}

const BARREL_SPOTS: Vec3[] = [[-0.56, 0, -0.3], [0.56, 0, -0.3], [0, 0, 0.66], [0, 1, 0]];

export function barrels(position: Vec3, options: BarrelsOptions = {}): Prop {
  const { turn, wood = '#b56a35', hoops = '#59616f' } = options;
  const count = Math.round(within(options.count ?? 3, 1, 4));
  const w = new Workshop(turn);
  const spots = count === 1 ? ([[0, 0, 0]] as Vec3[]) : BARREL_SPOTS.slice(0, count);
  spots.forEach(([x, level, z], i) => {
    const y = level * 1.22;
    const paint = tone(wood, 1 - (i % 2) * 0.08);
    const round = { segments: 14 };
    w.tube([x, y + 0.3, z], 0.44, 0.6, paint, { material: 'planks', ...round, topRadius: 0.55, bevel: 0.005, shade: [0.82, 1] });
    w.tube([x, y + 0.9, z], 0.55, 0.6, paint, { material: 'planks', ...round, topRadius: 0.44, bevel: 0.03 });
    w.tube([x, y + 1.185, z], 0.36, 0.09, tone(paint, 0.7), { material: 'planks', ...round });
    for (const [dy, radius] of [[0.18, 0.5], [0.46, 0.555], [0.74, 0.555], [1.02, 0.5]]) {
      w.tube([x, y + dy, z], radius, 0.1, hoops, { ...round, bevel: 0.02 });
    }
    w.roundSolid([x, y + 0.6, z], 0.52, 1.2);
  });
  return w.prop(position);
}
