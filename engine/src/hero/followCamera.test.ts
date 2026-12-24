import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA_DISTANCE_LIMITS, DEFAULT_CAMERA_DISTANCE, FollowCamera, cameraBehind } from './followCamera';
import { FALLING_HEAVIER, MOVEMENT_LIMITS, WORLD_GRAVITY, movementOf, type Movement } from './movement';

const DT = 1 / 60;
const PHONE = 390 / 844;
const [CLOSEST, FURTHEST] = CAMERA_DISTANCE_LIMITS;
const FASTEST = MOVEMENT_LIMITS.runSpeed[1];

/** Open air around the hero. */
const emptyWorld = {
  rapier: { Ball: class {}, QueryFilterFlags: { EXCLUDE_SENSORS: 1, ONLY_FIXED: 2 } },
  world: { castShape: () => null, intersectionWithShape: () => null },
} as unknown as ConstructorParameters<typeof FollowCamera>[2];

function filming(distance: number, movement: Movement, aspect: number) {
  const place = new THREE.Vector3();
  const target = new THREE.Vector3();
  const controls = {
    getTarget: (out: THREE.Vector3) => out.copy(target),
    getPosition: (out: THREE.Vector3) => out.copy(place),
    moveTo: (x: number, y: number, z: number) => {
      place.sub(target);
      place.add(target.set(x, y, z));
    },
    setLookAt: (px: number, py: number, pz: number, x: number, y: number, z: number) => {
      place.set(px, py, pz);
      target.set(x, y, z);
    },
  } as unknown as ConstructorParameters<typeof FollowCamera>[0];
  const camera = new THREE.PerspectiveCamera(50, aspect);
  const follow = new FollowCamera(controls, camera, emptyWorld, [], { distance, movement });
  const hero = new THREE.Vector3(0, 0.9, 0);
  const velocity = new THREE.Vector3();
  const body = { linvel: () => velocity } as unknown as Parameters<FollowCamera['follow']>[3];
  follow.placeBehind(hero, 0);
  let furthest = 0;
  return {
    /** Moves the hero for a frame and returns how far from the middle of the picture it has ever been, 1 is the edge. */
    frame(vx: number, vy: number, vz: number, onGround: boolean) {
      velocity.set(vx, vy, vz);
      hero.addScaledVector(velocity, DT);
      follow.follow(DT, hero, onGround, body);
      camera.updateMatrixWorld();
      const seen = hero.clone().project(camera);
      furthest = Math.max(furthest, Math.abs(seen.x), Math.abs(seen.y));
      return furthest;
    },
    hero,
    camera,
  };
}

describe('camera behind the hero', () => {
  it('stands where it always did without settings', () => {
    const focus = new THREE.Vector3();
    expect(cameraBehind(focus, 0, 16 / 9).distanceTo(new THREE.Vector3(0, 3.85, -8.5))).toBeLessThan(1e-9);
    expect(DEFAULT_CAMERA_DISTANCE).toBeCloseTo(9.33, 2);
  });

  it.each([CLOSEST, 9, FURTHEST])('stands at the distance of %s', (distance) => {
    const focus = new THREE.Vector3(3, 1, 2);
    expect(cameraBehind(focus, 1, 16 / 9, distance).distanceTo(focus)).toBeCloseTo(distance, 6);
  });

  it.each([CLOSEST, 7, FURTHEST])('keeps the fastest hero in the picture of a phone from %s m', (distance) => {
    const shot = filming(distance, movementOf({ movement: { runSpeed: FASTEST } }), PHONE);
    for (let i = 0; i < 90; i += 1) expect(shot.frame(FASTEST, 0, 0, true)).toBeLessThan(0.75);
    for (let i = 0; i < 90; i += 1) expect(shot.frame(-FASTEST, 0, 0, true)).toBeLessThan(0.75);
  });

  it.each(
    MOVEMENT_LIMITS.jumpHeight.flatMap((jumpHeight) =>
      MOVEMENT_LIMITS.gravity.flatMap((gravity) => [CLOSEST, FURTHEST].map((distance) => ({ jumpHeight, gravity, distance })))
    )
  )('keeps a jump in the picture: $jumpHeight m, gravity $gravity, from $distance m', ({ jumpHeight, gravity, distance }) => {
    const movement = movementOf({ movement: { jumpHeight, gravity } });
    const shot = filming(distance, movement, 16 / 9);
    const floor = shot.hero.y;
    let speed = movement.takeOffSpeed;
    let seen = 0;
    do {
      speed -= WORLD_GRAVITY * gravity * (speed < 0 ? FALLING_HEAVIER : 1) * DT;
      seen = shot.frame(0, speed, 0, false);
    } while (shot.hero.y > floor);
    expect(seen).toBeLessThan(0.85);
  });

  it.each([CLOSEST, FURTHEST].flatMap((distance) => MOVEMENT_LIMITS.gravity.map((gravity) => ({ distance, gravity }))))(
    'goes up and down with the highest jump without a jolt: gravity $gravity, from $distance m',
    ({ distance, gravity }) => {
      const movement = movementOf({ movement: { jumpHeight: MOVEMENT_LIMITS.jumpHeight[1], gravity } });
      const shot = filming(distance, movement, 16 / 9);
      const floor = shot.hero.y;
      const heights = [shot.camera.position.y];
      let speed = movement.takeOffSpeed;
      do {
        speed = Math.max(-20, speed - WORLD_GRAVITY * gravity * (speed < 0 ? FALLING_HEAVIER : 1) * DT);
        shot.frame(0, speed, 0, false);
        heights.push(shot.camera.position.y);
      } while (shot.hero.y > floor);
      for (let i = 0; i < 40; i += 1) {
        shot.frame(0, 0, 0, true);
        heights.push(shot.camera.position.y);
      }
      const jolts = heights.slice(3).map((y, i) => Math.abs(y - 2 * heights[i + 2] + heights[i + 1]));
      expect(Math.max(...jolts)).toBeLessThan(0.12);
    }
  );
});
