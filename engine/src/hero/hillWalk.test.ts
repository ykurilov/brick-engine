import { expect, it } from 'vitest';
import { getLand } from '../scene/land';
import type { SceneDescription } from '../scene/sceneDescription';
import { HillWalk } from './hillWalk';

const DT = 1 / 60;
const GRAVITY = 20;
const scene: SceneDescription = {
  spawn: { position: [0, 2.2, 14], heading: Math.PI },
  platforms: [{ id: 'meadow', position: [0, 0, 0], size: [40, 2, 40], color: '#4caf50' }],
  hills: [{ position: [0, 1, 0], size: [16, 2, 16] }],
};
const land = getLand(scene);

function hero(x: number, y: number, vx: number) {
  const place = { x, y, z: 0 };
  let speed = { x: vx, y: 0, z: 0 };
  return {
    place,
    translation: () => place,
    linvel: () => speed,
    setLinvel: (next: typeof speed) => (speed = next),
    gravityScale: () => 1,
    step() {
      speed = { ...speed, y: speed.y - GRAVITY * DT };
      place.x += speed.x * DT;
      place.y += speed.y * DT;
    },
  } as never as { place: typeof place; step(): void } & Parameters<HillWalk['lead']>[0];
}

it('takes a running hero over a hill at one height above the ground', () => {
  const walk = new HillWalk(land, (x, y, z) => land.groundAt([x, y, z]));
  const runner = hero(-7.5, 1.9, 10);
  runner.setLinvel({ x: 10, y: GRAVITY * DT, z: 0 }, true);
  while (runner.place.x < 7.5) {
    const { x, y } = runner.place;
    walk.lead(runner, land.groundAt([x, y, 0])!, GRAVITY, DT);
    runner.step();
    expect(Math.abs(runner.place.y - land.groundAt([runner.place.x, 9, 0])! - 0.9)).toBeLessThan(0.03);
  }
});

it('keeps to the ground of the steepest hill, though Ecctrl damps the climb before every step', () => {
  const steep = getLand({ ...scene, hills: [{ position: [0, 1, 0], size: [16, 2.9, 16] }] });
  const walk = new HillWalk(steep, (x, y, z) => steep.groundAt([x, y, z]));
  const runner = hero(-7.5, 1.9, 10);
  while (runner.place.x < 7.5) {
    const { x, y } = runner.place;
    runner.setLinvel({ x: 10, y: 0, z: 0 }, true);
    walk.lead(runner, steep.groundAt([x, y, 0])!, GRAVITY, DT);
    runner.step();
    expect(Math.abs(runner.place.y - steep.groundAt([runner.place.x, 9, 0])! - 0.9)).toBeLessThan(0.03);
  }
});

it('leaves the hero alone on level ground, on things and in the air', () => {
  const walk = new HillWalk(land, (x, y, z) => land.groundAt([x, y, z]));
  expect(walk.heightUnder([15, 1.9, 0], 1)).toBeNull();
  expect(walk.heightUnder([4, 3, 0], land.groundAt([4, 9, 0])!)).toBeCloseTo(land.groundAt([4, 9, 0])!);
  expect(walk.heightUnder([4, 3.5, 0], land.groundAt([4, 9, 0])! + 0.5)).toBeNull();
  expect(new HillWalk(land, () => 2.6).heightUnder([4, 3.5, 0], land.groundAt([4, 9, 0])!)).toBeNull();
  const falling = hero(4, 2.9, 0);
  falling.setLinvel({ x: 0, y: -9, z: 0 }, true);
  walk.lead(falling, land.groundAt([4, 9, 0])!, GRAVITY, DT);
  expect(falling.linvel().y).toBe(-9);
});
