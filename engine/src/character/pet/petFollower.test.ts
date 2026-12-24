import { describe, expect, it } from 'vitest';
import { SOLES_BELOW_CENTRE } from '../../hero/footing';
import { createHeroTrack } from '../../hero/heroTrack';
import { FALLING_HEAVIER, MOVEMENT_LIMITS, WORLD_GRAVITY, movementOf } from '../../hero/movement';
import { CLOSEST_TO_HERO, PetFollower } from './petFollower';

const DT = 1 / 60;
const wishes = { flies: false, showcase: false, lookAt: null };

function heroOnFlatFloor() {
  const hero = createHeroTrack();
  hero.position.set(0, SOLES_BELOW_CENTRE, 0);
  hero.soles = 0;
  hero.placements = 1;
  hero.groundBelow = () => 0;
  return hero;
}

describe('PetFollower', () => {
  it('stays out of the hero and turns without jerks while the hero runs back and forth', () => {
    const hero = heroOnFlatFloor();
    const pet = new PetFollower();
    pet.update(DT, hero, wishes);
    for (let frame = 0; frame < 900; frame += 1) {
      const angle = Math.floor(frame / 45) * 2.1;
      hero.yaw = Math.atan2(Math.sin(angle), Math.cos(angle));
      hero.speed = 6.8;
      hero.position.x += Math.sin(angle) * hero.speed * DT;
      hero.position.z += Math.cos(angle) * hero.speed * DT;
      const { yaw } = pet;
      pet.update(DT, hero, wishes);
      const gap = Math.hypot(pet.x - hero.position.x, pet.z - hero.position.z);
      expect(gap).toBeGreaterThanOrEqual(CLOSEST_TO_HERO - 1e-6);
      expect(gap).toBeLessThan(3);
      expect(Math.abs(pet.yaw - yaw) / DT).toBeLessThan(12);
      expect(pet.y).toBeCloseTo(0, 3);
    }
  });

  it('appears beside the hero at once after the hero was put elsewhere', () => {
    const hero = heroOnFlatFloor();
    const pet = new PetFollower();
    pet.update(DT, hero, wishes);
    hero.position.z = -150;
    hero.placements += 1;
    pet.update(DT, hero, wishes);
    expect(Math.hypot(pet.x - hero.position.x, pet.z - hero.position.z)).toBeLessThan(1.5);
  });

  it('hops after the hero and lands back on the floor', () => {
    const hero = heroOnFlatFloor();
    const pet = new PetFollower();
    pet.update(DT, hero, wishes);
    let highest = 0;
    for (let t = 0; t < 1.5; t += DT) {
      hero.verticalSpeed = 8.4 - 19.6 * t;
      hero.onGround = hero.verticalSpeed <= -8.4;
      if (hero.onGround) hero.verticalSpeed = 0;
      pet.update(DT, hero, wishes);
      highest = Math.max(highest, pet.y);
    }
    expect(highest).toBeGreaterThan(1);
    expect(pet.y).toBeCloseTo(0, 3);
  });

  it.each(
    MOVEMENT_LIMITS.jumpHeight.flatMap((jumpHeight) => MOVEMENT_LIMITS.gravity.map((gravity) => ({ jumpHeight, gravity })))
  )('hops as high and as long as the hero: $jumpHeight m, gravity $gravity', ({ jumpHeight, gravity }) => {
    const hero = heroOnFlatFloor();
    const pet = new PetFollower();
    hero.movement = movementOf({ movement: { jumpHeight, gravity } });
    pet.update(DT, hero, wishes);
    const ground = hero.soles;
    let speed = hero.movement.takeOffSpeed;
    let highest = 0;
    let heroLandsAt = 0;
    let petLandsAt = 0;
    for (let t = DT; t < 6; t += DT) {
      if (!heroLandsAt) {
        speed = Math.max(speed - WORLD_GRAVITY * gravity * (speed < 0 ? FALLING_HEAVIER : 1) * DT, -20);
        hero.soles += speed * DT;
        if (hero.soles <= ground) [heroLandsAt, hero.soles, speed] = [t, ground, 0];
        hero.onGround = heroLandsAt > 0;
        hero.verticalSpeed = speed;
        hero.position.y = hero.soles + SOLES_BELOW_CENTRE;
      }
      const { y } = pet;
      pet.update(DT, hero, wishes);
      expect(Math.abs(pet.y - y) / DT).toBeLessThan(30);
      highest = Math.max(highest, pet.y);
      if (pet.airborne) petLandsAt = t;
    }
    expect(highest).toBeGreaterThan((jumpHeight - 0.22) * 0.75);
    expect(highest).toBeLessThan(jumpHeight + 0.2);
    expect(Math.abs(petLandsAt - heroLandsAt)).toBeLessThan(0.2);
  });

  it('keeps up with the fastest hero', () => {
    const hero = heroOnFlatFloor();
    const pet = new PetFollower();
    hero.movement = movementOf({ movement: { runSpeed: MOVEMENT_LIMITS.runSpeed[1] } });
    pet.update(DT, hero, wishes);
    hero.speed = hero.movement.runSpeed;
    for (let frame = 0; frame < 240; frame += 1) {
      hero.position.z += hero.speed * DT;
      pet.update(DT, hero, wishes);
      expect(Math.hypot(pet.x - hero.position.x, pet.z - hero.position.z)).toBeLessThan(2.2);
    }
  });

  it('steps off a ledge with the same little hop on the moon', () => {
    const heights = [1, 0.3].map((gravity) => {
      const hero = heroOnFlatFloor();
      const pet = new PetFollower();
      hero.movement = movementOf({ movement: { gravity } });
      pet.update(DT, hero, wishes);
      hero.groundBelow = () => -3;
      hero.soles = -3;
      let highest = 0;
      for (let t = 0; t < 1; t += DT) {
        pet.update(DT, hero, wishes);
        highest = Math.max(highest, pet.y);
      }
      return highest;
    });
    expect(heights[1]).toBeCloseTo(heights[0], 1);
  });
});
