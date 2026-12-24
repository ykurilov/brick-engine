import * as THREE from 'three';
import { SmoothValue } from './smoothDamp';

/** What the camera must not look through or stand in. */
export interface Obstacles {
  /** Share of the way from the hero to the camera that is free, 0..1. */
  freeShare(hero: THREE.Vector3, toCamera: THREE.Vector3): number;
  /** Whether the camera has some air around it at this place. */
  hasRoomAt(place: THREE.Vector3): boolean;
}

/** Polar angle of the camera that looks almost straight down. */
const STEEPEST = 0.2;
const STEP = 0.12;
/** The view is also kept clear where the hero will be this much later. */
const SECONDS_AHEAD = 0.35;
const RISE_TIME = 0.26;
const SETTLE_TIME = 0.6;

/** An obstacle that only flashes by does not bring the camera closer. */
const PATIENCE = 0.25;
const APPROACH_TIME = 0.35;
const RETREAT_TIME = 0.7;
const CLOSEST = 2.2;
/** Closer than that the hero covers the whole picture. */
const CLOSEST_AT_WALL = 1.2;
/** Share of the distance that a steeper view, per radian, has to add before the camera turns to it. */
const SHARE_FOR_LIFT = 0.15;

/**
 * Finds the camera a place from which the hero is seen. It looks over an obstacle first and comes closer only when
 * there is something overhead as well. Both happen smoothly: a jump of the camera is worse than a moment behind a block.
 */
export class ClearView {
  private readonly lift = new SmoothValue();
  private readonly reach = new SmoothValue();
  private readonly orbit = new THREE.Spherical();
  private readonly offset = new THREE.Vector3();
  private readonly place = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private blockedFor = 0;
  private justPlaced = true;

  /** With `staysOnHeroSide` the camera never settles behind a wall that is too tall to look over. */
  constructor(
    private readonly obstacles: Obstacles,
    private readonly staysOnHeroSide = false
  ) {
    this.reset();
  }

  reset() {
    this.lift.jumpTo(0);
    this.reach.jumpTo(1);
    this.blockedFor = 0;
    this.justPlaced = true;
  }

  /** Changes `toCamera`, the camera's place relative to the hero as the player has chosen it. */
  adjust(toCamera: THREE.Vector3, hero: THREE.Vector3, velocity: THREE.Vector3, falling: boolean, dt: number) {
    this.orbit.setFromVector3(toCamera);
    const { radius, phi } = this.orbit;

    const now = this.liftToSee(hero, phi);
    const soon = this.liftToSee(this.ahead.copy(hero).addScaledVector(velocity, SECONDS_AHEAD), phi);
    const wanted = Math.max(now ?? 0, soon ?? 0);
    const covered = now === null;
    // Under a roof a steeper view does not help. A fall is over before the camera could come round
    const lift = covered ? (falling ? this.lift.value : this.staysOnHeroSide ? this.mostOpenLift(hero, phi) : 0) : wanted;
    // A hero put next to a wall must not see the camera come through it
    const atOnce = this.justPlaced && this.staysOnHeroSide && covered && !falling;
    this.justPlaced = false;
    if (atOnce) {
      this.lift.jumpTo(lift);
      this.blockedFor = PATIENCE;
    }
    this.lift.chase(lift, lift > this.lift.value ? RISE_TIME : SETTLE_TIME, dt);

    this.blockedFor = covered && !falling ? this.blockedFor + dt : 0;
    let reach = covered ? this.reach.value : 1;
    if (this.blockedFor > PATIENCE) {
      const free = this.obstacles.freeShare(hero, this.offsetAt(this.staysOnHeroSide ? this.liftedFrom(phi) : phi));
      reach = Math.max(free, Math.min(1, (this.staysOnHeroSide ? CLOSEST_AT_WALL : CLOSEST) / radius));
    }
    if (atOnce) this.reach.jumpTo(reach);
    this.reach.chase(reach, reach < this.reach.value ? APPROACH_TIME : RETREAT_TIME, dt);

    toCamera.copy(this.offsetAt(this.liftedFrom(phi))).multiplyScalar(this.reach.value);
  }

  /** The smallest rise that opens the view, or null when there is none. */
  private liftToSee(hero: THREE.Vector3, phi: number): number | null {
    for (let lift = 0; lift === 0 || phi - lift >= STEEPEST; lift += STEP) {
      const offset = this.offsetAt(phi - lift);
      if (this.obstacles.freeShare(hero, offset) < 1) continue;
      if (this.obstacles.hasRoomAt(this.place.copy(hero).add(offset))) return lift;
    }
    return null;
  }

  /** Where the camera can stay the furthest when every view is blocked. */
  private mostOpenLift(hero: THREE.Vector3, phi: number) {
    let best = 0;
    let bestWorth = -Infinity;
    for (let lift = 0; lift === 0 || phi - lift >= STEEPEST; lift += STEP) {
      const worth = this.obstacles.freeShare(hero, this.offsetAt(phi - lift)) - lift * SHARE_FOR_LIFT;
      if (worth <= bestWorth) continue;
      best = lift;
      bestWorth = worth;
    }
    return best;
  }

  private liftedFrom(phi: number) {
    return Math.max(Math.min(phi, STEEPEST), phi - this.lift.value);
  }

  private offsetAt(phi: number) {
    return this.offset.setFromSphericalCoords(this.orbit.radius, phi, this.orbit.theta);
  }
}
