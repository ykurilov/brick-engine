import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK } from '../character/look';
import type { Vec3 } from '../scenery/blockBuilder';
import { checkScene } from './checkScene';
import { getLand } from './land';
import { drawProps } from './drawnThings';
import type { Prop, SceneDescription } from './sceneDescription';
import { getSceneModel } from './sceneModel';

const GRASS = '#4caf50';
/** A meadow with its surface at height 1 and a terrace at height 3 behind it. */
const country = (changes: Partial<SceneDescription> = {}): SceneDescription => ({
  spawn: { position: [0, 2.2, 14], heading: Math.PI },
  platforms: [
    { id: 'meadow', position: [0, 0, 0], size: [40, 2, 40], color: GRASS, surface: 'grass' },
    { id: 'terrace', position: [0, 1, -15], size: [10, 4, 10], color: GRASS, surface: 'grass' },
  ],
  ...changes,
});
const HILL = { position: [0, 1, 0] as Vec3, size: [16, 2, 12] as Vec3 };
const SLOPE = { from: [0, 1, -4] as Vec3, to: [0, 3, -10] as Vec3, width: 4 };

const shed = (position: Vec3): Prop => ({
  position,
  draw: (b) => b.box([0, 1, 0], [3, 2, 3], { color: '#ffffff' }),
  solids: [{ position: [0, 1, 0], size: [3, 2, 3] }],
});

/** Every height of the drawn ground at a point of the plan, from the top. */
function drawnAt(scene: SceneDescription, x: number, z: number) {
  const { lawns, chunks } = getSceneModel(scene);
  const material = new THREE.MeshBasicMaterial();
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 50, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObjects([...lawns, ...chunks.map(([finest]) => finest)].map((g) => new THREE.Mesh(g, material))).map(({ point }) => point.y);
}

describe('hills', () => {
  const land = getLand(country({ hills: [HILL] }));

  it('are as high as asked in the middle and level with the platform around', () => {
    expect(land.groundAt([0, 9, 0])).toBeCloseTo(3);
    for (const [x, z] of [[8, 0], [-8, 0], [0, 6], [0, -6], [12, 5]]) expect(land.groundAt([x, 9, z])).toBeCloseTo(1);
    expect(land.groundAt([4, 9, 0])).toBeGreaterThan(1.5);
    expect(land.groundAt([100, 9, 0])).toBeNull();
  });

  it('grow out of the platform without an edge', () => {
    expect(land.groundAt([7.8, 9, 0])! - 1).toBeLessThan(0.01);
    expect(3 - land.groundAt([0.2, 9, 0])!).toBeLessThan(0.01);
  });

  it('flow into one another where they overlap', () => {
    const both = getLand(country({ hills: [HILL, { position: [6, 1, 0], size: [12, 1.5, 12] }] }));
    let before = both.groundAt([-8, 9, 0])!;
    let turn = 0;
    for (let x = -7.9; x <= 12; x += 0.1) {
      const here = both.groundAt([x, 9, 0])!;
      expect(Math.abs(here - before)).toBeLessThan(0.07);
      if (x > -7.8) expect(Math.abs(here - before - turn)).toBeLessThan(0.012);
      turn = here - before;
      before = here;
    }
    expect(both.groundAt([3, 9, 0])!).toBeGreaterThan(land.groundAt([3, 9, 0])!);
    expect(both.groundAt([3, 9, 0])!).toBeLessThan(land.groundAt([3, 9, 0])! + 1);
  });

  it('are drawn exactly where they are walked on, in the same mesh as the platform', () => {
    const scene = country({ hills: [HILL] });
    for (const [x, z] of [[0, 0], [3.3, 1.2], [-5.1, 2.4], [7.5, 0.3], [15, 15]]) {
      expect(drawnAt(scene, x, z)[0]).toBeCloseTo(land.groundAt([x, 9, z])!, 1);
    }
    expect(getSceneModel(scene).lawns).toHaveLength(getSceneModel(country()).lawns.length);
  });

  it('are smooth with studs around them', () => {
    const scene = country({ hills: [HILL], studs: true });
    expect(drawnAt(scene, 0, 0)[0]).toBeCloseTo(3, 1);
  });
});

describe('slopes', () => {
  const land = getLand(country({ slopes: [SLOPE] }));

  it('lead evenly from one height to another', () => {
    expect(land.groundAt([0, 1.1, -4.05])!).toBeCloseTo(1, 1);
    expect(land.groundAt([0, 9, -7])!).toBeCloseTo(2, 1);
    expect(land.groundAt([0, 9, -9.9])!).toBeCloseTo(3, 1);
    expect(land.groundAt([0, 9, -10.1])!).toBeCloseTo(3);
    for (let z = -4; z > -10; z -= 0.1) expect(land.groundAt([1, 9, z - 0.1])!).toBeGreaterThanOrEqual(land.groundAt([1, 9, z])! - 1e-6);
  });

  it('are as wide as asked', () => {
    expect(land.groundAt([1.9, 9, -7])!).toBeCloseTo(2, 1);
    expect(land.groundAt([2.1, 9, -7])!).toBeCloseTo(1);
  });

  it('go along X as well', () => {
    const across = getLand(country({ slopes: [{ from: [14, 1, -15], to: [5, 3, -15], width: 3 }] }));
    expect(across.groundAt([9.5, 9, -15])!).toBeCloseTo(2, 1);
  });

  it('are drawn where they are walked on', () => {
    const scene = country({ slopes: [SLOPE] });
    for (const z of [-5, -7, -9]) expect(drawnAt(scene, 1, z)[0]).toBeCloseTo(land.groundAt([1, 9, z])!, 1);
  });
});

describe('things on uneven ground', () => {
  const look = { id: 'friend', name: 'Друг', heading: 0, pose: 'idle' as const, look: DEFAULT_LOOK };
  const scene = country({
    hills: [HILL],
    gardens: [{ position: [0, 1, 0], trees: [[3, 0, 1]], bushes: [[-4, 1]] }],
    props: [shed([2, 1, 3])],
    characters: [{ ...look, position: [-2, 1, 2] }],
  });
  const land = getLand(scene);
  // The levelled place under the shed reaches the top of the hill in `scene`
  const bareHill = getLand(country({ hills: [HILL] }));

  it('are put on it by the engine: the author writes the height of the platform', () => {
    expect(bareHill.onGround([0, 1, 0])).toEqual([0, 3, 0]);
    expect(bareHill.onGround([15, 1, 15])).toEqual([15, 1, 15]);
    const [tree, bush] = getSceneModel(scene).tallPlants;
    for (const { root } of [tree, bush]) {
      expect(root[1]).toBeGreaterThan(1.5);
      expect(root[1]).toBeLessThanOrEqual(land.groundAt([root[0], 9, root[2]])!);
      expect(root[1]).toBeGreaterThan(land.groundAt([root[0], 9, root[2]])! - 0.35);
    }
  });

  it('stand on a levelled place, neither buried nor in the air', () => {
    const [drawn] = drawProps(scene);
    drawn!.geometry.computeBoundingBox();
    const foot = drawn!.geometry.boundingBox!.min.y;
    expect(foot).toBeGreaterThan(1.5);
    for (const x of [0.5, 2, 3.5]) for (const z of [1.5, 3, 4.5]) expect(land.groundAt([x, 9, z])!).toBeCloseTo(foot, 2);
    const { position, halfSize } = getSceneModel(scene).solids.at(-1)!;
    expect(position[1] - halfSize[1]).toBeCloseTo(foot, 2);
  });

  it('never let the hero appear inside of a hill, and leave it alone in the air', () => {
    const [, y] = bareHill.aboveGround([0, 2.2, 0]);
    expect(y).toBeGreaterThan(3.7);
    expect(y).toBeLessThan(4.2);
    expect(bareHill.aboveGround([0, y, 0])[1]).toBe(y);
    expect(bareHill.aboveGround([0, 7, 0])[1]).toBe(7);
    expect(bareHill.aboveGround([15, 2.2, 15])[1]).toBe(2.2);
  });
});

it('a scene without hills has flat land', () => {
  const land = getLand(country());
  expect(land.isFlat).toBe(true);
  expect(land.onGround([1, 1, 1])).toEqual([1, 1, 1]);
  expect(land.groundAt([0, 9, 0])).toBe(1);
});

it('hills behind the hero at the start are ground, not a thing in the way of the camera', () => {
  const hills = [{ position: [0, 1, 7] as Vec3, size: [22, 2.6, 22] as Vec3 }];
  expect(checkScene(country({ hills, spawn: { position: [0, 2.2, 0], heading: Math.PI } }))).toEqual([]);
});
