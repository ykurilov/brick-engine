import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ClearView, type Obstacles } from './clearView';

const DT = 1 / 60;
const BALL = 0.22;
const ROOM = 0.6;

interface Block {
  position: [number, number, number];
  size: [number, number, number];
}

/** An island and stepping blocks that climb away from it. */
const STEPS: Block[] = [
  { position: [0, 0, 0], size: [14, 2, 14] },
  { position: [-1.4, 0.8, -10.5], size: [4.4, 1.2, 3.5] },
  { position: [1.5, 1.2, -15], size: [4.4, 1.2, 3.5] },
  { position: [-1.5, 1.6, -19.5], size: [4.4, 1.2, 3.5] },
];

function blocksInView(blocks: Block[], ball = BALL): Obstacles {
  const boxes = blocks.map(
    ({ position, size }) =>
      new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...position), new THREE.Vector3(...size))
  );
  return {
    freeShare(hero, toCamera) {
      const length = toCamera.length();
      const ray = new THREE.Ray(hero, toCamera.clone().divideScalar(length));
      const hit = new THREE.Vector3();
      let free = 1;
      for (const box of boxes) {
        const grown = box.clone().expandByScalar(ball);
        if (ray.intersectBox(grown, hit)) free = Math.min(free, hit.distanceTo(hero) / length);
      }
      return free;
    },
    hasRoomAt: (place) => boxes.every((box) => box.distanceToPoint(place) > ROOM),
  };
}

/** Plays the hero's way and tells how the camera moved relative to the hero and how long the hero was hidden. */
function watch(blocks: Block[], seconds: number, heroAt: (t: number) => THREE.Vector3, falling: (t: number) => boolean, staysOnHeroSide = false) {
  const obstacles = blocksInView(blocks);
  const lineOfSight = blocksInView(blocks, 0);
  const view = new ClearView(obstacles, staysOnHeroSide);
  const chosen = new THREE.Vector3(0, 3.85, 8.5);
  const last = chosen.clone();
  const result = { fastestStep: 0, closest: Infinity, hiddenSeconds: 0, end: last };
  for (let t = 0; t < seconds; t += DT) {
    const hero = heroAt(t);
    const velocity = heroAt(t + DT).sub(hero).divideScalar(DT);
    const camera = chosen.clone();
    view.adjust(camera, hero, velocity, falling(t), DT);
    result.fastestStep = Math.max(result.fastestStep, camera.distanceTo(last));
    result.closest = Math.min(result.closest, camera.length());
    if (lineOfSight.freeShare(hero, camera) < 1) result.hiddenSeconds += DT;
    last.copy(camera);
  }
  return result;
}

describe('ClearView', () => {
  it('sees off a hero falling from the island without a jerk', () => {
    // Past the side of the first block, which would have caught the hero otherwise
    const fall = (t: number) => new THREE.Vector3(3, 2.45 + 8.4 * t - 13 * t * t, -7 - 6.8 * Math.min(t, 0.5));
    const seen = watch(STEPS, 1.25, fall, () => true);
    expect(seen.fastestStep).toBeLessThan(0.3);
    expect(seen.closest).toBeGreaterThan(9);
    expect(seen.hiddenSeconds).toBeLessThan(0.2);
  });

  it('looks over a block that stands behind the hero', () => {
    const block: Block = { position: [0, 1.5, 4], size: [3, 5, 1] };
    const seen = watch([block], 3, () => new THREE.Vector3(0, 1.45, 0), () => false);
    expect(seen.fastestStep).toBeLessThan(0.3);
    expect(seen.closest).toBeGreaterThan(9);
    expect(seen.hiddenSeconds).toBeLessThan(0.5);
  });

  it('comes closer under a roof, but smoothly and not into the back of the hero', () => {
    const roof: Block = { position: [0, 3.5, 0], size: [20, 1, 20] };
    const seen = watch([roof], 4, () => new THREE.Vector3(0, 1.45, 0), () => false);
    expect(seen.fastestStep).toBeLessThan(0.3);
    expect(seen.closest).toBeGreaterThan(2);
    expect(seen.end.length()).toBeLessThan(6);
  });

  it('leaves the camera alone when nothing is in the way', () => {
    const seen = watch([], 1, (t) => new THREE.Vector3(6 * t, 1.45, 0), () => false);
    expect(seen.fastestStep).toBeLessThan(1e-6);
  });

  describe('at a wall too tall to look over, when asked to stay on the hero side', () => {
    const wall: Block = { position: [0, 5, 1.4], size: [60, 8, 0.4] };

    it('comes there with a hero backing up to the wall', () => {
      const backsUp = (t: number) => new THREE.Vector3(0, 2.45, Math.min(0, -9 + 6 * t));
      const seen = watch([wall], 5, backsUp, () => false, true);
      expect(seen.end.z).toBeLessThan(1.2);
      expect(seen.end.length()).toBeGreaterThan(2.2);
      expect(seen.fastestStep).toBeLessThan(0.6);
      expect(seen.hiddenSeconds).toBeLessThan(1);
    });

    it('is there at once with a hero that has just appeared', () => {
      const seen = watch([wall], 1, () => new THREE.Vector3(0, 2.45, 0), () => false, true);
      expect(seen.hiddenSeconds).toBe(0);
    });
  });
});
