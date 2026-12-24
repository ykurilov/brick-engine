import type { HeroTrack } from '../../hero/heroTrack';
import { FALLING_HEAVIER, USUAL_RUN, USUAL_TAKE_OFF, WORLD_GRAVITY } from '../../hero/movement';
import { SmoothValue, easing } from '../../hero/smoothDamp';

const DISTANCE = 1.1;
const DISTANCE_ON_SMALL_BLOCK = 0.8;
/** Middles of the pet and the hero never get closer than this. */
export const CLOSEST_TO_HERO = 0.74;
/** Beside and a little behind, counted from where the hero looks. */
const PLACE_BESIDE = 2.15;
const PLACE_IN_SHOWCASE = 1.94;
const TURNS_TO_TRY = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, Math.PI];

const LAG = 0.1;
const FASTEST_CIRCLE = 5;
const FASTEST_TURN = 9;
const HOP_AFTER_HERO = 0.07;
const HOP_OVER_EDGE = 4.4;
const LOOKS_FOR_FLOOR_ABOVE = 1;
const DEEPEST_STEP = 0.35;
const LOWEST_UNDER_HERO = 0.5;
const FLIGHT_HEIGHT = 0.5;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface PetWishes {
  flies: boolean;
  showcase: boolean;
  /** A point to look at instead of the way ahead. */
  lookAt: { x: number; z: number } | null;
}

/** Runs beside the hero, goes around it instead of through it, keeps to the floor and hops after it. */
export class PetFollower {
  x = 0;
  y = 0;
  z = 0;
  /** Never jumps by a full turn. */
  yaw = 0;
  /** Speed over the floor. */
  speed = 0;
  verticalSpeed = 0;
  airborne = false;
  /** Height of the last landing, m/s; the reader resets it. */
  landedWith = 0;

  private placements = -1;
  private angle = 0;
  private goalAngle = 0;
  private readonly distance = new SmoothValue();
  private goalDistance = DISTANCE;
  private readonly anchorX = new SmoothValue();
  private readonly anchorZ = new SmoothValue();
  private readonly height = new SmoothValue();
  private untilLook = 0;
  private hopIn = 0;
  private hopSpeed = 0;
  private heroVerticalSpeed = 0;
  private time = 0;

  /** `soleRise`: the paws stand this much above the physical surface. */
  constructor(private readonly soleRise = 0) {}

  update(dt: number, hero: HeroTrack, wishes: PetWishes) {
    if (this.placements !== hero.placements) {
      this.placements = hero.placements;
      this.appearBeside(hero, wishes);
      return;
    }
    if (dt <= 0) return;
    this.time += dt;

    this.untilLook -= dt;
    if (this.untilLook <= 0) {
      this.untilLook = 0.1;
      this.choosePlace(hero, wishes);
    }
    const { x, z } = this;
    this.moveOverGround(dt, hero);
    const vx = (this.x - x) / dt - hero.carriedX;
    const vz = (this.z - z) / dt - hero.carriedZ;
    this.speed += (Math.hypot(vx, vz) - this.speed) * easing(dt, 0.05);

    if (wishes.flies) this.fly(dt, hero);
    else this.walkOrHop(dt, hero);
    this.turn(dt, hero, wishes, vx, vz);
  }

  private appearBeside(hero: HeroTrack, wishes: PetWishes) {
    this.angle = this.goalAngle = hero.yaw + (wishes.showcase ? PLACE_IN_SHOWCASE : PLACE_BESIDE);
    this.goalDistance = DISTANCE;
    this.choosePlace(hero, wishes);
    this.angle = this.goalAngle;
    this.distance.jumpTo(this.goalDistance);
    this.anchorX.jumpTo(hero.position.x);
    this.anchorZ.jumpTo(hero.position.z);
    this.x = hero.position.x + Math.sin(this.angle) * this.goalDistance;
    this.z = hero.position.z + Math.cos(this.angle) * this.goalDistance;
    const floor = this.floorAt(hero, this.x, hero.soles, this.z);
    this.y = wishes.flies ? hero.soles + FLIGHT_HEIGHT : floor ?? hero.soles;
    this.height.jumpTo(this.y);
    this.yaw = wishes.lookAt ? Math.atan2(wishes.lookAt.x - this.x, wishes.lookAt.z - this.z) : hero.yaw;
    this.speed = this.verticalSpeed = this.hopIn = 0;
    this.heroVerticalSpeed = hero.verticalSpeed;
    this.airborne = false;
  }

  /** Stays where it is around a standing hero, returns beside a running one; always on the hero's floor. */
  private choosePlace(hero: HeroTrack, { showcase, flies }: PetWishes) {
    if (showcase) {
      this.aim(hero.yaw + PLACE_IN_SHOWCASE);
    } else if (hero.speed > 1) {
      const left = wrap(hero.yaw + PLACE_BESIDE - this.goalAngle);
      const right = wrap(hero.yaw - PLACE_BESIDE - this.goalAngle);
      const nearest = Math.abs(left) < Math.abs(right) ? left : right;
      if (Math.abs(nearest) > 0.45) this.aim(this.goalAngle + nearest);
    }
    if (flies || !hero.onGround) return;

    const hasFloor = (angle: number, distance: number) => {
      const floor = this.floorAt(
        hero,
        hero.position.x + Math.sin(angle) * distance,
        hero.soles,
        hero.position.z + Math.cos(angle) * distance
      );
      return floor !== null && Math.abs(floor - hero.soles) < 0.7;
    };
    for (const distance of [DISTANCE, DISTANCE_ON_SMALL_BLOCK]) {
      const turn = TURNS_TO_TRY.find((t) => hasFloor(this.goalAngle + t, distance));
      if (turn === undefined) continue;
      if (turn !== 0) this.aim(this.goalAngle + turn);
      this.goalDistance = distance;
      return;
    }
  }

  private aim(angle: number) {
    this.goalAngle = this.angle + wrap(angle - this.angle);
  }

  private moveOverGround(dt: number, hero: HeroTrack) {
    const lag = LAG * Math.min(1, USUAL_RUN / hero.movement.runSpeed);
    this.anchorX.chase(hero.position.x, lag, dt);
    this.anchorZ.chase(hero.position.z, lag, dt);
    const most = FASTEST_CIRCLE * dt;
    this.angle += clamp((this.goalAngle - this.angle) * easing(dt, 0.16), -most, most);
    const distance = this.distance.chase(this.goalDistance, 0.2, dt);
    this.x = this.anchorX.value + Math.sin(this.angle) * distance;
    this.z = this.anchorZ.value + Math.cos(this.angle) * distance;

    // The hero runs at the pet: give way without waiting for the anchor
    const dx = this.x - hero.position.x;
    const dz = this.z - hero.position.z;
    const gap = Math.hypot(dx, dz);
    if (gap >= CLOSEST_TO_HERO) return;
    const [ux, uz] = gap > 0.01 ? [dx / gap, dz / gap] : [Math.sin(this.angle), Math.cos(this.angle)];
    this.x = hero.position.x + ux * CLOSEST_TO_HERO;
    this.z = hero.position.z + uz * CLOSEST_TO_HERO;
  }

  private walkOrHop(dt: number, hero: HeroTrack) {
    const { gravity, takeOffSpeed } = hero.movement;
    const leap = Math.min(1, takeOffSpeed / USUAL_TAKE_OFF);
    // A landing kicks the hero's body up for a moment. The usual pet hops at that; at other jumps it would be a jolt
    const usualJump = gravity === 1 && takeOffSpeed === USUAL_TAKE_OFF;
    const heroLeapt =
      (usualJump || !hero.onGround) && hero.verticalSpeed > 3 * leap && hero.verticalSpeed - this.heroVerticalSpeed > 4 * leap;
    this.heroVerticalSpeed = hero.verticalSpeed;
    if (heroLeapt) {
      this.hopIn = HOP_AFTER_HERO * Math.min(1, USUAL_TAKE_OFF / takeOffSpeed);
      this.hopSpeed = hero.verticalSpeed;
    } else if (this.hopIn > 0 && (this.hopIn -= dt) <= 0) {
      this.verticalSpeed = this.hopSpeed;
      this.airborne = true;
    }

    const floor = this.floorAt(hero, this.x, this.y, this.z);
    if (!this.airborne) {
      if (floor !== null && floor > this.y - DEEPEST_STEP) {
        this.y += (floor - this.y) * easing(dt, 0.04);
        return;
      }
      this.airborne = true;
      this.verticalSpeed = this.hopIn > 0 ? 0 : HOP_OVER_EDGE * Math.sqrt(gravity);
    }

    this.verticalSpeed -= WORLD_GRAVITY * gravity * (this.verticalSpeed < 0 ? FALLING_HEAVIER : 1) * dt;
    this.y += this.verticalSpeed * dt;
    const lowest = hero.soles - LOWEST_UNDER_HERO;
    if (this.y < lowest) {
      this.y += (lowest - this.y) * easing(dt, 0.05);
      this.verticalSpeed = Math.max(this.verticalSpeed, Math.min(0, hero.verticalSpeed));
    }
    if (floor !== null && this.y <= floor && this.verticalSpeed <= 0) {
      this.landedWith = -this.verticalSpeed;
      if (floor - this.y < 0.2) this.y = floor;
      this.verticalSpeed = 0;
      this.airborne = false;
    }
  }

  private fly(dt: number, hero: HeroTrack) {
    this.airborne = true;
    this.height.chase(hero.soles + FLIGHT_HEIGHT, 0.16, dt);
    this.y = this.height.value + Math.sin(this.time * 3.2) * 0.09;
  }

  private turn(dt: number, hero: HeroTrack, { lookAt }: PetWishes, vx: number, vz: number) {
    let goal = this.yaw;
    if (lookAt) goal = Math.atan2(lookAt.x - this.x, lookAt.z - this.z);
    else if (this.speed > 0.9) goal = Math.atan2(vx, vz);
    else goal = Math.atan2(hero.position.x - this.x, hero.position.z - this.z);
    const most = FASTEST_TURN * dt;
    this.yaw += clamp(wrap(goal - this.yaw) * easing(dt, 0.09), -most, most);
  }

  private floorAt(hero: HeroTrack, x: number, y: number, z: number) {
    const surface = hero.groundBelow(x, y + LOOKS_FOR_FLOOR_ABOVE, z);
    return surface === null ? null : surface + this.soleRise;
  }
}
