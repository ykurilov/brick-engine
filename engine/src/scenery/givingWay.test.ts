import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getSceneModel } from '../scene/sceneModel';
import { GivingWay, PLANT_SLOTS, opacityInTheWay } from './givingWay';

const DT = 1 / 60;
const BEHIND = new THREE.Vector3(0, 4.4, 8.5);
const RUN = 6.8;
const PLANTS = getSceneModel({
  spawn: { position: [0, 3.2, 0], heading: Math.PI },
  platforms: [{ id: 'meadow', position: [0, 0, 0], size: [14, 2, 14], color: '#4cae2e', surface: 'grass' }],
  gardens: [
    {
      position: [0, 1, 0],
      trees: [[-5.6, 4.8, 1.05], [5.7, 4.4, 0.95], [-5.7, -5.2, 0.9], [5.7, -5.4, 1]],
      bushes: [[-5.9, 2.4], [5.9, 2.2]],
      flowers: [[-3.4, 5.6], [3.5, 5.7]],
    },
  ],
}).tallPlants;
const LEFT_TREE = 0;
const LEFT_TREE_ROOT = PLANTS[LEFT_TREE].root;
const GROUND = LEFT_TREE_ROOT[1] + 1;

/** Plays the hero's way with the camera behind it and records the left tree. */
function play(seconds: number, heroAt: (t: number) => [number, number], before?: (t: number, givingWay: GivingWay) => void) {
  const given = new Array<number>(PLANT_SLOTS).fill(0);
  const givingWay = new GivingWay(PLANTS, given);
  const track: { given: number; hero: THREE.Vector3 }[] = [];
  for (let frame = 0; frame < seconds / DT; frame += 1) {
    const t = frame * DT;
    const [x, z] = heroAt(t);
    const hero = new THREE.Vector3(x, GROUND, z);
    before?.(t, givingWay);
    givingWay.update(DT, hero, hero.clone().add(BEHIND));
    track.push({ given: given[LEFT_TREE + 1], hero });
  }
  return track;
}

const turns = (values: number[]) => {
  const ways = values.slice(1).map((v, i) => Math.sign(Math.abs(v - values[i]) > 1e-3 ? v - values[i] : 0)).filter(Boolean);
  return ways.filter((way, i) => i > 0 && way !== ways[i - 1]).length;
};
const fastest = (values: number[]) => Math.max(...values.slice(1).map((v, i) => Math.abs(v - values[i])));

describe('GivingWay', () => {
  it('has a slot for every tall plant', () => {
    expect(PLANTS.length).toBeLessThan(PLANT_SLOTS);
  });

  it('keeps the tree still while the hero shuffles on any spot beside it', () => {
    for (let x = -5; x <= -1; x += 0.1) {
      const shuffle = (t: number): [number, number] => [x + 0.45 * Math.sin((t * Math.PI * 2) / 0.6), 1];
      const seen = play(4, shuffle).map((s) => s.given);
      expect(turns(seen), `x ${x.toFixed(1)}`).toBe(0);
    }
  });

  it('waits before the tree comes back, then brings it back smoothly', () => {
    const seen = play(5, (t) => [Math.min(LEFT_TREE_ROOT[0] + RUN * t, 3), 0]).map((s) => s.given);
    const starts = seen.findIndex((s) => s < 1) * DT;
    expect(seen[0]).toBe(1);
    // The tree is out of the way after 0.4 s at the latest
    expect(starts).toBeGreaterThan(1);
    expect(starts).toBeLessThan(2);
    expect(turns(seen)).toBe(0);
    expect(seen.at(-1)).toBeLessThan(0.01);
    expect(fastest(seen)).toBeLessThan(0.1);
  });

  it('opens the view of a running hero in time', () => {
    const across = play(1.6, (t) => [3 - RUN * t, 0]);
    const covered = across.filter(({ hero }) => Math.abs(hero.x - LEFT_TREE_ROOT[0]) < 1.4);
    expect(covered.length).toBeGreaterThan(10);
    for (const { given } of covered) expect(given).toBeGreaterThan(0.75);
  });

  it('leaves the tree alone when the hero runs up to it and turns back', () => {
    const seen = play(3, (t) => [-2.7 + RUN * Math.abs(t - 1), 1]).map((s) => s.given);
    expect(Math.max(...seen)).toBe(0);
  });

  it('finds the plants in place after the hero has been moved', () => {
    const seen = play(
      2,
      (t) => [t < 1 ? LEFT_TREE_ROOT[0] : LEFT_TREE_ROOT[0] + 3.5, 0],
      (t, givingWay) => {
        if (Math.abs(t - 1) < DT / 2) givingWay.cut();
      }
    ).map((s) => s.given);
    expect(seen[Math.round(0.9 / DT)]).toBe(1);
    expect(new Set(seen.slice(Math.round(1 / DT)))).toEqual(new Set([0]));
  });
});

describe('opacityInTheWay', () => {
  const tree = PLANTS[LEFT_TREE];
  const [x, y, z] = tree.root;
  const from = (aside: number, given = 1) => opacityInTheWay(tree, new THREE.Vector3(x + aside, y + tree.height * 0.7, z), given);

  it('leaves a plant that is not in the way solid', () => {
    expect(from(0, 0)).toBe(1);
    expect(from(9, 0)).toBe(1);
  });

  it('shows the hero through the crown and never loses the crown itself', () => {
    for (let aside = 0; aside < 12; aside += 0.5) {
      expect(from(aside)).toBeGreaterThan(0.05);
      expect(from(aside)).toBeLessThan(0.5);
    }
  });

  it('gets thinner, without a jump, as the camera comes into the crown', () => {
    const seen = Array.from({ length: 121 }, (_, i) => from(12 - i * 0.1));
    expect(seen.at(-1)).toBeLessThan(seen[0] / 2);
    seen.slice(1).forEach((opacity, i) => {
      expect(opacity).toBeLessThanOrEqual(seen[i]);
      expect(seen[i] - opacity).toBeLessThan(0.03);
    });
  });
});
