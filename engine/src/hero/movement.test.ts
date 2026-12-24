import { beforeAll, describe, expect, it } from 'vitest';
import { FALLING_HEAVIER, MOVEMENT_LIMITS, WORLD_GRAVITY, jumpReach, movementOf, tossSpeed } from './movement';

// The types of Node are not installed here
const { createRequire } = await import('node:module' as string);
const requireHere = createRequire(import.meta.url);
/** The physics of the game itself, the copy that @react-three/rapier runs on. */
const rapier = createRequire(requireHere.resolve('@react-three/rapier'))('@dimforge/rapier3d-compat');

const [LOWEST, HIGHEST] = MOVEMENT_LIMITS.jumpHeight;
const [LIGHTEST, HEAVIEST] = MOVEMENT_LIMITS.gravity;
const COMBINATIONS = [LOWEST, 2, HIGHEST].flatMap((jumpHeight) =>
  [LIGHTEST, 0.3, 1, HEAVIEST].map((gravity) => ({ jumpHeight, gravity }))
);

/** Highest point and seconds in the air of a body thrown up from where the hero takes off. */
function fly(upwardSpeed: number, gravity: number) {
  const world = new rapier.World({ x: 0, y: -WORLD_GRAVITY * gravity, z: 0 });
  const body = world.createRigidBody(rapier.RigidBodyDesc.dynamic().setLinvel(0, upwardSpeed, 0));
  world.createCollider(rapier.ColliderDesc.ball(0.3), body);
  let highest = 0;
  let steps = 0;
  do {
    body.setGravityScale(body.linvel().y < 0 ? FALLING_HEAVIER : 1, true);
    world.step();
    steps += 1;
    highest = Math.max(highest, body.translation().y);
  } while (body.translation().y > 0);
  world.free();
  return { highest, seconds: steps / 60 };
}
/** Soles are this much above the ground in the moment of the take-off. */
const TAKE_OFF_LIFT = 0.22;

describe('movement of the hero', () => {
  beforeAll(() => rapier.init({}));

  it('is the usual one without settings', () => {
    const usual = movementOf({});
    expect(usual).toMatchObject({ walkSpeed: 6.8, runSpeed: 9.8, gravity: 1, takeOffSpeed: 8.4 });
    expect(movementOf({ movement: {} })).toEqual(usual);
    expect(tossSpeed(14.5, usual)).toBe(14.5);
  });

  it.each(COMBINATIONS)('jumps to $jumpHeight m with gravity $gravity', ({ jumpHeight, gravity }) => {
    const { takeOffSpeed } = movementOf({ movement: { jumpHeight, gravity } });
    expect(fly(takeOffSpeed, gravity).highest + TAKE_OFF_LIFT).toBeCloseTo(jumpHeight, 1);
  });

  it('jumps longer, not higher, when things weigh less', () => {
    const usual = movementOf({});
    const moon = movementOf({ movement: { gravity: 0.3 } });
    const [here, there] = [fly(usual.takeOffSpeed, 1), fly(moon.takeOffSpeed, 0.3)];
    expect(there.highest).toBeCloseTo(here.highest, 1);
    expect(there.seconds / here.seconds).toBeCloseTo(1 / Math.sqrt(0.3), 1);
  });

  it('tosses to the same height with any gravity', () => {
    const heights = [LIGHTEST, 1, HEAVIEST].map((gravity) => fly(tossSpeed(12, movementOf({ movement: { gravity } })), gravity).highest);
    heights.forEach((height) => expect(height).toBeCloseTo(heights[1], 0));
  });

  it('never makes the run slower than the walk', () => {
    expect(movementOf({ movement: { walkSpeed: 11 } }).runSpeed).toBe(11);
  });
});

describe('jumpReach', () => {
  it.each([
    [-2, 6, 8],
    [0, 5, 7.5],
    [1, 4, 6.5],
    [1.5, 4, 6],
  ])('stays close to what was measured in the game for a rise of %s', (rise, walk, run) => {
    const reach = jumpReach(undefined, rise);
    expect(Math.abs(reach.walk - walk)).toBeLessThan(0.75);
    expect(Math.abs(reach.run - run)).toBeLessThan(0.75);
  });

  it('grows with speed, height and lightness and is zero for a step too high', () => {
    const usual = jumpReach();
    expect(jumpReach({ gravity: 0.3 }).walk).toBeGreaterThan(usual.walk * 1.5);
    expect(jumpReach({ jumpHeight: 4 }).walk).toBeGreaterThan(usual.walk);
    expect(jumpReach({ walkSpeed: 9 }).walk).toBeGreaterThan(usual.walk);
    expect(jumpReach({}, 2)).toEqual({ walk: 0, run: 0 });
    expect(jumpReach({ jumpHeight: 4 }, 3).walk).toBeGreaterThan(2);
  });
});
