import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { STUD_HEIGHT, soleRise } from '../scenery/studs';
import type { SceneDescription } from './sceneDescription';
import { getSceneModel } from './sceneModel';

/** A lawn and a plastic block beside it, both with the surface at height 1. */
const scene = (changes: Partial<SceneDescription> = {}): SceneDescription => ({
  spawn: { position: [0, 2.2, 0], heading: 0 },
  platforms: [
    { id: 'lawn', position: [0, 0, 0], size: [10, 2, 10], color: '#4caf50', surface: 'grass' },
    { id: 'block', position: [20, 0, 0], size: [10, 2, 10], color: '#ff9800' },
  ],
  ...changes,
});

const boxOf = (geometries: THREE.BufferGeometry[]) =>
  geometries.reduce((box, geometry) => {
    geometry.computeBoundingBox();
    return box.union(geometry.boundingBox!);
  }, new THREE.Box3());

describe('the surface of platforms', () => {
  it('is smooth, and everybody stands right on it', () => {
    const { lawns, chunks } = getSceneModel(scene());
    expect(boxOf([...lawns, ...chunks.map(([finest]) => finest)]).max.y).toBeCloseTo(1);
    expect(soleRise(scene())).toBe(0);
  });

  it('draws grass apart from plastic', () => {
    const { lawns, chunks } = getSceneModel(scene());
    expect(boxOf(lawns).max.x).toBeCloseTo(5);
    expect(boxOf(chunks.map(([finest]) => finest)).min.x).toBeCloseTo(15);
  });

  it('has studs on everything when the scene asks for them', () => {
    const { lawns, chunks } = getSceneModel(scene({ studs: true }));
    expect(lawns).toEqual([]);
    const box = boxOf(chunks.map(([finest]) => finest));
    expect(box.max.y).toBeCloseTo(1 + STUD_HEIGHT);
    expect(box.min.x).toBeCloseTo(-5);
    expect(soleRise(scene({ studs: true }))).toBe(STUD_HEIGHT);
  });

  it('keeps the trays of the dangers low: there are no studs to hide them', () => {
    const { chunks } = getSceneModel(
      scene({
        springs: [{ id: 'spring', position: [22, 1, 2] }],
        lava: [{ id: 'lava', position: [18, 1.25, 2], size: [2, 0.5, 2] }],
        saws: [{ id: 'saw', position: [20, 1.6, -2], amplitude: 2, speed: 1 }],
      })
    );
    expect(boxOf(chunks.map(([finest]) => finest)).max.y).toBeLessThan(1.1);
  });

  it('shades the sides of a hill, but neither its top nor the flat ground', () => {
    const { lawns } = getSceneModel(scene({ hills: [{ position: [0, 1, 0], size: [8, 1, 8] }] }));
    const own = new THREE.Color('#4caf50').g;
    const greens = lawns.flatMap((lawn) => {
      const [position, normal, color] = ['position', 'normal', 'color'].map((name) => lawn.getAttribute(name));
      return Array.from({ length: position.count }, (_, i) => ({
        fromMiddle: Math.hypot(position.getX(i), position.getZ(i)),
        isTop: position.getY(i) >= 1 - 1e-6 && normal.getY(i) > 0.5,
        green: color.getY(i) / own,
      })).filter(({ isTop }) => isTop);
    });
    const between = (from: number, to: number) => greens.filter(({ fromMiddle }) => fromMiddle >= from && fromMiddle <= to).map(({ green }) => green);
    expect(Math.max(...between(1.8, 2.2))).toBeLessThan(0.85);
    expect(Math.min(...between(0, 0.3))).toBeGreaterThanOrEqual(1);
    for (const green of between(5.6, 9)) expect(green).toBeCloseTo(1);
  });
});
