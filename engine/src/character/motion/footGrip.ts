import { clamp, easing } from './bodyPose';

/** Way of the body over the ground during one frame, seen from the body. Lengths are fractions of the leg length. */
export interface BodyTravel {
  ahead: number;
  right: number;
  /** Radians, turning left. */
  turn: number;
}

/** Sideways distance from the middle of the body to a foot. */
const FOOT_FROM_MIDDLE = 0.25;
/** A foot that stays behind further than this lets go and takes a small step. */
const LONGEST_HOLD = 0.3;
const STEP_DONE = 0.03;
const STEP_TIME = 0.05;
const LIFT_TIME = 0.025;
const LIFT_PER_DISTANCE = 0.75;

/**
 * Holds a standing foot on its spot of the ground when the body turns, starts or stops, which the plain running cycle
 * knows nothing about. Gives how far the foot is from where the cycle wants it.
 */
export class FootGrip {
  ahead = 0;
  right = 0;
  lift = 0;
  private plannedAhead = 0;
  private plannedRight = 0;
  private stepping = false;

  constructor(private readonly side: 1 | -1) {}

  /** `plannedSpread` is how far the pose moves the foot out to its side. */
  update(dt: number, plannedAhead: number, plannedSpread: number, standing: boolean, travel: BodyTravel) {
    const plannedRight = this.side * (FOOT_FROM_MIDDLE + plannedSpread);
    if (standing && !this.stepping) {
      const ahead = this.plannedAhead + this.ahead - travel.ahead;
      const right = this.plannedRight + this.right - travel.right;
      const cos = Math.cos(travel.turn);
      const sin = Math.sin(travel.turn);
      this.ahead = ahead * cos - right * sin - plannedAhead;
      this.right = right * cos + ahead * sin - plannedRight;
    } else {
      const left = 1 - easing(dt, STEP_TIME);
      this.ahead *= left;
      this.right *= left;
    }
    this.plannedAhead = plannedAhead;
    this.plannedRight = plannedRight;

    const distance = Math.hypot(this.ahead, this.right);
    if (distance > LONGEST_HOLD) {
      this.stepping = true;
      this.ahead *= LONGEST_HOLD / distance;
      this.right *= LONGEST_HOLD / distance;
    } else if (distance < STEP_DONE) this.stepping = false;

    const lift = standing && !this.stepping ? 0 : clamp(distance, 0, LONGEST_HOLD) * LIFT_PER_DISTANCE;
    this.lift += (lift - this.lift) * easing(dt, LIFT_TIME);
  }

  /** In the air the foot goes wherever the pose takes it, and lands there. */
  fly(plannedAhead: number, plannedSpread: number) {
    this.plannedAhead = plannedAhead;
    this.plannedRight = this.side * (FOOT_FROM_MIDDLE + plannedSpread);
    this.ahead = this.right = this.lift = 0;
    this.stepping = false;
  }
}
