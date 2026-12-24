import type { Vec3 } from '../scenery/blockBuilder';
import type { Prop } from '../scene/sceneDescription';
import { doorOn, gableRoof, PAINT, spread, windowOn } from './parts';
import { tone, within, Workshop, type Turn } from './workshop';

export interface HouseOptions {
  turn?: Turn;
  walls?: string;
  roof?: string;
  /** Door and shutters. */
  door?: string;
  /** 4.5 to 12. */
  width?: number;
  /** 4 to 10. */
  depth?: number;
  floors?: 1 | 2;
}

/** A cosy house with a tiled roof, shutters and a chimney. */
export function house(position: Vec3, options: HouseOptions = {}): Prop {
  const { turn, walls = '#ffe2a8', roof = '#e0563f', door = '#3f8f8a', floors = 1 } = options;
  const width = within(options.width ?? 6, 4.5, 12);
  const depth = within(options.depth ?? 5, 4, 10);
  const w = new Workshop(turn);
  const floor = 2.8;
  const top = 0.3 + floor * within(floors, 1, 2);

  w.box([0, 0.2, 0], [width + 0.2, 0.4, depth + 0.2], PAINT.darkStone, { material: 'stone', solid: true, shade: [0.8, 1] });
  w.box([0, top / 2 + 0.05, 0], [width, top - 0.1, depth], walls, { material: 'stone', solid: true, bevel: 0.03, shade: [0.84, 1.02] });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      w.box([x * (width / 2 - 0.1), top / 2 + 0.13, z * (depth / 2 - 0.1)], [0.34, top - 0.34, 0.34], PAINT.white, { material: 'wood', bevel: 0.04 });
    }
  }
  if (floors > 1) w.box([0, 0.3 + floor, 0], [width + 0.12, 0.2, depth + 0.12], PAINT.white, { material: 'wood', bevel: 0.04 });

  const eaves = depth + 0.9;
  const step = 0.38;
  const ridge = gableRoof(w, {
    length: width + 0.8,
    span: eaves,
    y: top,
    steps: Array(Math.floor((eaves / 2 - 0.2) / step)).fill(step),
    course: 0.32,
    color: roof,
    gable: walls,
    overhang: 0.42,
  });

  const front = spread(Math.max(2, Math.floor((width - 0.6) / 1.75)), width - 0.6);
  const doorAt = front.length % 2 ? (front.length - 1) / 2 : 0;
  const rise = (level: number) => 0.3 + floor * level + 1.55;
  for (let level = 0; level < floors; level += 1) {
    front.forEach((x, i) => {
      if (level > 0 || i !== doorAt) windowOn(w, x, rise(level), depth / 2, { shutters: door, flowers: true });
    });
    w.turned(2, () => front.forEach((x) => windowOn(w, x, rise(level), depth / 2, { shutters: door })));
    for (const side of [1, 3]) {
      const places = spread(Math.max(1, Math.floor((depth - 0.6) / 1.9)), depth - 0.6);
      w.turned(side, () => places.forEach((x) => windowOn(w, x, rise(level), width / 2, { shutters: door })));
    }
  }
  doorOn(w, front[doorAt], depth / 2, door);
  w.box([front[doorAt], 2.78, depth / 2 + 0.5], [2, 0.16, 1.1], roof, { material: 'tiles', bevel: 0.06, solid: true });
  for (const side of [-1, 1]) {
    w.slanted([front[doorAt] + side * 0.78, 2.45, depth / 2 + 0.36], [0.12, 0.12, 0.9], [-0.75, 0, 0], PAINT.white, { material: 'wood' });
  }
  for (const side of [1, 3]) w.turned(side, () => windowOn(w, 0, top + 0.72, width / 2 - 0.02, { width: 0.55, height: 0.55 }));

  const chimneyTop = ridge + 0.55;
  const chimney = (chimneyTop + top) / 2;
  w.box([width * 0.27, chimney, -depth * 0.16], [0.8, chimneyTop - top, 0.8], '#b5654a', { material: 'brick', solid: true, shade: [0.85, 1] });
  w.box([width * 0.27, chimneyTop, -depth * 0.16], [1, 0.22, 1], PAINT.stone, { material: 'stone', solid: true });
  w.box([width * 0.27, chimneyTop + 0.13, -depth * 0.16], [0.5, 0.12, 0.5], PAINT.iron, { bevel: 0.03 });
  return w.prop(position);
}

export interface TownhouseOptions {
  turn?: Turn;
  walls?: string;
  /** Stripes of the awning and the door. */
  accent?: string;
  /** 2 to 5. */
  floors?: number;
  /** 4.5 to 9. */
  width?: number;
}

/** A tall town building: a shop window under a striped awning, flats above, a flat roof to stand on. */
export function townhouse(position: Vec3, options: TownhouseOptions = {}): Prop {
  const { turn, walls = '#f08a6b', accent = '#2f7fd6' } = options;
  const floors = Math.round(within(options.floors ?? 3, 2, 5));
  const width = within(options.width ?? 5.5, 4.5, 9);
  const depth = 5;
  const w = new Workshop(turn);
  const ground = 3.4;
  const floor = 2.6;
  const top = ground + floor * (floors - 1);
  const face = depth / 2;

  w.box([0, 0.2, 0], [width + 0.2, 0.4, depth + 0.2], PAINT.darkStone, { material: 'stone', solid: true });
  w.box([0, ground / 2 + 0.03, 0], [width + 0.06, ground - 0.1, depth + 0.06], PAINT.white, { material: 'stone', solid: true, bevel: 0.03, shade: [0.84, 1] });
  w.box([0, (ground + top) / 2, 0], [width - 0.06, top - ground + 0.1, depth - 0.06], walls, { material: 'brick', solid: true, bevel: 0.03, shade: [0.9, 1.03] });
  w.box([0, ground, 0], [width + 0.24, 0.26, depth + 0.24], tone(walls, 0.8), { material: 'stone', bevel: 0.05 });

  const doorX = -width / 2 + 1.15;
  const glass = width - 2.75;
  const glassX = width / 2 - glass / 2 - 0.4;
  doorOn(w, doorX, face + 0.03, accent);
  w.box([glassX, 1.5, face], [glass + 0.3, 1.9, 0.3], accent, { material: 'wood', bevel: 0.04 });
  w.box([glassX, 1.55, face], [glass, 1.55, 0.38], PAINT.glass, { bevel: 0.02, shade: [0.75, 1.12], glow: PAINT.windowLight });
  for (const x of spread(Math.max(2, Math.round(glass / 1.1)), glass).slice(1)) {
    const post = x - glass / Math.max(2, Math.round(glass / 1.1)) / 2;
    w.box([glassX + post, 1.55, face], [0.1, 1.5, 0.46], accent, { material: 'wood', bevel: 0.02 });
  }
  const stripes = Math.round((width - 0.2) / 0.55);
  const stripe = (width - 0.2) / stripes;
  spread(stripes, width - 0.2).forEach((x, i) => {
    const paint = i % 2 ? PAINT.white : accent;
    w.slanted([x, 2.92, face + 0.55], [stripe - 0.004, 0.12, 1.2], [0.36, 0, 0], paint, { bevel: 0.015 });
    w.box([x, 2.58, face + 1.1], [stripe - 0.004, 0.3, 0.1], paint, { bevel: 0.04 });
  });
  w.solid([0, 3.06, face + 0.25], [width - 0.3, 0.18, 0.4], 'thin');
  w.solid([0, 2.84, face + 0.75], [width - 0.3, 0.14, 0.5], 'thin');

  const sides = [width / 2, depth / 2].map((half) => half - 0.03);
  for (let side = 0; side < 4; side += 1) {
    const along = side % 2 ? depth : width;
    const places = spread(Math.max(2, Math.floor((along - 0.4) / 1.6)), along - 0.4);
    w.turned(side, () => {
      for (let level = 1; level < floors; level += 1) {
        const y = ground + floor * (level - 1) + 1.4;
        places.forEach((x, i) => windowOn(w, x, y, sides[side % 2 ? 0 : 1], { flowers: side === 0 && (i + level) % 2 === 0 }));
      }
      if (side > 0) places.forEach((x) => windowOn(w, x, 1.75, sides[side % 2 ? 0 : 1] + 0.06));
    });
  }
  for (let level = 2; level < floors; level += 1) {
    w.box([0, ground + floor * (level - 1), 0], [width + 0.08, 0.16, depth + 0.08], PAINT.white, { material: 'stone', bevel: 0.03 });
  }

  w.box([0, top + 0.12, 0], [width + 0.5, 0.3, depth + 0.5], PAINT.white, { material: 'stone', bevel: 0.06, solid: true });
  for (const side of [-1, 1]) {
    w.box([0, top + 0.5, side * (depth / 2 + 0.05)], [width + 0.34, 0.56, 0.3], tone(walls, 0.88), { material: 'brick', solid: true });
    w.box([side * (width / 2 + 0.03), top + 0.48, 0], [0.3, 0.52, depth - 0.1], tone(walls, 0.88), { material: 'brick', solid: true });
  }
  w.box([width / 2 - 1.1, top + 0.7, -0.9], [1.3, 0.9, 1.3], PAINT.stone, { material: 'stone', solid: true, bevel: 0.08 });
  w.tube([width / 2 - 1.1, top + 1.18, -0.9], 0.42, 0.14, PAINT.iron, { segments: 12 });
  return w.prop(position);
}

export interface BarnOptions {
  turn?: Turn;
  walls?: string;
  roof?: string;
}

/** A farm barn with a broken roof, crossed doors and hay under the ridge. */
export function barn(position: Vec3, { turn, walls = '#cf3f36', roof = '#5b6478' }: BarnOptions = {}): Prop {
  const w = new Workshop(turn);
  const [width, depth, top] = [7, 8, 3.4];
  const face = depth / 2;
  w.box([0, 0.17, 0], [width + 0.2, 0.34, depth + 0.2], PAINT.darkStone, { material: 'stone', solid: true });
  w.box([0, top / 2 + 0.05, 0], [width, top - 0.1, depth], walls, { material: 'planks', solid: true, bevel: 0.03, shade: [0.82, 1.02] });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      w.box([x * (width / 2 - 0.1), top / 2 + 0.15, z * (face - 0.1)], [0.36, top - 0.32, 0.36], PAINT.white, { material: 'wood', bevel: 0.04 });
    }
  }
  w.turned(1, () =>
    gableRoof(w, {
      length: depth + 0.8,
      span: width + 0.8,
      y: top,
      steps: [0.18, 0.18, 0.18, 0.2, 0.55, 0.6, 0.62, 0.6],
      course: 0.38,
      color: roof,
      gable: walls,
      overhang: 0.42,
    })
  );
  // The same big doors at both ends: the barn looks finished from behind too
  for (const end of [0, 2]) {
    w.turned(end, () => {
      for (const side of [-1, 1]) {
        const x = side * 0.86;
        w.box([x, 1.52, face], [1.62, 2.76, 0.26], tone(walls, 0.8), { material: 'planks', bevel: 0.03 });
        for (const y of [0.28, 1.52, 2.76]) w.box([x, y, face], [1.58, 0.2, 0.36], PAINT.white, { material: 'wood', bevel: 0.03 });
        for (const edge of [-0.74, 0.74]) w.box([x + edge, 1.52, face], [0.18, 2.7, 0.4], PAINT.white, { material: 'wood', bevel: 0.03 });
        for (const y of [0.88, 2.16]) {
          w.slanted([x, y, face + 0.13], [1.72, 0.14, 0.06], [0, 0, side * (y < 1 ? 0.69 : -0.69)], PAINT.white, { material: 'wood', bevel: 0.01 });
        }
      }
      w.box([0, 4.15, face], [1.5, 1.3, 0.22], PAINT.white, { material: 'wood', bevel: 0.03 });
      w.box([0, 4.12, face], [1.2, 1.06, 0.28], '#5a2a24', { bevel: 0.02 });
      w.box([0, 3.82, face + 0.08], [1.1, 0.5, 0.36], PAINT.hay, { bevel: 0.1, shade: [0.85, 1.05] });
      w.box([0, 5, face + 0.2], [0.18, 0.18, 0.75], PAINT.darkWood, { material: 'wood' });
    });
  }
  for (const side of [1, 3]) {
    w.turned(side, () => spread(3, depth - 1).forEach((x) => windowOn(w, x, 1.9, width / 2, { width: 0.95, height: 0.95 })));
  }
  return w.prop(position);
}

export interface WindmillOptions {
  turn?: Turn;
  walls?: string;
  /** Cap and door. */
  roof?: string;
  sails?: string;
}

/** A windmill; its sails stand still. */
export function windmill(position: Vec3, options: WindmillOptions = {}): Prop {
  const { turn, walls = '#fff4dc', roof = '#c8603c', sails = '#fbf6ea' } = options;
  const w = new Workshop(turn);
  w.box([0, 0.12, 0], [5, 0.24, 5], PAINT.stone, { material: 'stone', solid: true, bevel: 0.08 });
  w.tube([0, 0.7, 0], 2.3, 1, PAINT.darkStone, { material: 'stone', segments: 8, yaw: Math.PI / 8, topRadius: 2.2, solid: true, shade: [0.85, 1] });
  const radii = [2.12, 1.94, 1.76, 1.58];
  radii.slice(0, 3).forEach((radius, i) => {
    w.tube([0, 1.9 + i * 1.6, 0], radius, 1.64, walls, {
      material: 'stone',
      segments: 8,
      yaw: Math.PI / 8,
      topRadius: radii[i + 1],
      bevel: 0.01,
      solid: true,
      shade: [0.9 + i * 0.03, 0.94 + i * 0.03],
    });
    w.tube([0, 2.7 + i * 1.6, 0], radii[i + 1] + 0.1, 0.18, PAINT.wood, { material: 'wood', segments: 8, yaw: Math.PI / 8 });
  });
  w.tube([0, 6.35, 0], 2, 0.7, roof, { material: 'tiles', segments: 8, yaw: Math.PI / 8, topRadius: 1.7, solid: true });
  w.tube([0, 7.2, 0], 1.72, 1, tone(roof, 1.08), { material: 'tiles', segments: 8, yaw: Math.PI / 8, topRadius: 0.7, solid: true });
  w.tube([0, 7.85, 0], 0.3, 0.4, PAINT.gold, { segments: 8, topRadius: 0.1 });
  doorOn(w, 0, 2.06, roof);
  w.turned(2, () => windowOn(w, 0, 2.1, 1.9));
  for (const side of [1, 3]) w.turned(side, () => windowOn(w, 0, 3.9, 1.72, { flowers: true }));

  const [hubY, hubZ] = [5.9, 2.45];
  w.rod([0, hubY, 2], 0.22, 1.2, PAINT.darkWood, [Math.PI / 2, 0, 0], 10, 'wood');
  w.box([0, hubY, hubZ + 0.1], [0.62, 0.62, 0.34], PAINT.gold, { bevel: 0.1 });
  for (let i = 0; i < 4; i += 1) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    const at = (along: number, across: number, z: number): Vec3 => [
      along * Math.cos(angle) - across * Math.sin(angle),
      hubY + along * Math.sin(angle) + across * Math.cos(angle),
      hubZ + z,
    ];
    w.slanted(at(1.85, 0, 0.02), [3.5, 0.17, 0.16], [0, 0, angle], PAINT.darkWood, { material: 'wood' });
    w.slanted(at(2.2, 0.46, 0), [2.6, 0.76, 0.07], [0, 0, angle], sails, { bevel: 0.02 });
    for (const along of [0.98, 1.8, 2.65, 3.42]) {
      w.slanted(at(along, 0.44, 0), [0.1, 0.9, 0.13], [0, 0, angle], PAINT.wood, { material: 'wood', bevel: 0.02 });
    }
    w.slanted(at(2.2, 0.86, 0), [2.62, 0.1, 0.12], [0, 0, angle], PAINT.wood, { material: 'wood', bevel: 0.02 });
    for (const along of [0.7, 1.3, 1.9, 2.5, 3.1]) w.solid(at(along, 0.2, 0), [0.4, 0.4, 0.1], 'thin');
  }
  return w.prop(position);
}

export interface LighthouseOptions {
  turn?: Turn;
  walls?: string;
  /** Stripes, cap and door. */
  stripes?: string;
}

export function lighthouse(position: Vec3, { turn, walls = '#ffffff', stripes = '#e5484d' }: LighthouseOptions = {}): Prop {
  const w = new Workshop(turn);
  w.box([0, 0.15, 0], [4.8, 0.3, 4.8], PAINT.stone, { material: 'stone', solid: true, bevel: 0.1 });
  w.tube([0, 0.65, 0], 2.1, 0.8, PAINT.darkStone, { material: 'stone', segments: 20, topRadius: 2, solid: true });
  const bands = 5;
  const radius = (level: number) => 1.8 - level * 0.13;
  for (let i = 0; i < bands; i += 1) {
    w.tube([0, 1.7 + i * 1.4, 0], radius(i), 1.4, i % 2 ? stripes : walls, {
      material: 'stone',
      segments: 20,
      topRadius: radius(i + 1),
      bevel: 0.01,
      solid: true,
      shade: i === 0 ? [0.86, 1] : [0.94, 1],
    });
  }
  const deck = 8.1;
  w.tube([0, deck - 0.2, 0], 1.25, 0.5, PAINT.stone, { material: 'stone', segments: 20, topRadius: 1.75 });
  w.tube([0, deck + 0.12, 0], 1.95, 0.24, PAINT.iron, { segments: 20, solid: true });
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2;
    w.tube([Math.cos(angle) * 1.78, deck + 0.6, Math.sin(angle) * 1.78], 0.05, 0.8, PAINT.white, { segments: 6 });
    const middle = angle + Math.PI / 12;
    w.box([Math.cos(middle) * 1.72, deck + 1, Math.sin(middle) * 1.72], [0.09, 0.1, 0.97], PAINT.white, { yaw: -middle, bevel: 0.02 });
  }
  w.tube([0, deck + 0.45, 0], 1.05, 0.5, stripes, { material: 'stone', segments: 8, yaw: Math.PI / 8, solid: true });
  w.tube([0, deck + 1.3, 0], 0.86, 1.3, PAINT.light, {
    segments: 8,
    yaw: Math.PI / 8,
    solid: true,
    shade: [1, 1.15],
    glow: PAINT.lampLight,
    lightReach: 16,
  });
  for (let i = 0; i < 8; i += 1) {
    const angle = Math.PI / 8 + (i * Math.PI) / 4;
    w.box([Math.cos(angle) * 0.88, deck + 1.3, Math.sin(angle) * 0.88], [0.12, 1.32, 0.12], PAINT.iron, { yaw: -angle, bevel: 0.02 });
  }
  w.tube([0, deck + 2.04, 0], 1.3, 0.2, stripes, { segments: 16, solid: true });
  w.tube([0, deck + 2.6, 0], 1.18, 1, tone(stripes, 1.08), { material: 'tiles', segments: 16, topRadius: 0.2 });
  w.box([0, deck + 3.2, 0], [0.3, 0.3, 0.3], PAINT.gold, { bevel: 0.1 });
  doorOn(w, 0, 1.86, stripes);
  w.turned(2, () => windowOn(w, 0, 2.06, 1.68, { width: 0.6, height: 0.8 }));
  for (const [side, y, wall] of [[0, 4.6, 1.42], [1, 3.6, 1.52], [2, 5.9, 1.3], [3, 5, 1.38]]) {
    w.turned(side, () => windowOn(w, 0, y, wall, { width: 0.5, height: 0.75 }));
  }
  return w.prop(position);
}
