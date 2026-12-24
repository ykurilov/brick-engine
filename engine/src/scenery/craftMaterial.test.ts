import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PlasticMesh } from '../scene/plasticMesh';
import { Workshop } from '../decor/workshop';
import { BlockBuilder, type Vec3 } from './blockBuilder';

const plain = { color: '#aa8866', bevel: 0.05 };

/** Distances between neighbouring vertices: the same on the shape and in its pattern when nothing is stretched. */
function lengthsOf(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, from: number) {
  const at = (i: number) => new THREE.Vector3(attribute.getComponent(i, from), attribute.getComponent(i, from + 1), attribute.getComponent(i, from + 2));
  return Array.from({ length: attribute.count - 1 }, (_, i) => at(i).distanceTo(at(i + 1)));
}

describe('materials of shapes', () => {
  it('leave shapes without a material smooth', () => {
    const blocks = new BlockBuilder();
    blocks.box([0, 1, 0], [1, 1, 1], plain).tube([0, 3, 0], 0.5, 1, plain).mesh(new THREE.SphereGeometry(1), [0, 5, 0], [1, 1, 1], plain);
    expect(blocks.build().hasAttribute('craft')).toBe(false);
  });

  it('do not change the shape itself', () => {
    const smooth = new BlockBuilder().box([1, 2, 3], [2, 1, 4], { ...plain, yaw: 0.4 }).build();
    const stone = new BlockBuilder().box([1, 2, 3], [2, 1, 4], { ...plain, yaw: 0.4, material: 'stone' }).build();
    for (const name of ['position', 'normal', 'color']) {
      expect([...stone.getAttribute(name).array]).toEqual([...smooth.getAttribute(name).array]);
    }
  });

  it('turn and tilt together with the shape, without stretching', () => {
    for (const quarters of [0, 90, 180, 270] as const) {
      const w = new Workshop(quarters);
      w.slanted([1, 2, 0], [3, 0.2, 0.4], [0.3, 0.5, 0.7], '#aa8866', { material: 'wood' });
      w.box([0, 1, 2], [1, 2, 0.5], '#aa8866', { material: 'planks', yaw: 0.3 });
      const blocks = new BlockBuilder();
      w.prop([0, 0, 0]).draw(blocks);
      const geometry = blocks.build();
      const onShape = lengthsOf(geometry.getAttribute('position'), 0);
      const inPattern = lengthsOf(geometry.getAttribute('craft'), 1);
      const perBox = geometry.getAttribute('position').count / 2;
      onShape.forEach((length, i) => {
        if (i !== perBox - 1) expect(inPattern[i]).toBeCloseTo(length, 4);
      });
    }
  });

  it('stay with their own shape in the common geometry of a scene', () => {
    const mesh = new PlasticMesh();
    mesh.add(new BlockBuilder().box([0, 0, 0], [1, 1, 1], plain).build());
    mesh.add(new BlockBuilder().box([0, 0, 0], [1, 1, 1], { ...plain, material: 'brick' }).build());
    mesh.add(new BlockBuilder().box([0, 0, 0], [1, 1, 1], plain).build());
    const craft = mesh.build().getAttribute('craft');
    const isCrafted = Array.from({ length: craft.count }, (_, i) => craft.getX(i) > 0);
    expect(craft.count).toBe(72);
    expect(isCrafted.indexOf(true)).toBe(24);
    expect(isCrafted.lastIndexOf(true)).toBe(47);
  });

  it('give a code that a 32-bit number keeps exactly', () => {
    const size: Vec3 = [40, 40, 40];
    const blocks = new BlockBuilder();
    for (let i = 0; i < 70; i += 1) blocks.tube([0, 0, 0], 40, size[1], { color: '#ffffff', material: 'tiles' });
    const craft = blocks.build().getAttribute('craft');
    for (let i = 0; i < craft.count; i += 1) {
      expect(Number.isInteger(craft.getX(i))).toBe(true);
      expect(craft.getX(i)).toBeLessThan(2 ** 24);
    }
  });
});
