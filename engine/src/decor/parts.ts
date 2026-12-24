import type { BlockMaterial } from '../scenery/craftMaterial';
import type { Vec3 } from '../scenery/blockBuilder';
import { tone, type Workshop } from './workshop';

/* Parts of buildings. Those that hang on a wall look towards +Z; `wall` is the distance of its face from the middle. */

export const PAINT = {
  stone: '#b9b4ad',
  darkStone: '#8b8a90',
  wood: '#b0713d',
  darkWood: '#7a4a28',
  white: '#fbf6ea',
  glass: '#8fdcf7',
  iron: '#3a4152',
  gold: '#ffd23e',
  red: '#e5484d',
  water: '#48c4f2',
  foam: '#e9fbff',
  light: '#fff0a8',
  /** Light behind a window after dark. */
  windowLight: '#ffa22e',
  /** Light of a lantern after dark. */
  lampLight: '#ffc873',
  hay: '#f2c549',
  leaf: '#58aa38',
} as const;

const SILL_PETALS = ['#ff5d73', '#ffd23e', '#ff9ad5'];

interface WindowLook {
  width?: number;
  height?: number;
  frame?: string;
  shutters?: string;
  flowers?: boolean;
}

export function windowOn(w: Workshop, x: number, y: number, wall: number, look: WindowLook = {}) {
  const { width = 0.9, height = 1.15, frame = PAINT.white, shutters, flowers } = look;
  w.box([x, y, wall], [width + 0.24, height + 0.24, 0.16], frame, { material: 'wood', bevel: 0.03 });
  w.box([x, y, wall], [width, height, 0.22], PAINT.glass, { bevel: 0.02, shade: [0.72, 1.12], glow: PAINT.windowLight });
  w.box([x, y, wall], [0.08, height - 0.05, 0.32], frame, { material: 'wood', bevel: 0.02 });
  w.box([x, y + height * 0.08, wall], [width - 0.05, 0.08, 0.27], frame, { material: 'wood', bevel: 0.02 });
  w.box([x, y - height / 2 - 0.12, wall], [width + 0.4, 0.14, 0.4], frame, { material: 'wood', bevel: 0.04 });
  if (shutters) {
    for (const side of [-1, 1]) {
      const at = x + side * (width / 2 + 0.27);
      w.box([at, y, wall], [0.28, height + 0.14, 0.2], shutters, { material: 'wood', bevel: 0.03 });
      for (const dy of [-0.27, 0.27]) w.box([at, y + dy * height, wall], [0.17, height * 0.36, 0.26], tone(shutters, 0.82), { material: 'wood', bevel: 0.02 });
    }
  }
  if (flowers) {
    const low = y - height / 2 - 0.02;
    w.box([x, low - 0.03, wall + 0.24], [width + 0.12, 0.26, 0.26], PAINT.darkWood, { material: 'wood', bevel: 0.04 });
    w.box([x, low + 0.13, wall + 0.24], [width + 0.02, 0.14, 0.2], PAINT.leaf, { material: 'turf', bevel: 0.05 });
    spread(5, width + 0.02).forEach((dx, i) =>
      w.blossom([x + dx, low + 0.2 + (i % 2) * 0.05, wall + 0.3 + (i % 2) * 0.05], 0.13, SILL_PETALS[i % SILL_PETALS.length])
    );
  }
}

/** The door leaf is 2.15 high, a head taller than the hero. */
export function doorOn(w: Workshop, x: number, wall: number, color: string, frame: string = PAINT.white) {
  const foot = 0.2;
  const height = 2.15;
  w.box([x, foot / 2, wall + 0.35], [1.75, foot, 0.8], PAINT.stone, { material: 'stone', solid: true });
  w.box([x, foot + height / 2, wall], [1.15, height, 0.36], color, { material: 'planks', bevel: 0.03, shade: [0.86, 1.04] });
  for (const [y, tall] of [[0.62, 0.7], [1.55, 0.85]]) {
    for (const side of [-1, 1]) w.box([x + side * 0.27, foot + y, wall], [0.38, tall, 0.42], tone(color, 1.16), { material: 'wood', bevel: 0.03 });
  }
  w.box([x + 0.44, foot + 1.08, wall + 0.24], [0.13, 0.13, 0.13], PAINT.gold, { bevel: 0.05 });
  for (const side of [-1, 1]) w.box([x + side * 0.66, foot + height / 2, wall], [0.2, height, 0.5], frame, { material: 'wood', bevel: 0.04 });
  w.box([x, foot + height + 0.1, wall], [1.68, 0.22, 0.58], frame, { material: 'wood', bevel: 0.05 });
}

interface Roof {
  /** Along the ridge, X. */
  length: number;
  /** Across the ridge, with the eaves. */
  span: number;
  /** Height of the top of the walls. */
  y: number;
  /** How far each course of tiles steps back from the one below. */
  steps: number[];
  course: number;
  color: string;
  /** Face of the triangle under the roof: its paint and how far it stands back from the ends. */
  gable: string;
  gableMaterial?: BlockMaterial;
  overhang: number;
}

/** How far a course of tiles slopes down to its edge; more would leave the feet of the hero in the air. */
const TILE_SLOPE = 0.15;

/** A tiled roof of stepped courses: the hero can climb it. Returns the height of the ridge. */
export function gableRoof(w: Workshop, { length, span, y, steps, course, color, gable, gableMaterial = 'planks', overhang }: Roof) {
  let width = span;
  let bottom = y;
  steps.forEach((step, i) => {
    const paint = tone(color, i % 2 ? 1.06 : 0.95);
    const middle = bottom + course / 2;
    const inner = width - step * 2 - 0.1;
    // Tiles slope down from under the next course to a thin edge; the hero still climbs steps
    const [low, lip, high] = [bottom, bottom + course - TILE_SLOPE, bottom + course];
    const tilesOf = ([edge, under, back]: number[]) =>
      [-length / 2, length / 2].flatMap((x): Vec3[] => [[x, low, edge], [x, lip, edge], [x, high, under], [x, high, back], [x, low, back]]);
    if (inner > 0.5) {
      const strip = step + 0.35;
      for (const side of [-1, 1]) {
        w.solid([0, middle, side * (width - strip) * 0.5], [length, course, strip]);
        w.hull(tilesOf([width / 2, width / 2 - step, width / 2 - strip].map((z) => side * z)), paint, undefined, 'tiles');
      }
      w.box([0, middle - 0.02, 0], [length - overhang * 2, course, inner], gable, { material: gableMaterial, bevel: 0, solid: true });
    } else {
      const top = Math.max(0.1, width / 2 - step);
      w.solid([0, middle, 0], [length, course, width]);
      w.hull([...tilesOf([width / 2, top, 0]), ...tilesOf([-width / 2, -top, 0])], paint, undefined, 'tiles');
    }
    width -= step * 2;
    bottom += course;
  });
  w.box([0, bottom + 0.03, 0], [length + 0.14, 0.22, Math.max(0.4, width)], tone(color, 0.82), { material: 'tiles', bevel: 0.07, solid: true });
  return bottom + 0.14;
}

/** A pole with a flag flying towards +X; `y` is the foot of the pole. */
export function flagOn(w: Workshop, [x, y, z]: [number, number, number], height: number, color: string) {
  w.tube([x, y + height / 2, z], 0.07, height, PAINT.white, { segments: 8 });
  w.box([x, y + height + 0.06, z], [0.22, 0.22, 0.22], PAINT.gold, { bevel: 0.07 });
  [0, 0.05, 0.01, -0.04].forEach((wave, i) =>
    w.box([x + 0.24 + i * 0.32, y + height - 0.5 - i * 0.03, z + wave], [0.36, 0.72 - i * 0.05, 0.08], tone(color, i % 2 ? 0.92 : 1.04), {
      bevel: 0.02,
    })
  );
}

/** Evenly spread places along a wall. */
export function spread(count: number, length: number): number[] {
  return Array.from({ length: count }, (_, i) => ((i + 0.5) / count - 0.5) * length);
}
