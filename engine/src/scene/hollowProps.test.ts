import { describe, expect, it } from 'vitest';
import type { BlockBuilder, Vec3 } from '../scenery/blockBuilder';
import { findHollowProps } from './hollowProps';
import type { Prop, SceneDescription } from './sceneDescription';

const meadow = (...props: Prop[]): SceneDescription => ({
  spawn: { position: [0, 2.2, 25], heading: 0 },
  platforms: [{ id: 'meadow', position: [0, 0, 0], size: [60, 2, 60], color: '#4caf50' }],
  props,
});
const thing = (draw: (blocks: BlockBuilder) => void, solids?: Prop['solids']): Prop => ({ position: [3, 1, -2], draw, solids });
const PAINT = { color: '#ffffff' };
const block = (center: Vec3, size: Vec3) => ({ position: center, size });

describe('things the hero walks into', () => {
  it('are found where the solids are narrower than the picture', () => {
    const tower = (b: BlockBuilder) => b.tube([0, 0.4, 0], 3.2, 0.8, PAINT).tube([0, 7, 0], 2.6, 13, PAINT);
    const found = findHollowProps(meadow(thing(tower, [block([0, 7, 0], [4.4, 14, 4.4])])));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('props[0] (x 3, z -2)');
  });

  it('are found where nothing is solid at all', () => {
    expect(findHollowProps(meadow(thing((b) => b.box([0, 1, 0], [2, 2, 2], PAINT))))).toHaveLength(1);
  });

  it('are not things as solid as they look', () => {
    expect(findHollowProps(meadow(thing((b) => b.box([0, 1, 0], [2, 2, 2], PAINT), [block([0, 1, 0], [2, 2, 2])])))).toEqual([]);
  });

  it('are not thin, low, high or soft on purpose', () => {
    const free: Prop[] = [
      thing((b) => b.box([0, 1, 0], [2, 1, 0.06], PAINT)),
      thing((b) => b.box([0, 0.1, 0], [3, 0.2, 3], PAINT)),
      thing((b) => b.box([0, 3.5, 0], [3, 2, 3], PAINT)),
      thing((b) => b.box([0, 1, 0], [2, 2, 2], { ...PAINT, soft: true })),
      thing((b) => b.box([0, 1, 0], [2, 2, 2], { ...PAINT, sway: 0.1 })),
      thing((b) => b.box([0, 1, 0], [2, 2, 2], PAINT), []),
    ];
    for (const prop of free) expect(findHollowProps(meadow(prop))).toEqual([]);
  });

  it('are still found next to a soft part', () => {
    const bush = (b: BlockBuilder) => b.box([3, 1, 0], [2, 2, 2], { ...PAINT, soft: true }).box([0, 1, 0], [2, 2, 2], PAINT);
    expect(findHollowProps(meadow(thing(bush)))).toHaveLength(1);
  });

  it('are looked for on hills too', () => {
    const scene = { ...meadow(thing((b) => b.box([0, 1, 0], [2, 2, 2], PAINT), [block([0, 1, 0], [0.8, 2, 0.8])])), hills: [{ position: [3, 1, -2] as Vec3, size: [16, 2, 16] as Vec3 }] };
    expect(findHollowProps(scene)).toHaveLength(1);
  });
});
