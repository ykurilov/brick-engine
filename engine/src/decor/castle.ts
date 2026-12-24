import type { Vec3 } from '../scenery/blockBuilder';
import type { Prop } from '../scene/sceneDescription';
import { flagOn, PAINT, spread } from './parts';
import { tone, within, Workshop, type Turn } from './workshop';

const STONE = '#b9bcc6';

export interface TowerOptions {
  turn?: Turn;
  walls?: string;
  flag?: string;
  /** Of the walls, 5 to 14. */
  height?: number;
}

/** A round castle tower with battlements and a flag. */
export function tower(position: Vec3, options: TowerOptions = {}): Prop {
  const { turn, walls = STONE, flag = '#e5484d' } = options;
  const height = within(options.height ?? 8, 5, 14);
  const w = new Workshop(turn);
  const round = { segments: 20, bevel: 0.03 };
  const dark = tone(walls, 0.82);
  w.box([0, 0.15, 0], [5.2, 0.3, 5.2], dark, { material: 'stone', solid: true, bevel: 0.1 });
  w.tube([0, 0.75, 0], 2.4, 1, dark, { material: 'stone', ...round, topRadius: 2.25, solid: true, shade: [0.85, 1] });
  w.tube([0, (height + 1) / 2, 0], 2.1, height - 1, walls, { material: 'stone', ...round, solid: true, shade: [0.88, 1.02] });
  w.tube([0, height * 0.52, 0], 2.18, 0.28, dark, { material: 'stone', ...round });

  w.tube([0, height + 0.05, 0], 2.1, 0.5, dark, { material: 'stone', ...round, topRadius: 2.6 });
  w.tube([0, height + 0.5, 0], 2.62, 0.46, walls, { material: 'stone', ...round, solid: true });
  for (let i = 0; i < 8; i += 1) {
    const angle = ((i + 0.5) / 8) * Math.PI * 2;
    const at: Vec3 = [Math.cos(angle) * 2.32, height + 1.1, Math.sin(angle) * 2.32];
    w.box(at, [0.54, 0.82, 1], walls, { material: 'stone', yaw: -angle, bevel: 0.07 });
    w.box([at[0], at[1] + 0.42, at[2]], [0.64, 0.14, 1.1], dark, { material: 'stone', yaw: -angle, bevel: 0.04 });
    w.solid(at, [0.6, 0.98, 0.6]);
  }

  w.box([0, 1.45, 2.06], [1.66, 2.6, 0.62], dark, { material: 'stone', bevel: 0.06 });
  w.box([0, 1.4, 2.12], [1.2, 2.2, 0.62], PAINT.darkWood, { material: 'planks', bevel: 0.03, shade: [0.85, 1.05] });
  for (const y of [0.85, 1.95]) w.box([0, y, 2.16], [1.24, 0.14, 0.62], PAINT.iron, { bevel: 0.03 });
  w.box([0.4, 1.4, 2.46], [0.12, 0.2, 0.12], PAINT.gold, { bevel: 0.04 });
  for (const level of height > 9 ? [0.4, 0.75] : [0.68]) {
    for (let side = 0; side < 4; side += 1) {
      w.turned(side, () => {
        const y = height * level + (side % 2) * 0.5 + 0.3;
        w.box([0, y, 2.02], [0.72, 1.36, 0.3], dark, { material: 'stone', bevel: 0.05 });
        w.box([0, y, 2.06], [0.36, 1, 0.3], '#2b2f3a', { bevel: 0.02 });
      });
    }
  }
  flagOn(w, [0, height + 0.7, 0], 3.2, flag);
  w.solid([0, height + 2.3, 0], [0.12, 3.2, 0.12], 'thin');
  return w.prop(position);
}

export interface CastleWallOptions {
  turn?: Turn;
  walls?: string;
  /** Along X, 4 to 30. */
  length?: number;
  /** Of the walkway, 2.5 to 8; at least 4 with a gate. */
  height?: number;
  /** An open gateway in the middle, 3 metres wide. */
  gate?: boolean;
  /** Banners at the gate. */
  banners?: string;
}

/** A castle wall with a walkway behind the battlements. */
export function castleWall(position: Vec3, options: CastleWallOptions = {}): Prop {
  const { turn, walls = STONE, gate = false, banners = '#e5484d' } = options;
  const length = within(options.length ?? 8, gate ? 7 : 4, 30);
  const height = within(options.height ?? 4, gate ? 4 : 2.5, 8);
  const thick = 2;
  const dark = tone(walls, 0.82);
  const w = new Workshop(turn);
  const opening = 3;
  const arch = 3.1;

  const pieces: [number, number][] = gate
    ? [-1, 1].map((side) => [(side * (length + opening)) / 4, (length - opening) / 2])
    : [[0, length]];
  for (const [x, long] of pieces) {
    w.box([x, 0.3, 0], [long, 0.6, thick + 0.3], dark, { material: 'stone', solid: true, bevel: 0.08, shade: [0.82, 1] });
    w.box([x, height / 2, 0], [long - 0.06, height - 0.1, thick], walls, { material: 'stone', solid: true, bevel: 0.04, shade: [0.84, 1.02] });
  }
  if (gate) {
    w.box([0, (height + arch) / 2 - 0.03, 0], [opening + 0.1, height - arch - 0.04, thick - 0.06], walls, { material: 'stone', solid: true, bevel: 0.03 });
    for (const side of [-1, 1]) {
      const post = side * (opening / 2 + 0.3);
      w.box([post, 1.65, 0], [0.66, 3.3, thick + 0.46], dark, { material: 'stone', solid: true, bevel: 0.07, shade: [0.85, 1] });
      w.box([side * (opening / 2 - 0.24), arch - 0.2, 0], [0.5, 0.42, thick + 0.2], dark, { material: 'stone', solid: true, bevel: 0.06 });
      for (const face of [1, -1]) {
        w.box([side * (opening / 2 + 1.05), height - 1.15, face * (thick / 2 + 0.08)], [0.7, 1.7, 0.1], banners, { bevel: 0.02 });
        w.box([side * (opening / 2 + 1.05), height - 1, face * (thick / 2 + 0.12)], [0.3, 0.3, 0.1], PAINT.gold, { bevel: 0.03 });
        w.box([side * (opening / 2 + 1.05), height - 0.28, face * (thick / 2 + 0.1)], [0.86, 0.1, 0.16], PAINT.darkWood, { material: 'wood', bevel: 0.02 });
      }
    }
    w.box([0, arch + 0.2, 0], [opening + 1.4, 0.46, thick + 0.56], dark, { material: 'stone', solid: true, bevel: 0.08 });
    // The raised grating
    for (const x of spread(5, 2.4)) w.box([x, arch - 0.28, 0], [0.12, 0.7, 0.14], PAINT.iron, { bevel: 0.03 });
    w.box([0, arch - 0.3, 0], [2.6, 0.12, 0.2], PAINT.iron, { bevel: 0.03 });
  }

  w.box([0, height + 0.1, 0], [length, 0.36, thick + 0.4], walls, { material: 'stone', bevel: 0.06, solid: true });
  const teeth = Math.max(2, Math.round(length / 1.6));
  for (const side of [-1, 1]) {
    w.box([0, height + 0.42, side * (thick / 2 + 0.04)], [length - 0.04, 0.36, 0.34], walls, { material: 'stone', solid: true, bevel: 0.04 });
    for (const x of spread(teeth, length)) {
      w.box([x, height + 0.92, side * (thick / 2 + 0.04)], [0.86, 0.74, 0.4], walls, { material: 'stone', solid: true, bevel: 0.06 });
      w.box([x, height + 1.31, side * (thick / 2 + 0.04)], [0.96, 0.13, 0.5], dark, { material: 'stone', bevel: 0.04 });
    }
  }
  return w.prop(position);
}
