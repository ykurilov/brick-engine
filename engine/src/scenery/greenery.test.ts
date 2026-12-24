import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from './blockBuilder';
import { bush, flower, grassTuft, tree } from './greenery';
import { PlantBuilder } from './plantBuilder';
import { createSeededRandom, type SeededRandom } from './seededRandom';

type Grow = (b: PlantBuilder, base: Vec3, scale: number, random: SeededRandom) => void;

function grown(grow: Grow, base: Vec3, scale: number, { seed = 1, distance = 0 } = {}) {
  const b = new PlantBuilder();
  b.distance = distance;
  grow(b, base, scale, createSeededRandom(seed));
  const geometry = b.build();
  geometry.computeBoundingBox();
  return { geometry, box: geometry.boundingBox!, triangles: geometry.getIndex()!.count / 3 };
}

const inGarden: Grow = (b, base, scale, random) => tree(b, base, scale, random, false);
const bushInGarden: Grow = (b, base, scale, random) => bush(b, base, scale, random, false);
/** Among them there are leafy trees and firs. */
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

describe('plants', () => {
  it('trees keep to the size the camera and the course count on', () => {
    for (const seed of SEEDS) {
      const { box } = grown(inGarden, [3, 1, -7], 1.2, { seed });
      expect(box.max.y - 1).toBeLessThan(5.2 * 1.2);
      expect(box.max.y - 1).toBeGreaterThan(4.3 * 1.2);
      expect(Math.max(box.max.x - 3, 3 - box.min.x, box.max.z + 7, -7 - box.min.z)).toBeLessThan(2.15 * 1.2);
    }
  });

  it('nothing but the trunk hangs lower than the head of the hero', () => {
    for (const seed of SEEDS) {
      const { geometry } = grown(inGarden, [0, 0, 0], 1, { seed });
      const position = geometry.getAttribute('position');
      const isFir = Array.from({ length: position.count }, (_, i) => i).some((i) => position.getY(i) < 1.2 && position.getY(i) > 0.6 && Math.hypot(position.getX(i), position.getZ(i)) > 0.8);
      if (isFir) continue;
      for (let i = 0; i < position.count; i += 1) {
        if (position.getY(i) < 1.6 && position.getY(i) > 0.7) expect(Math.hypot(position.getX(i), position.getZ(i))).toBeLessThan(0.75);
      }
    }
  });

  it('everything is rooted in the ground', () => {
    for (const grow of [inGarden, bushInGarden, flower, grassTuft]) {
      const { box } = grown(grow, [0, 5, 0], 1);
      expect(box.min.y).toBeLessThan(5);
      expect(box.min.y).toBeGreaterThan(4.5);
    }
    const { box } = grown(bushInGarden, [0, 0, 0], 1);
    expect(box.max.y).toBeLessThan(1.3);
    expect(Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z)).toBeLessThan(1.35);
  });

  it('costs little, and less from afar', () => {
    const cost = (grow: Grow, distance = 0) => Math.max(...SEEDS.map((seed) => grown(grow, [0, 0, 0], 1, { seed, distance }).triangles));
    expect(cost(inGarden)).toBeLessThan(900);
    expect(cost(inGarden, 120)).toBeLessThan(260);
    expect(cost(bushInGarden)).toBeLessThan(420);
    expect(cost(flower)).toBeLessThan(90);
    expect(cost(flower, 60)).toBeLessThan(50);
    expect(cost(grassTuft)).toBeLessThan(60);
  });

  it('neighbours differ, and the same place always grows the same plant', () => {
    const points = (base: Vec3) => {
      const { geometry } = grown(inGarden, base, 1, { seed: 3 });
      return [...geometry.translate(-base[0], 0, 0).getAttribute('position').array].map((v) => v.toFixed(3)).join();
    };
    expect(points([0, 0, 0])).toBe(points([0, 0, 0]));
    expect(points([0, 0, 0])).not.toBe(points([4, 0, 0]));
  });

  it('asks the shared random as many questions as the island expects, at any distance', () => {
    const after = (grow: Grow, distance: number, seed: number) => {
      const b = new PlantBuilder();
      b.distance = distance;
      const random = createSeededRandom(seed);
      let asked = 0;
      const counting = Object.fromEntries(
        Object.entries(random).map(([name, ask]) => [name, (...args: unknown[]) => { asked += 1; return (ask as (...a: unknown[]) => unknown)(...args); }])
      ) as unknown as SeededRandom;
      grow(b, [0, 0, 0], 1, counting);
      return asked;
    };
    const firs = new Set(SEEDS.map((seed) => after(tree, 0, seed)));
    expect([...firs].sort()).toEqual([2, 5]);
    for (const distance of [0, 200]) {
      expect(after(bush, distance, 1)).toBe(1);
      expect(after(flower, distance, 1)).toBe(3);
      expect(after(grassTuft, distance, 1)).toBe(12);
    }
  });

  it('has no broken corners', () => {
    for (const grow of [tree, bush, flower, grassTuft]) {
      for (const name of ['position', 'normal', 'color', 'uv', 'sway']) {
        const { array } = grown(grow as Grow, [1, 2, 3], 1).geometry.getAttribute(name) as THREE.BufferAttribute;
        expect([...array].every(Number.isFinite)).toBe(true);
      }
    }
  });
});
