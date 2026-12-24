import type { Vec3 } from '../scenery/blockBuilder';
import type { Prop } from '../scene/sceneDescription';
import { PAINT } from './parts';
import { tone, Workshop, type Turn } from './workshop';

export interface TentOptions {
  turn?: Turn;
  cloth?: string;
  /** The band along the ridge and the flaps. */
  trim?: string;
}

/** A ridge tent with its entrance at the front. */
export function tent(position: Vec3, { turn, cloth = '#f59a3c', trim = PAINT.white }: TentOptions = {}): Prop {
  const w = new Workshop(turn);
  const [half, height, long] = [1.6, 2.3, 1.9];
  w.box([0, 0.08, 0], [half * 2 + 0.3, 0.16, long * 2 + 0.3], tone(cloth, 0.62), { solid: true });
  const slope = (x: number, y: number, z: number): Vec3[] => [[-x, 0.14, z], [x, 0.14, z], [0, y, z]];
  w.hull([...slope(half, height, long), ...slope(half, height, -long)], cloth, [0.84, 1.04]);
  for (const z of [-1.2, 0, 1.2]) w.hull([...slope(half + 0.05, height + 0.07, z - 0.14), ...slope(half + 0.05, height + 0.07, z + 0.14)], trim, [0.88, 1]);
  // Dark inside with the flaps thrown open
  w.hull([...slope(0.95, 1.85, long + 0.03), ...slope(0.95, 1.85, long - 0.3)], '#4a2c22', [0.8, 1]);
  for (const side of [-1, 1]) {
    w.hull(
      [[side * 0.98, 0.16, long + 0.02], [side * 1.5, 0.16, long + 0.1], [0, 1.95, long + 0.02], [side * 0.98, 0.16, long + 0.2], [side * 0.9, 0.95, long + 0.14]],
      trim
    );
    w.rod([0, height + 0.04, side * long], 0.07, 0.5, PAINT.darkWood, [Math.PI / 2, 0, 0], 8, 'wood');
    w.box([0, 1.2, side * (long + 0.16)], [0.11, 2.3, 0.11], PAINT.darkWood, { material: 'wood', bevel: 0.03 });
  }
  const slices = 7;
  for (let i = 0; i < slices; i += 1) {
    const rise = (height - 0.14) / slices;
    w.solid([0, 0.14 + rise * (i + 0.5) + 0.06, 0], [half * 2 * (1 - (i + 0.6) / slices), rise + 0.12, long * 2]);
  }
  return w.prop(position);
}

export interface CampfireOptions {
  stones?: string;
  flame?: string;
}

/** Burning logs in a ring of stones. It does no harm: that is for the game to decide. */
export function campfire(position: Vec3, { stones = '#9a9ba3', flame = '#ff8a1f' }: CampfireOptions = {}): Prop {
  const w = new Workshop();
  w.tube([0, 0.08, 0], 0.98, 0.16, '#4b4038', { segments: 16 });
  w.roundSolid([0, 0.08, 0], 0.96, 0.16, 'thin');
  for (let i = 0; i < 9; i += 1) {
    const angle = (i / 9) * Math.PI * 2;
    const size = 0.34 + (i % 3) * 0.05;
    const at: Vec3 = [Math.cos(angle) * 0.92, size * 0.45, Math.sin(angle) * 0.92];
    w.box(at, [size, size * 0.9, size * 1.35], tone(stones, 0.9 + (i % 3) * 0.08), { material: 'rock', yaw: -angle, bevel: 0.1, shade: [0.8, 1.05] });
    w.solid(at, [size * 1.05, size * 0.9, size * 1.05], 'thin');
  }
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2 + 0.3;
    w.slanted([Math.cos(angle) * 0.33, 0.46, -Math.sin(angle) * 0.33], [1.05, 0.2, 0.2], [0, angle, -0.86], tone(PAINT.darkWood, i % 2 ? 1.15 : 0.95), { material: 'wood', bevel: 0.05 });
  }
  w.solid([0, 0.65, 0], [0.5, 1.3, 0.5], 'thin');
  const tongue = (x: number, z: number, radius: number, height: number, color: string, yaw: number, lightReach?: number) => {
    const style = { segments: 6, yaw, bevel: 0.01, glow: color };
    w.tube([x, 0.36 + height * 0.16, z], radius * 0.62, height * 0.32, color, { ...style, topRadius: radius });
    w.tube([x, 0.36 + height * 0.66, z], radius, height * 0.68, color, { ...style, topRadius: 0.02, shade: [1, 1.2], lightReach });
  };
  tongue(0, 0, 0.42, 1.5, flame, 0, 9);
  tongue(0.24, 0.16, 0.26, 0.95, '#ffb52e', 0.5);
  tongue(-0.25, 0.12, 0.24, 1.05, '#ffcf3a', 0.9);
  tongue(0.02, -0.27, 0.25, 0.85, '#ffb52e', 0.2);
  tongue(0.03, 0.3, 0.17, 0.7, '#fff0a8', 0.4);
  return w.prop(position);
}
